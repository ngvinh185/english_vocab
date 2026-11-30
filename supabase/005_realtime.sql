-- Send row changes of each user's own data to Supabase Realtime (RLS still decides who receives them).
do $$
declare t text;
begin
 foreach t in array array['decks','entries','review_states','plans','submissions','drafts','profiles'] loop
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
   execute format('alter publication supabase_realtime add table public.%I',t);
  end if;
 end loop;
end $$;
