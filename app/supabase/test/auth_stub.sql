-- จำลองส่วน auth ของ Supabase สำหรับทดสอบบน PostgreSQL ธรรมดา
create extension if not exists pgcrypto;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key, email text);
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to authenticated;
grant select on auth.users to authenticated;
grant execute on function auth.uid() to authenticated;
insert into auth.users values
  ('00000000-0000-0000-0000-00000000000a', 'jay@example.com'),
  ('00000000-0000-0000-0000-00000000000b', 'team@example.com'),
  ('00000000-0000-0000-0000-00000000000c', 'editor@example.com'),
  ('00000000-0000-0000-0000-00000000000d', 'outsider@example.com')
on conflict do nothing;
