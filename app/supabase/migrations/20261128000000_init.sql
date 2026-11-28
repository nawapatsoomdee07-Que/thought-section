-- ภาพตัดความคิด · โครงฐานข้อมูลบน Supabase
-- รันครั้งเดียวใน Supabase → SQL Editor (รันซ้ำได้ ไม่พัง)
--
-- โครงข้อมูลแบบตาราง ตรงกับในแอป: ชั้น / อาคาร / ความคิด / เส้นเชื่อม
-- ทุกแถวผูกกับ "พื้นที่ความคิด" (workspace) หนึ่งชุด
-- สิทธิ์ 3 ระดับ: owner (เจ้าของ) · editor (แก้ได้) · viewer (ดูอย่างเดียว) — คุมด้วย RLS ในฐานข้อมูล

-- ───────── ตาราง ─────────
create table if not exists public.workspaces (
  id          uuid primary key default gen_random_uuid(),
  name        text not null default 'พื้นที่ความคิดใหม่',
  next_no     int  not null default 1,
  created_by  uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now()
);

create table if not exists public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  email        text,
  role         text not null check (role in ('owner', 'editor', 'viewer')),
  created_at   timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

-- เชิญด้วยอีเมล: คนที่ยังไม่เคยล็อกอินก็เชิญได้ พอเขาล็อกอินครั้งแรก claim_invites() จะรับสิทธิ์ให้
create table if not exists public.workspace_invites (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  email        text not null,
  role         text not null check (role in ('editor', 'viewer')),
  invited_by   uuid default auth.uid(),
  created_at   timestamptz not null default now(),
  primary key (workspace_id, email)
);

-- id ของแถวมาจากแอป (สร้างฝั่งเครื่องได้ทันที ไม่ต้องรอเซิร์ฟเวอร์) จึงใช้ (workspace_id, id) เป็นคีย์
-- client_id = เครื่องที่แก้ล่าสุด ใช้กันไม่ให้เครื่องตัวเองรับการเปลี่ยนแปลงของตัวเองซ้ำ
create table if not exists public.layers (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  id        text not null,
  name      text not null,
  color     text not null,
  ord       int  not null,
  client_id text,
  updated_at timestamptz not null default now(),
  primary key (workspace_id, id)
);

create table if not exists public.groups (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  id        text not null,
  name      text not null,
  hatch     text not null,
  x real not null, y real not null, w real not null, h real not null,
  client_id text,
  updated_at timestamptz not null default now(),
  primary key (workspace_id, id)
);

create table if not exists public.thoughts (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  id        text not null,
  no        int  not null,
  title     text not null,
  layer_id  text,             -- null = อยู่บนโต๊ะร่าง
  group_id  text,             -- null = ไม่สังกัดอาคาร
  x real not null default 0, y real not null default 0,
  origin    text,
  tools     text,
  how_to    text,
  hotlink   text,
  created_at timestamptz not null default now(),
  client_id text,
  updated_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  primary key (workspace_id, id)
);

create table if not exists public.links (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  id        text not null,
  from_id   text not null,
  to_id     text not null,
  type      text not null check (type in ('data', 'call', 'handoff')),
  note      text,
  client_id text,
  updated_at timestamptz not null default now(),
  primary key (workspace_id, id)
);

create index if not exists members_user_idx on public.workspace_members(user_id);
create index if not exists invites_email_idx on public.workspace_invites(lower(email));

-- ───────── ฟังก์ชันตรวจสิทธิ์ (security definer: อ่านตารางสมาชิกได้โดยไม่วนเข้า RLS ตัวเอง) ─────────
create or replace function public.ws_role(ws uuid) returns text
language sql stable security definer set search_path = public as $$
  select role from public.workspace_members where workspace_id = ws and user_id = auth.uid()
$$;

create or replace function public.can_read(ws uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.ws_role(ws) is not null
$$;

create or replace function public.can_edit(ws uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.ws_role(ws) in ('owner', 'editor')
$$;

-- สร้างพื้นที่แล้ว ผู้สร้างเป็นเจ้าของอัตโนมัติ
create or replace function public.add_owner() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.workspace_members (workspace_id, user_id, email, role)
  values (new.id, new.created_by, (select email from auth.users where id = new.created_by), 'owner')
  on conflict do nothing;
  return new;
end $$;
drop trigger if exists workspaces_add_owner on public.workspaces;
create trigger workspaces_add_owner after insert on public.workspaces
  for each row execute function public.add_owner();

-- รับคำเชิญที่ส่งมาถึงอีเมลของคนที่ล็อกอินอยู่ (แอปเรียกหลังล็อกอิน)
create or replace function public.claim_invites() returns int
language plpgsql security definer set search_path = public as $$
declare my_email text; n int;
begin
  select lower(email) into my_email from auth.users where id = auth.uid();
  if my_email is null then return 0; end if;
  insert into public.workspace_members (workspace_id, user_id, email, role)
    select workspace_id, auth.uid(), my_email, role from public.workspace_invites where lower(email) = my_email
    on conflict (workspace_id, user_id) do nothing;
  get diagnostics n = row_count;
  delete from public.workspace_invites where lower(email) = my_email;
  return n;
end $$;

-- ───────── RLS ─────────
alter table public.workspaces        enable row level security;
alter table public.workspace_members enable row level security;
alter table public.workspace_invites enable row level security;
alter table public.layers   enable row level security;
alter table public.groups   enable row level security;
alter table public.thoughts enable row level security;
alter table public.links    enable row level security;

drop policy if exists ws_select on public.workspaces;
drop policy if exists ws_insert on public.workspaces;
drop policy if exists ws_update on public.workspaces;
drop policy if exists ws_delete on public.workspaces;
create policy ws_select on public.workspaces for select using (public.can_read(id) or created_by = auth.uid());
create policy ws_insert on public.workspaces for insert with check (created_by = auth.uid());
create policy ws_update on public.workspaces for update using (public.can_edit(id));
create policy ws_delete on public.workspaces for delete using (public.ws_role(id) = 'owner');

drop policy if exists mem_select on public.workspace_members;
drop policy if exists mem_owner  on public.workspace_members;
create policy mem_select on public.workspace_members for select using (public.can_read(workspace_id));
-- เฉพาะเจ้าของจัดการสมาชิก และห้ามแก้แถวเจ้าของ (กันเจ้าของลบตัวเองจนพื้นที่ไม่มีเจ้าของ)
create policy mem_owner on public.workspace_members for all
  using (public.ws_role(workspace_id) = 'owner' and role <> 'owner')
  with check (public.ws_role(workspace_id) = 'owner' and role <> 'owner');

drop policy if exists inv_owner on public.workspace_invites;
create policy inv_owner on public.workspace_invites for all
  using (public.ws_role(workspace_id) = 'owner')
  with check (public.ws_role(workspace_id) = 'owner');

do $$
declare t text;
begin
  foreach t in array array['layers', 'groups', 'thoughts', 'links'] loop
    execute format('drop policy if exists %1$s_select on public.%1$s', t);
    execute format('drop policy if exists %1$s_write on public.%1$s', t);
    execute format('create policy %1$s_select on public.%1$s for select using (public.can_read(workspace_id))', t);
    execute format('create policy %1$s_write on public.%1$s for all using (public.can_edit(workspace_id)) with check (public.can_edit(workspace_id))', t);
  end loop;
end $$;

-- ───────── เรียลไทม์: ให้ทุกเครื่องเห็นการเปลี่ยนแปลงทันที ─────────
alter table public.layers   replica identity full;
alter table public.groups   replica identity full;
alter table public.thoughts replica identity full;
alter table public.links    replica identity full;
alter table public.workspaces replica identity full;
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['layers', 'groups', 'thoughts', 'links', 'workspaces'] loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant execute on function public.claim_invites() to authenticated;
