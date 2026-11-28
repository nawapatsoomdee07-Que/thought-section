-- เพิ่ม "บริษัท" (ย่าน) ที่รวมอาคารเข้าด้วยกัน — รันซ้ำได้
-- ต้องรันก่อน deploy แอปเวอร์ชันที่มีบริษัท เพราะแอปจะส่งคอลัมน์ company_id ของอาคาร

create table if not exists public.companies (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  id        text not null,
  name      text not null,
  color     text not null,
  client_id text,
  updated_at timestamptz not null default now(),
  primary key (workspace_id, id)
);

-- อาคารสังกัดบริษัทได้ (null = ไม่สังกัด)
alter table public.groups add column if not exists company_id text;

alter table public.companies enable row level security;
drop policy if exists companies_select on public.companies;
drop policy if exists companies_write on public.companies;
create policy companies_select on public.companies for select using (public.can_read(workspace_id));
create policy companies_write on public.companies for all using (public.can_edit(workspace_id)) with check (public.can_edit(workspace_id));

alter table public.companies replica identity full;
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'companies') then
    alter publication supabase_realtime add table public.companies;
  end if;
end $$;

grant select, insert, update, delete on public.companies to authenticated;
