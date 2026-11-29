-- Exercise authenticated RPC and ownership, then roll back every fixture.
begin;
insert into auth.users(id,aud,role,email) values
('11111111-1111-4111-8111-111111111111','authenticated','authenticated','course-a@example.invalid'),
('22222222-2222-4222-8222-222222222222','authenticated','authenticated','course-b@example.invalid');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}',true);
do $$ begin
 begin
  perform public.seed_course_catalogue(350,'[]');
  raise exception 'Course existed without selected goal';
 exception when raise_exception then
  if sqlerrm <> 'Choose this goal first.' then raise; end if;
 end;
end $$;
insert into public.plans(track,target_score,exam_date,daily_minutes) values('LR',350,current_date+90,20);
select public.seed_course_catalogue(350,'[{"catalogue_id":"rls-source","word":"receipt","meaning":"biên nhận","topic":"Tài chính"}]');
update public.entries set note='private note' where catalogue_id='rls-source';
select public.seed_course_catalogue(350,'[{"catalogue_id":"rls-source","word":"receipt","meaning":"new gloss"}]');
do $$ begin
 if (select count(*) from public.entries where catalogue_id='rls-source')<>1 then raise exception 'Seed duplicated a word'; end if;
 if not exists(select 1 from public.entries where catalogue_id='rls-source' and note='private note' and meaning='biên nhận') then raise exception 'Seed overwrote personal fields'; end if;
end $$;
update public.plans set target_score=550;
select public.seed_course_catalogue(550,'[{"catalogue_id":"rls-source","word":"receipt","meaning":"biên nhận"}]');
do $$ begin
 if (select count(*) from public.decks where course_level is not null)<>2 then raise exception 'Goals did not have separate decks'; end if;
 if (select count(*) from public.entries where catalogue_id='rls-source')<>2 then raise exception 'Overlapping goal vocabulary was rejected'; end if;
end $$;
select set_config('request.jwt.claims','{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}',true);
do $$ begin
 if exists(select 1 from public.entries where catalogue_id='rls-source') then raise exception 'Private words leaked'; end if;
 update public.entries set note='forged' where catalogue_id='rls-source';
 if found then raise exception 'Another user edited private words'; end if;
end $$;
reset role;
rollback;
