-- ทดสอบสิทธิ์: A = เจ้าของ (พี่เจ) · B = ทีม (ดูอย่างเดียว) · C = แก้ได้ · D = คนนอก
\set ON_ERROR_STOP 0
\set QUIET 1
create or replace function pg_temp.as_user(u text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', u, false); end $$;
set role authenticated;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into workspaces (id, name) values ('11111111-1111-1111-1111-111111111111', 'งานพี่เจ');
select 'A เป็นเจ้าของอัตโนมัติ: ' || (select role from workspace_members where user_id = auth.uid()) as check;
insert into layers (workspace_id, id, name, color, ord) values ('11111111-1111-1111-1111-111111111111', 'L1', 'Program', '#3F3A33', 0);
insert into thoughts (workspace_id, id, no, title, layer_id) values ('11111111-1111-1111-1111-111111111111', 'T1', 1, 'ไอเดียแรก', 'L1');
insert into workspace_invites (workspace_id, email, role) values
  ('11111111-1111-1111-1111-111111111111', 'TEAM@example.com', 'viewer'),
  ('11111111-1111-1111-1111-111111111111', 'editor@example.com', 'editor');

select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
select 'D คนนอก เห็นความคิด: ' || count(*) from thoughts;
select 'D คนนอก เห็นพื้นที่: ' || count(*) from workspaces;
insert into thoughts (workspace_id, id, no, title) values ('11111111-1111-1111-1111-111111111111', 'TX', 9, 'แอบเขียน');

select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select 'B รับคำเชิญ (อีเมลตัวพิมพ์ต่างกัน): ' || claim_invites();
select 'B เห็นความคิด: ' || count(*) from thoughts;
select 'B role: ' || ws_role('11111111-1111-1111-1111-111111111111');
insert into thoughts (workspace_id, id, no, title) values ('11111111-1111-1111-1111-111111111111', 'TB', 2, 'viewer เขียน');
update thoughts set title = 'viewer แก้' where id = 'T1';
select 'หลัง viewer พยายามแก้ ชื่อยังเป็น: ' || title from thoughts where id = 'T1';
select 'B เห็นคำเชิญ: ' || count(*) from workspace_invites;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select 'C รับคำเชิญ: ' || claim_invites();
insert into thoughts (workspace_id, id, no, title, layer_id) values ('11111111-1111-1111-1111-111111111111', 'TC', 3, 'editor เพิ่ม', 'L1');
update thoughts set title = 'editor แก้' where id = 'T1';
select 'C editor แก้ได้: ' || title from thoughts where id = 'T1';
update workspace_members set role = 'owner' where user_id = auth.uid();
select 'C ยังเป็น: ' || ws_role('11111111-1111-1111-1111-111111111111');
delete from workspaces;
select 'C ลบพื้นที่ไม่ได้ เหลือ: ' || count(*) from workspaces;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
delete from workspace_members where role = 'owner';
select 'A ลบตัวเองจากเจ้าของไม่ได้ เจ้าของเหลือ: ' || count(*) from workspace_members where role = 'owner';
update workspace_members set role = 'editor' where user_id = '00000000-0000-0000-0000-00000000000b';
select 'A เลื่อน B เป็น: ' || role from workspace_members where user_id = '00000000-0000-0000-0000-00000000000b';
select 'ความคิดทั้งหมด (ควร 2): ' || count(*) from thoughts;
