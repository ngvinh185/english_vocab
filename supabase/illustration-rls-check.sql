-- Exercise the authenticated public RPC; every fixture is rolled back.
begin;
insert into auth.users(id,aud,role,email) values
('33333333-3333-4333-8333-333333333333','authenticated','authenticated','illustration-a@example.invalid'),
('44444444-4444-4444-8444-444444444444','authenticated','authenticated','illustration-b@example.invalid');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}',true);
insert into public.plans(track,target_score,exam_date,daily_minutes) values('LR',350,current_date+90,20);
select public.seed_course_catalogue(350,'[
 {"catalogue_id":"illustration-empty","word":"invoice","meaning":"bill"},
 {"catalogue_id":"illustration-custom","word":"chair","meaning":"seat"},
 {"catalogue_id":"illustration-partial","word":"file","meaning":"document"},
 {"catalogue_id":"illustration-sense","word":"bank","meaning":"financial institution"}]');
update public.entries set note='personal note' where catalogue_id='illustration-empty';
update public.entries set example='My chair is green.',translation='custom translation' where catalogue_id='illustration-custom';
update public.entries set example='A personal example.' where catalogue_id='illustration-partial';
update public.entries set meaning='river edge' where catalogue_id='illustration-sense';
select public.seed_course_catalogue(350,'[
 {"catalogue_id":"illustration-empty","word":"invoice","meaning":"bill","example":"Please pay the invoice.","translation":"new translation"},
 {"catalogue_id":"illustration-custom","word":"chair","meaning":"seat","example":"Take a chair.","translation":"new translation"},
 {"catalogue_id":"illustration-partial","word":"file","meaning":"document","example":"Open the file.","translation":"new translation"},
 {"catalogue_id":"illustration-sense","word":"bank","meaning":"financial institution","example":"The bank is closed.","translation":"new translation"}]');
do $$ begin
 if not exists(select 1 from public.entries where catalogue_id='illustration-empty' and example='Please pay the invoice.' and translation='new translation' and note='personal note') then raise exception 'Missing pair was not filled safely'; end if;
 if not exists(select 1 from public.entries where catalogue_id='illustration-custom' and example='My chair is green.' and translation='custom translation') then raise exception 'Personal example was overwritten'; end if;
 if not exists(select 1 from public.entries where catalogue_id='illustration-partial' and example='A personal example.' and coalesce(translation,'')='') then raise exception 'Partial personal example was overwritten'; end if;
 if not exists(select 1 from public.entries where catalogue_id='illustration-sense' and meaning='river edge' and coalesce(example,'')='') then raise exception 'An example was attached to a changed sense'; end if;
 if (select count(*) from public.entries where catalogue_id like 'illustration-%')<>4 then raise exception 'Seeding duplicated entries'; end if;
end $$;
select set_config('request.jwt.claims','{"sub":"44444444-4444-4444-8444-444444444444","role":"authenticated"}',true);
insert into public.plans(track,target_score,exam_date,daily_minutes) values('LR',350,current_date+90,20);
select public.seed_course_catalogue(350,'[{"catalogue_id":"illustration-empty","word":"invoice","meaning":"bill","example":"Another invoice.","translation":"other account"}]');
do $$ begin
 if exists(select 1 from public.entries where catalogue_id='illustration-empty' and example='Please pay the invoice.') then raise exception 'Private example leaked'; end if;
end $$;
select set_config('request.jwt.claims','{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}',true);
do $$ begin
 if not exists(select 1 from public.entries where catalogue_id='illustration-empty' and example='Please pay the invoice.') then raise exception 'Another account changed the example'; end if;
end $$;
reset role;
rollback;
