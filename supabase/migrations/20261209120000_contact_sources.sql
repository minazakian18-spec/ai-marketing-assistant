-- Contacts → Bronnen: linked contact sources that Mavix synchronises on a
-- schedule (cron: /api/cron/contacts) or on request ("Nu synchroniseren").
--
--   google_sheet  a Google Sheet the customer shared as "anyone with the link
--                 can view"; Mavix reads only its CSV export (no Google OAuth).
--   webform       the customer's own website contact form, posting to
--                 /api/contacts/intake with a public key Mavix generates.
--
-- Synchronised contacts never get marketing consent from a sync: consent only
-- comes from a confirmed newsletter signup (newsletter_subscribers).
-- Server-only tables: RLS on, no policies; the API uses the service role.

create table if not exists public.contact_sources (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces on delete cascade,
  kind text not null check (kind in ('google_sheet', 'webform')),
  name text not null check (char_length(name) between 1 and 60),
  -- google_sheet: { sheetId, gid, mapping }; webform: { newsletterFormId? }.
  config jsonb not null default '{}'::jsonb,
  public_key text unique check (public_key is null or public_key ~ '^[A-Za-z0-9_-]{24,64}$'),
  frequency text not null default 'weekly' check (frequency in ('daily', 'weekly')),
  active boolean not null default true,
  next_sync_at timestamptz not null default now(),
  last_sync_at timestamptz,
  last_status text check (last_status in ('ok', 'error', 'running')),
  last_error text check (char_length(last_error) <= 300),
  -- { added, updated, skipped }
  last_result jsonb,
  created_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists contact_sources_workspace_idx on public.contact_sources (workspace_id);
create index if not exists contact_sources_due_idx on public.contact_sources (next_sync_at) where active;

-- Website form submissions waiting for the next sync of their source.
create table if not exists public.contact_source_items (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.contact_sources on delete cascade,
  workspace_id uuid not null references public.workspaces on delete cascade,
  email text not null check (char_length(email) <= 254),
  first_name text check (char_length(first_name) <= 80),
  last_name text check (char_length(last_name) <= 80),
  phone text check (char_length(phone) <= 40),
  company text check (char_length(company) <= 120),
  marketing_consent boolean not null default false,
  merged_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists contact_source_items_pending_idx on public.contact_source_items (source_id, created_at) where merged_at is null;

alter table public.contact_sources enable row level security;
alter table public.contact_source_items enable row level security;
revoke all on public.contact_sources, public.contact_source_items from anon, authenticated;
comment on table public.contact_sources is 'Server-only: RLS on without policies on purpose. Linked contact sources (Contacten → Bronnen).';
comment on table public.contact_source_items is 'Server-only: website form submissions until merged into the workspace contacts.';

drop trigger if exists trg_contact_sources_updated_at on public.contact_sources;
create trigger trg_contact_sources_updated_at before update on public.contact_sources for each row execute function public.set_updated_at();
