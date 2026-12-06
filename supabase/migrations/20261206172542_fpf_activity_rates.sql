create table public.fpf_activity_settings (
  owner_user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  activity_types jsonb not null check (jsonb_typeof(activity_types) = 'array'),
  revision uuid not null default gen_random_uuid()
);

alter table public.fpf_activity_settings enable row level security;

revoke all on public.fpf_activity_settings from public, anon, authenticated;
grant select, insert on public.fpf_activity_settings to authenticated;
grant update (activity_types, revision) on public.fpf_activity_settings to authenticated;

create policy fpf_settings_read on public.fpf_activity_settings
for select to authenticated using (owner_user_id = (select auth.uid()));

create policy fpf_settings_create on public.fpf_activity_settings
for insert to authenticated with check (owner_user_id = (select auth.uid()));

create policy fpf_settings_update on public.fpf_activity_settings
for update to authenticated using (owner_user_id = (select auth.uid()))
with check (owner_user_id = (select auth.uid()));
