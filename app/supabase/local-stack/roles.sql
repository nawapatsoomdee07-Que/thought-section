-- บทบาทแบบเดียวกับ Supabase (สำหรับทดสอบในเครื่องเท่านั้น)
create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;
create role authenticator login password 'postgres' noinherit;
grant anon, authenticated, service_role to authenticator;
create role supabase_auth_admin login password 'postgres' createrole;
create role supabase_admin login superuser password 'postgres';
create schema auth authorization supabase_auth_admin;
grant create on database postgres to supabase_auth_admin;
alter role supabase_auth_admin set search_path = auth;
grant usage on schema auth to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
create schema if not exists _realtime authorization supabase_admin;
create schema if not exists realtime authorization supabase_admin;
create publication supabase_realtime;
