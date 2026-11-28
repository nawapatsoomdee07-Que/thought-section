#!/usr/bin/env bash
# ประกอบ Supabase ชุดเล็กในเครื่องสำหรับทดสอบ (ฐานข้อมูล + ล็อกอิน + API + เรียลไทม์ + กล่องจดหมายจำลอง)
set -euo pipefail
cd "$(dirname "$0")"
SECRET=super-secret-jwt-token-with-at-least-32-characters-long
eval "$(node keys.cjs $SECRET)"
docker rm -f sb-db sb-auth sb-rest sb-rt sb-mail >/dev/null 2>&1 || true
# ฐานข้อมูล: PostgreSQL 16 ของเครื่อง + wal2json (ระบบเรียลไทม์ของ Supabase ต้องใช้)
#   apt-get install -y postgresql-16 postgresql-16-wal2json
pg_dropcluster --stop 16 sb >/dev/null 2>&1 || true
pg_createcluster 16 sb -p 54322 -- --auth-local=trust --auth-host=md5 >/dev/null
cat >> /etc/postgresql/16/sb/postgresql.conf <<CONF
listen_addresses = '127.0.0.1'
wal_level = logical
max_replication_slots = 10
max_wal_senders = 10
output_plugin_libraries = 'wal2json'
CONF
echo "host replication all 127.0.0.1/32 md5" >> /etc/postgresql/16/sb/pg_hba.conf
pg_ctlcluster 16 sb start
until pg_isready -h 127.0.0.1 -p 54322 >/dev/null 2>&1; do sleep 1; done
su postgres -c "psql -q -p 54322 -c \"alter role postgres password 'postgres'\"" 
su postgres -c "psql -q -p 54322" < roles.sql
docker run -d --name sb-mail --network host axllent/mailpit:v1.21 --smtp 127.0.0.1:1025 --listen 127.0.0.1:8025 >/dev/null
docker run -d --name sb-auth --network host \
  -e API_EXTERNAL_URL=http://127.0.0.1:54321/auth/v1 -e GOTRUE_API_HOST=127.0.0.1 -e PORT=9999 \
  -e GOTRUE_DB_DRIVER=postgres -e GOTRUE_DB_DATABASE_URL="postgres://supabase_auth_admin:postgres@127.0.0.1:54322/postgres" \
  -e GOTRUE_SITE_URL=http://127.0.0.1:4173 -e GOTRUE_URI_ALLOW_LIST="http://127.0.0.1:4173/**,http://localhost:4173/**" \
  -e GOTRUE_JWT_SECRET=$SECRET -e GOTRUE_JWT_AUD=authenticated -e GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated -e GOTRUE_JWT_ADMIN_ROLES=service_role -e GOTRUE_JWT_EXP=3600 \
  -e GOTRUE_EXTERNAL_EMAIL_ENABLED=true -e GOTRUE_MAILER_AUTOCONFIRM=false -e GOTRUE_DISABLE_SIGNUP=false \
  -e GOTRUE_SMTP_HOST=127.0.0.1 -e GOTRUE_SMTP_PORT=1025 -e GOTRUE_SMTP_USER=x -e GOTRUE_SMTP_PASS=x -e GOTRUE_SMTP_ADMIN_EMAIL=noreply@example.com \
  -e GOTRUE_MAILER_URLPATHS_CONFIRMATION=/auth/v1/verify -e GOTRUE_MAILER_URLPATHS_MAGIC_LINK=/auth/v1/verify \
  -e GOTRUE_RATE_LIMIT_EMAIL_SENT=1000 \
  supabase/gotrue:v2.164.0 >/dev/null
until curl -sf http://127.0.0.1:9999/health >/dev/null; do sleep 1; done
for f in ../migrations/*.sql; do su postgres -c "psql -q -p 54322 -v ON_ERROR_STOP=1" < "$f"; done
su postgres -c "psql -q -p 54322 -c \"notify pgrst, 'reload schema'\""
docker run -d --name sb-rest --network host -e PGRST_SERVER_PORT=3000 \
  -e PGRST_DB_URI="postgres://authenticator:postgres@127.0.0.1:54322/postgres" -e PGRST_DB_SCHEMAS=public -e PGRST_DB_ANON_ROLE=anon \
  -e PGRST_JWT_SECRET=$SECRET postgrest/postgrest:v12.2.3 >/dev/null
docker run -d --name sb-rt --network host -e PORT=4000 \
  -e DB_HOST=127.0.0.1 -e DB_PORT=54322 -e DB_USER=supabase_admin -e DB_PASSWORD=postgres -e DB_NAME=postgres \
  -e DB_AFTER_CONNECT_QUERY='SET search_path TO _realtime' -e DB_ENC_KEY=supabaserealtime -e API_JWT_SECRET=$SECRET \
  -e SECRET_KEY_BASE=UpNVntn3cDxHJpq99YMc1T1AQgQpc8kfYTuRgBiYa15BLrx8etQoXz3gZv1/u2oq -e ERL_AFLAGS="-proto_dist inet_tcp" \
  -e DNS_NODES="''" -e RLIMIT_NOFILE=10000 -e APP_NAME=realtime -e SEED_SELF_HOST=true -e RUN_JANITOR=false \
  -v "$PWD/runtime.ipv4.exs:/app/releases/2.33.58/runtime.exs:ro" supabase/realtime:v2.33.58 >/dev/null
echo "VITE_SUPABASE_URL=http://127.0.0.1:54321" > ../../.env.local
echo "VITE_SUPABASE_ANON_KEY=$ANON" >> ../../.env.local
echo "stack up · mail UI http://127.0.0.1:8025 · gateway: node proxy.cjs"
