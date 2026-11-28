create table public.drafts(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 lesson_id text not null check(char_length(lesson_id) between 1 and 160),
 content text not null default '' check(char_length(content)<=25000),
 updated_at timestamptz not null default now(),
 unique(user_id,lesson_id)
);
alter table public.drafts enable row level security;
revoke all on public.drafts from public,anon,authenticated;
grant select,insert,update,delete on public.drafts to authenticated;
create policy drafts_read on public.drafts for select to authenticated using((select auth.uid())=user_id);
create policy drafts_insert on public.drafts for insert to authenticated with check((select auth.uid())=user_id);
create policy drafts_update on public.drafts for update to authenticated using((select auth.uid())=user_id) with check((select auth.uid())=user_id);
create policy drafts_delete on public.drafts for delete to authenticated using((select auth.uid())=user_id);
