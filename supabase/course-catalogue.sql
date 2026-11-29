-- Hosted schema change: a private vocabulary deck is created only for a selected goal.
alter table public.decks add column if not exists course_level integer check(course_level in (350,550,750,900));
alter table public.entries add column if not exists topic text not null default '' check(char_length(topic)<=160);
with candidates as (
 select id,case substring(name from '(350|550|750|900)\+?$') when '350' then 350 when '550' then 550 when '750' then 750 when '900' then 900 end as level,
 row_number() over(partition by user_id,name order by created_at,id) as ordinal
 from public.decks where name ~ '^TOEIC · Mục tiêu (350|550|750|900\+?)$' and course_level is null
)
update public.decks d set course_level=c.level from candidates c
where c.id=d.id and c.ordinal=1 and c.level is not null
and not exists(select 1 from public.decks existing where existing.user_id=d.user_id and existing.course_level=c.level);
create unique index if not exists decks_owner_course_unique on public.decks(user_id,course_level) where course_level is not null;
drop index if exists public.entries_user_catalogue_unique;
create unique index if not exists entries_deck_catalogue_unique on public.entries(user_id,deck_id,catalogue_id) where catalogue_id is not null;

create or replace function public.seed_course_catalogue(p_level integer,p_items jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare owner_id uuid:=auth.uid(); course_deck public.decks%rowtype; selected_level integer;
begin
 if owner_id is null then raise exception 'Authentication required.'; end if;
 select case when target_score<=350 then 350 when target_score<=550 then 550 when target_score<=750 then 750 else 900 end
 into selected_level from public.plans where user_id=owner_id;
 if selected_level is null or p_level is distinct from selected_level then raise exception 'Choose this goal first.'; end if;
 if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items)>500 or pg_column_size(p_items)>2097152 then raise exception 'Invalid vocabulary batch.'; end if;
 insert into public.decks(user_id,name,description,is_shared,course_level)
 values(owner_id,'TOEIC · Mục tiêu '||p_level::text||case when p_level=900 then '+' else '' end,'Bộ từ riêng của lộ trình, học theo chủ đề.',false,p_level)
 on conflict(user_id,course_level) where course_level is not null do nothing;
 select * into strict course_deck from public.decks where user_id=owner_id and course_level=p_level;
 insert into public.entries(user_id,deck_id,catalogue_id,word,meaning,pos,ipa,example,translation,topic,context,tags,patterns,collocations)
 select owner_id,course_deck.id,x.catalogue_id,x.word,x.meaning,coalesce(x.pos,''),coalesce(x.ipa,''),coalesce(x.example,''),coalesce(x.translation,''),coalesce(x.topic,''),coalesce(x.context,''),coalesce(x.tags,'[]'::jsonb),coalesce(x.patterns,'[]'::jsonb),coalesce(x.collocations,'[]'::jsonb)
 from jsonb_to_recordset(p_items) as x(catalogue_id text,word text,meaning text,pos text,ipa text,example text,translation text,topic text,context text,tags jsonb,patterns jsonb,collocations jsonb)
 where x.catalogue_id is not null
 on conflict do nothing;
 -- Fill missing pairs or correct an exact, unchanged published pair. User edits stay private.
 update public.entries e set
 word=case when lower(btrim(e.word))=lower(btrim(x.source_correction->>'word')) and lower(btrim(e.meaning))=lower(btrim(x.source_correction->>'meaning')) then x.word else e.word end,
 meaning=case when lower(btrim(e.word))=lower(btrim(x.source_correction->>'word')) and lower(btrim(e.meaning))=lower(btrim(x.source_correction->>'meaning')) then x.meaning else e.meaning end,
 pos=case when lower(btrim(e.word))=lower(btrim(x.source_correction->>'word')) and lower(btrim(e.meaning))=lower(btrim(x.source_correction->>'meaning')) and lower(btrim(coalesce(e.pos,'')))=lower(btrim(x.source_correction->>'pos')) then coalesce(x.pos,'') else e.pos end,
 ipa=case when lower(btrim(e.word))=lower(btrim(x.source_correction->>'word')) and lower(btrim(e.meaning))=lower(btrim(x.source_correction->>'meaning')) and btrim(coalesce(e.ipa,''))=btrim(x.source_correction->>'ipa') then coalesce(x.ipa,'') else e.ipa end,
 patterns=case when lower(btrim(e.word))=lower(btrim(x.source_correction->>'word')) and lower(btrim(e.meaning))=lower(btrim(x.source_correction->>'meaning')) and e.patterns=x.source_correction->'patterns' then coalesce(x.patterns,'[]'::jsonb) else e.patterns end,
 example=x.example,translation=x.translation
 from jsonb_to_recordset(p_items) as x(catalogue_id text,word text,meaning text,pos text,ipa text,patterns jsonb,example text,translation text,source_correction jsonb,example_correction jsonb)
 where e.user_id=owner_id and e.deck_id=course_deck.id and e.catalogue_id=x.catalogue_id
 and ((lower(btrim(e.word))=lower(btrim(x.word)) and lower(btrim(e.meaning))=lower(btrim(x.meaning)))
 or (lower(btrim(e.word))=lower(btrim(x.source_correction->>'word')) and lower(btrim(e.meaning))=lower(btrim(x.source_correction->>'meaning'))))
 and ((btrim(coalesce(e.example,''))='' and btrim(coalesce(e.translation,''))='')
 or (btrim(coalesce(x.example_correction->>'example',''))<>'' and btrim(coalesce(x.example_correction->>'translation',''))<>''
 and e.example=x.example_correction->>'example' and e.translation=x.example_correction->>'translation'))
 and not exists(select 1 from public.entries other where other.user_id=owner_id and other.deck_id=e.deck_id and other.id<>e.id and lower(btrim(other.word))=lower(btrim(x.word)) and lower(btrim(other.meaning))=lower(btrim(x.meaning)))
 and btrim(coalesce(x.example,''))<>'' and btrim(coalesce(x.translation,''))<>'';
 return to_jsonb(course_deck);
end $$;
revoke all on function public.seed_course_catalogue(integer,jsonb) from public,anon;
grant execute on function public.seed_course_catalogue(integer,jsonb) to authenticated;
