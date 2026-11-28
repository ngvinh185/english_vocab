-- Explicit deny-all protects the role assignment table, including accidental future grants.
create policy app_admins_deny_clients on private.app_admins as restrictive for all to anon,authenticated using(false) with check(false);
create index entries_owner on public.entries(user_id);
create index review_states_entry_owner on public.review_states(entry_id,user_id);
drop policy content_public_read on public.app_content;
drop policy content_admin_read on public.app_content;
create policy content_anon_read on public.app_content for select to anon using(published);
create policy content_member_read on public.app_content for select to authenticated using(published or (select private.is_app_admin()));
drop policy owner_read on public.content_reports;
drop policy reports_admin_read on public.content_reports;
create policy reports_read on public.content_reports for select to authenticated using((select auth.uid())=user_id or (select private.is_app_admin()));
drop policy owner_update on public.content_reports;
drop policy reports_admin_update on public.content_reports;
create policy reports_update on public.content_reports for update to authenticated using((select auth.uid())=user_id or (select private.is_app_admin())) with check((select auth.uid())=user_id or (select private.is_app_admin()));
