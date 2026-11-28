create table public.review_states (
 id uuid primary key, user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 entry_id uuid not null, mastery smallint not null default 0 check(mastery between 0 and 4),
 interval_days integer not null default 0 check(interval_days between 0 and 36500), repetitions integer not null default 0 check(repetitions>=0),
 lapses integer not null default 0 check(lapses>=0), due_at timestamptz not null default now(), last_review_at timestamptz,
 check(id=entry_id), foreign key(entry_id,user_id) references public.entries(id,user_id) on delete cascade
);
create table public.review_events (
 id text primary key check(char_length(id) between 1 and 128), user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 entry_id uuid not null, rating text not null check(rating in('again','hard','good','easy')),
 mode text not null, answer text not null default '' check(char_length(answer)<=4000), correct boolean not null,
 seconds integer not null default 15 check(seconds between 0 and 600), created_at timestamptz not null default now(),
 foreign key(entry_id,user_id) references public.entries(id,user_id) on delete cascade
);
create table public.plans (
 id uuid primary key default gen_random_uuid(), user_id uuid not null unique default auth.uid() references auth.users(id) on delete cascade,
 track text not null check(track in('LR','SW')), current_score integer not null default 0, target_score integer not null,
 exam_date date not null, daily_minutes integer not null check(daily_minutes between 5 and 240), created_at timestamptz not null default now(),
 check(current_score>=0 and target_score>current_score and ((track='LR' and target_score<=990) or (track='SW' and target_score<=200)))
);
create table public.submissions (
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 kind text not null check(kind in('writing','speaking','quiz','exam','dictation')),
 lesson_id text not null, content text not null default '' check(char_length(content)<=25000),
 data jsonb not null default '{}'::jsonb check(pg_column_size(data)<=262144), seconds integer not null default 0 check(seconds between 0 and 86400),
 created_at timestamptz not null default now()
);
create table public.content_reports (
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 target_id text not null, reason text not null check(char_length(reason) between 3 and 3000),
 status text not null default 'open' check(status in('open','resolved')), created_at timestamptz not null default now()
);
create index review_states_owner_due on public.review_states(user_id,due_at);
create index review_events_owner_date on public.review_events(user_id,created_at desc);
create index review_events_entry_owner on public.review_events(entry_id,user_id);
create index submissions_owner_date on public.submissions(user_id,created_at desc);
create index reports_owner on public.content_reports(user_id);
do $$ declare tab text; begin
 foreach tab in array array['review_states','review_events','plans','submissions','content_reports'] loop
  execute format('alter table public.%I enable row level security',tab);
  execute format('revoke all on public.%I from anon,authenticated',tab);
  execute format('grant select,insert,update,delete on public.%I to authenticated',tab);
  execute format('create policy owner_read on public.%I for select to authenticated using ((select auth.uid())=user_id)',tab);
  execute format('create policy owner_insert on public.%I for insert to authenticated with check ((select auth.uid())=user_id)',tab);
  execute format('create policy owner_update on public.%I for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id)',tab);
  execute format('create policy owner_delete on public.%I for delete to authenticated using ((select auth.uid())=user_id)',tab);
 end loop;
end $$;

create schema if not exists private;
revoke all on schema private from public,anon;
grant usage on schema private to authenticated;
create table private.app_admins(user_id uuid primary key references auth.users(id) on delete cascade);
alter table private.app_admins enable row level security;
revoke all on private.app_admins from public,anon,authenticated;
create function private.is_app_admin() returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from private.app_admins where user_id=auth.uid());
$$;
revoke all on function private.is_app_admin() from public,anon;
grant execute on function private.is_app_admin() to authenticated;
create function public.is_current_admin() returns boolean language sql stable security invoker set search_path='' as $$ select private.is_app_admin(); $$;
revoke all on function public.is_current_admin() from public,anon;
grant execute on function public.is_current_admin() to authenticated;
create table public.app_content (
 id text primary key check(char_length(id)<=160), kind text not null check(kind in('lesson','question','deck','practice')),
 data jsonb not null check(pg_column_size(data)<=1048576), published boolean not null default false,
 updated_at timestamptz not null default now()
);
alter table public.app_content enable row level security;
revoke all on public.app_content from anon,authenticated;
grant select on public.app_content to anon,authenticated;
grant insert,update,delete on public.app_content to authenticated;
create policy content_public_read on public.app_content for select to anon,authenticated using(published);
create policy content_admin_read on public.app_content for select to authenticated using((select private.is_app_admin()));
create policy content_admin_insert on public.app_content for insert to authenticated with check((select private.is_app_admin()));
create policy content_admin_update on public.app_content for update to authenticated using((select private.is_app_admin())) with check((select private.is_app_admin()));
create policy content_admin_delete on public.app_content for delete to authenticated using((select private.is_app_admin()));
create policy reports_admin_read on public.content_reports for select to authenticated using((select private.is_app_admin()));
create policy reports_admin_update on public.content_reports for update to authenticated using((select private.is_app_admin())) with check((select private.is_app_admin()));

create function public.record_review(p_event jsonb,p_state jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare inserted integer; result jsonb;
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
 insert into public.review_events(id,entry_id,rating,mode,answer,correct,seconds,created_at)
 values(p_event->>'id',(p_event->>'entry_id')::uuid,p_event->>'rating',p_event->>'mode',coalesce(p_event->>'answer',''),(p_event->>'correct')::boolean,(p_event->>'seconds')::integer,coalesce((p_event->>'created_at')::timestamptz,now())) on conflict(id) do nothing;
 get diagnostics inserted=row_count;
 if inserted=1 then
  insert into public.review_states(id,entry_id,mastery,interval_days,repetitions,lapses,due_at,last_review_at)
  values((p_event->>'entry_id')::uuid,(p_event->>'entry_id')::uuid,(p_state->>'mastery')::smallint,(p_state->>'interval_days')::integer,(p_state->>'repetitions')::integer,(p_state->>'lapses')::integer,(p_state->>'due_at')::timestamptz,(p_state->>'last_review_at')::timestamptz)
  on conflict(id) do update set mastery=excluded.mastery,interval_days=excluded.interval_days,repetitions=excluded.repetitions,lapses=excluded.lapses,due_at=excluded.due_at,last_review_at=excluded.last_review_at;
 end if;
 select to_jsonb(s) into result from public.review_states s where s.id=(p_event->>'entry_id')::uuid;
 return result;
end $$;
revoke all on function public.record_review(jsonb,jsonb) from public,anon;
grant execute on function public.record_review(jsonb,jsonb) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('lexilane-audio','lexilane-audio',false,10485760,array['audio/webm','audio/ogg','audio/mp4','audio/mpeg','audio/wav']) on conflict(id) do nothing;
create policy lexilane_audio_read on storage.objects for select to authenticated using(bucket_id='lexilane-audio' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy lexilane_audio_insert on storage.objects for insert to authenticated with check(bucket_id='lexilane-audio' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy lexilane_audio_update on storage.objects for update to authenticated using(bucket_id='lexilane-audio' and (storage.foldername(name))[1]=(select auth.uid())::text) with check(bucket_id='lexilane-audio' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy lexilane_audio_delete on storage.objects for delete to authenticated using(bucket_id='lexilane-audio' and (storage.foldername(name))[1]=(select auth.uid())::text);
