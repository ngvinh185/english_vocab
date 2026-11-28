create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 100),
  daily_minutes integer not null default 20 check (daily_minutes between 5 and 240),
  timezone text not null default 'Asia/Ho_Chi_Minh',
  preferences jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create table public.decks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 160),
  description text not null default '' check (char_length(description) <= 3000),
  is_shared boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id,user_id)
);
create table public.entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  deck_id uuid not null,
  word text not null check (char_length(trim(word)) between 1 and 160),
  meaning text not null check (char_length(trim(meaning)) between 1 and 2000),
  pos text not null default '',
  ipa text not null default '',
  example text not null default '',
  translation text not null default '',
  context text not null default '',
  note text not null default '',
  tags jsonb not null default '[]'::jsonb check (jsonb_typeof(tags)='array'),
  collocations jsonb not null default '[]'::jsonb check (jsonb_typeof(collocations)='array'),
  patterns jsonb not null default '[]'::jsonb check (jsonb_typeof(patterns)='array' and jsonb_array_length(patterns)<=30),
  created_at timestamptz not null default now(),
  unique(id,user_id),
  foreign key(deck_id,user_id) references public.decks(id,user_id) on delete cascade
);
create index decks_user_idx on public.decks(user_id);
create index entries_deck_user_idx on public.entries(deck_id,user_id);
create unique index entries_content_unique on public.entries(deck_id,lower(trim(word)),lower(trim(meaning)));
alter table public.profiles enable row level security;
alter table public.decks enable row level security;
alter table public.entries enable row level security;
revoke all on public.profiles,public.decks,public.entries from anon,authenticated;
grant select,insert,update,delete on public.profiles,public.decks,public.entries to authenticated;
grant select on public.decks,public.entries to anon;
create policy profile_read on public.profiles for select to authenticated using ((select auth.uid())=id);
create policy profile_insert on public.profiles for insert to authenticated with check ((select auth.uid())=id);
create policy profile_update on public.profiles for update to authenticated using ((select auth.uid())=id) with check ((select auth.uid())=id);
create policy profile_delete on public.profiles for delete to authenticated using ((select auth.uid())=id);
create policy deck_read on public.decks for select to anon,authenticated using (is_shared or (select auth.uid())=user_id);
create policy deck_insert on public.decks for insert to authenticated with check ((select auth.uid())=user_id);
create policy deck_update on public.decks for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy deck_delete on public.decks for delete to authenticated using ((select auth.uid())=user_id);
create policy entry_read on public.entries for select to anon,authenticated using ((select auth.uid())=user_id or exists (select 1 from public.decks d where d.id=deck_id and d.is_shared));
create policy entry_insert on public.entries for insert to authenticated with check ((select auth.uid())=user_id and exists (select 1 from public.decks d where d.id=deck_id and d.user_id=(select auth.uid())));
create policy entry_update on public.entries for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id and exists (select 1 from public.decks d where d.id=deck_id and d.user_id=(select auth.uid())));
create policy entry_delete on public.entries for delete to authenticated using ((select auth.uid())=user_id);
