-- Temporary fixtures, no account data changed; always rolled back.
begin;
insert into auth.users(id,aud,role,email) values
('11111111-1111-4111-8111-111111111111','authenticated','authenticated','catalogue-a@example.invalid'),
('22222222-2222-4222-8222-222222222222','authenticated','authenticated','catalogue-b@example.invalid');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}',true);
insert into public.decks(id,name) values('33333333-3333-4333-8333-333333333333','Catalogue A');
insert into public.entries(id,deck_id,word,meaning,catalogue_id)
values('44444444-4444-4444-8444-444444444444','33333333-3333-4333-8333-333333333333','receipt','biên nhận','catalogue-rls-check');
do $$ begin
  begin
    insert into public.entries(deck_id,word,meaning,catalogue_id)
    values('33333333-3333-4333-8333-333333333333','another term','another meaning','catalogue-rls-check');
    raise exception 'Duplicate catalogue identity was accepted';
  exception when unique_violation then null;
  end;
end $$;
select set_config('request.jwt.claims','{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}',true);
insert into public.decks(id,name) values('55555555-5555-4555-8555-555555555555','Catalogue B');
insert into public.entries(deck_id,word,meaning,catalogue_id)
values('55555555-5555-4555-8555-555555555555','receipt','biên nhận','catalogue-rls-check');
do $$ begin
  if (select count(*) from public.entries where catalogue_id='catalogue-rls-check')<>1 then
    raise exception 'Catalogue identity exposed another account';
  end if;
  update public.entries set note='forged' where id='44444444-4444-4444-8444-444444444444';
  if found then raise exception 'Account B edited account A'; end if;
end $$;
reset role;
rollback;
