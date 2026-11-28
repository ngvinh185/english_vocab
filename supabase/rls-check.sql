-- Isolated fixtures, always rolled back. No application/user data is used.
begin;
insert into auth.users(id,aud,role,email) values
('11111111-1111-4111-8111-111111111111','authenticated','authenticated','lexilane-rls-a@example.invalid'),
('22222222-2222-4222-8222-222222222222','authenticated','authenticated','lexilane-rls-b@example.invalid');
insert into private.app_admins(user_id) values('11111111-1111-4111-8111-111111111111');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}',true);
insert into public.decks(id,name) values('33333333-3333-4333-8333-333333333333','RLS fixture');
insert into public.entries(id,deck_id,word,meaning) values('44444444-4444-4444-8444-444444444444','33333333-3333-4333-8333-333333333333','try','thử');
insert into public.submissions(lesson_id,kind,content) values('rls-fixture','writing','My private draft');
insert into public.drafts(lesson_id,content) values('rls-fixture','Unsubmitted draft');
insert into public.profiles(id,display_name) values('11111111-1111-4111-8111-111111111111','Private A');
insert into storage.objects(bucket_id,name) values('lexilane-audio','11111111-1111-4111-8111-111111111111/rls-fixture.webm');
insert into public.app_content(id,kind,data,published) values
('rls-fixture-draft','lesson','{"title":"Draft"}',false),('rls-fixture-public','lesson','{"title":"Published"}',true);
select public.record_review('{"id":"rls-review-1","entry_id":"44444444-4444-4444-8444-444444444444","rating":"good","mode":"flashcard","correct":true,"seconds":15}',
 '{"mastery":1,"interval_days":1,"repetitions":1,"lapses":0,"due_at":"2026-11-29T08:00:00Z","last_review_at":"2026-11-28T08:00:00Z"}');
select public.record_review('{"id":"rls-review-1","entry_id":"44444444-4444-4444-8444-444444444444","rating":"good","mode":"flashcard","correct":true,"seconds":15}',
 '{"mastery":4,"interval_days":10,"repetitions":99,"lapses":0,"due_at":"2026-12-09T08:00:00Z","last_review_at":"2026-11-28T08:00:00Z"}');
do $$ begin
  if (select count(*) from public.decks where id='33333333-3333-4333-8333-333333333333')<>1 then raise exception 'Owner cannot read own deck'; end if;
  if (select repetitions from public.review_states where entry_id='44444444-4444-4444-8444-444444444444')<>1 then raise exception 'Duplicate review changed progress'; end if;
  if not public.is_current_admin() then raise exception 'Provisioned admin not recognized'; end if;
end $$;
select set_config('request.jwt.claims','{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated","user_metadata":{"role":"admin","is_admin":true}}',true);
do $$ declare changed integer; begin
  if exists(select 1 from public.decks where id='33333333-3333-4333-8333-333333333333') then raise exception 'Private deck leaked to B'; end if;
  if exists(select 1 from public.entries where id='44444444-4444-4444-8444-444444444444') then raise exception 'Private entry leaked to B'; end if;
  if exists(select 1 from public.review_states where entry_id='44444444-4444-4444-8444-444444444444') then raise exception 'Progress leaked to B'; end if;
  if exists(select 1 from public.review_events where id='rls-review-1') then raise exception 'Review history leaked to B'; end if;
  if exists(select 1 from public.submissions where lesson_id='rls-fixture') then raise exception 'Private writing leaked to B'; end if;
  if exists(select 1 from public.drafts where lesson_id='rls-fixture') then raise exception 'Private draft leaked to B'; end if;
  if exists(select 1 from public.profiles where id='11111111-1111-4111-8111-111111111111') then raise exception 'Profile leaked to B'; end if;
  update public.profiles set display_name='unauthorized' where id='11111111-1111-4111-8111-111111111111';
  get diagnostics changed=row_count;
  if changed<>0 then raise exception 'B changed A profile'; end if;
  if exists(select 1 from storage.objects where bucket_id='lexilane-audio' and name like '%rls-fixture.webm') then raise exception 'Private audio leaked to B'; end if;
  if exists(select 1 from public.app_content where id='rls-fixture-draft') then raise exception 'Draft leaked to B'; end if;
  if public.is_current_admin() then raise exception 'User metadata escalated to admin'; end if;
  begin
    insert into private.app_admins(user_id) values('22222222-2222-4222-8222-222222222222');
    raise exception 'B granted itself admin';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.app_content(id,kind,data,published) values('rls-unauthorized','lesson','{}',true);
    raise exception 'B published content';
  exception when insufficient_privilege then null; end;
  begin
    insert into storage.objects(bucket_id,name) values('lexilane-audio','11111111-1111-4111-8111-111111111111/rls-attack.webm');
    raise exception 'B wrote A audio folder';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.review_states(id,entry_id) values('44444444-4444-4444-8444-444444444444','44444444-4444-4444-8444-444444444444');
    raise exception 'B wrote progress of A entry';
  exception when insufficient_privilege or foreign_key_violation or unique_violation then null; end;
  update public.decks set name='unauthorized' where id='33333333-3333-4333-8333-333333333333';
  get diagnostics changed=row_count;
  if changed<>0 then raise exception 'B changed A deck'; end if;
  begin
    insert into public.entries(deck_id,word,meaning) values('33333333-3333-4333-8333-333333333333','attack','attack');
    raise exception 'B inserted into A deck';
  exception when insufficient_privilege or foreign_key_violation then null; end;
end $$;
select set_config('request.jwt.claims','{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}',true);
do $$ begin
  begin
    update public.decks set user_id='22222222-2222-4222-8222-222222222222' where id='33333333-3333-4333-8333-333333333333';
    raise exception 'Owner reassignment was allowed';
  exception when insufficient_privilege or foreign_key_violation then null; end;
end $$;
update public.decks set is_shared=true where id='33333333-3333-4333-8333-333333333333';
select set_config('request.jwt.claims','{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}',true);
do $$ begin
  if not exists(select 1 from public.entries where id='44444444-4444-4444-8444-444444444444') then raise exception 'Shared entry unavailable to B'; end if;
  if exists(select 1 from public.review_states where entry_id='44444444-4444-4444-8444-444444444444') then raise exception 'Sharing exposed progress'; end if;
end $$;
set local role anon;
select set_config('request.jwt.claims','{}',true);
do $$ begin
  if not exists(select 1 from public.entries where id='44444444-4444-4444-8444-444444444444') then raise exception 'Shared content unavailable'; end if;
  if exists(select 1 from public.app_content where id='rls-fixture-draft') then raise exception 'Draft leaked to anonymous'; end if;
  if not exists(select 1 from public.app_content where id='rls-fixture-public') then raise exception 'Published content unavailable'; end if;
  begin
    perform * from public.review_states;
    raise exception 'Anonymous accessed progress table';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.decks(name) values('anonymous write');
    raise exception 'Anonymous write allowed';
  exception when insufficient_privilege then null; end;
end $$;
rollback;
