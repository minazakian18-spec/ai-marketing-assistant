-- Google reviews cache (10 december 2026).
-- The Reviews page used to walk every Google page (up to 40 sequential calls)
-- on each cold load. Reviews are now copied into the database and refreshed
-- in the background; the page reads the database. Google stays the source of
-- truth: replies are written to Google first and only then to this copy.
-- Server-only (service role): RLS on, no policies.

create table if not exists public.google_reviews (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  review_id text not null check (char_length(review_id) between 1 and 300),
  location text not null check (char_length(location) <= 100),
  reviewer_name text not null default '' check (char_length(reviewer_name) <= 200),
  reviewer_photo text check (reviewer_photo is null or char_length(reviewer_photo) <= 2000),
  reviewer_anonymous boolean not null default false,
  rating smallint check (rating is null or rating between 1 and 5),
  comment text not null default '' check (char_length(comment) <= 10000),
  create_time timestamptz,
  update_time timestamptz,
  reply_comment text check (reply_comment is null or char_length(reply_comment) <= 4096),
  reply_update_time timestamptz,
  -- Reply Mavix prepared under "eerst ter goedkeuring"; cleared once a reply is placed.
  draft_comment text check (draft_comment is null or char_length(draft_comment) <= 4096),
  draft_created_at timestamptz,
  synced_at timestamptz not null default now(),
  primary key (workspace_id, review_id)
);
create index if not exists google_reviews_list on public.google_reviews (workspace_id, location, update_time desc);
create index if not exists google_reviews_open on public.google_reviews (workspace_id, location) where reply_comment is null;

create table if not exists public.google_review_sync (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  location text not null default '' check (char_length(location) <= 100),
  connection_generation text not null default '' check (char_length(connection_generation) <= 100),
  average_rating numeric(2,1),
  total_count integer check (total_count is null or total_count >= 0),
  complete boolean not null default false,
  synced_at timestamptz,
  full_synced_at timestamptz,
  -- One sync at a time per workspace: a run takes the lease, others skip.
  lease_until timestamptz,
  last_error text check (last_error is null or char_length(last_error) <= 300),
  updated_at timestamptz not null default now()
);

alter table public.google_reviews enable row level security;
alter table public.google_review_sync enable row level security;
revoke all on public.google_reviews from anon, authenticated;
revoke all on public.google_review_sync from anon, authenticated;
