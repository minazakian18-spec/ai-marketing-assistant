-- Mavix memory (12 december 2026). Additive only: two new tables, nothing
-- existing is changed or removed.
--
-- content_performance: the latest measured numbers per social post, copied
--   from Meta when the Social media page reads them. made_with_mavix is true
--   when Mavix published the post (instagram_publications.media_id).
-- content_memory: per workspace the content goal (default: views and
--   followers) and a short summary of what works, which every AI generation
--   receives as guidance. Also the first and latest follower count per
--   channel, for "Resultaat met Mavix".
--
-- Members of the workspace may read; only the server (service role) writes.

create table if not exists public.content_performance (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  platform text not null check (platform in ('instagram', 'facebook')),
  external_id text not null check (char_length(external_id) between 1 and 120),
  published_at timestamptz not null,
  format text not null check (format in ('photo', 'carousel', 'video', 'reel', 'text')),
  caption text not null default '' check (char_length(caption) <= 600),
  permalink text check (permalink is null or char_length(permalink) <= 2000),
  likes integer not null default 0 check (likes >= 0),
  comments integer not null default 0 check (comments >= 0),
  shares integer check (shares is null or shares >= 0),
  reach integer check (reach is null or reach >= 0),
  made_with_mavix boolean not null default false,
  measured_at timestamptz not null default now(),
  primary key (workspace_id, platform, external_id)
);
create index if not exists content_performance_recent on public.content_performance (workspace_id, published_at desc);

create table if not exists public.content_memory (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  goal text not null default 'growth' check (goal in ('growth', 'engagement')),
  summary jsonb not null default '[]'::jsonb check (jsonb_typeof(summary) = 'array' and pg_column_size(summary) <= 8000),
  followers jsonb not null default '{}'::jsonb check (jsonb_typeof(followers) = 'object' and pg_column_size(followers) <= 2000),
  summarized_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.content_performance enable row level security;
alter table public.content_memory enable row level security;
revoke all on public.content_performance from anon, authenticated;
revoke all on public.content_memory from anon, authenticated;
grant select on public.content_performance to authenticated;
grant select on public.content_memory to authenticated;

-- Policies only when missing (no DROP, so re-running is safe).
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'content_performance' and policyname = 'content_performance_read') then
    create policy content_performance_read on public.content_performance for select to authenticated using (public.member_role(workspace_id) is not null);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'content_memory' and policyname = 'content_memory_read') then
    create policy content_memory_read on public.content_memory for select to authenticated using (public.member_role(workspace_id) is not null);
  end if;
end $$;
