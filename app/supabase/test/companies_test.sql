\set QUIET 1
create or replace function pg_temp.as_user(u text) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', u, false); end $$;
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into workspaces (id, name) values ('22222222-2222-2222-2222-222222222222', 'INFINI');
insert into companies (workspace_id, id, name, color) values ('22222222-2222-2222-2222-222222222222', 'C1', 'CON INFINI', '#C9B994');
insert into groups (workspace_id, id, name, company_id, hatch, x, y, w, h) values ('22222222-2222-2222-2222-222222222222', 'G1', 'Procurement', 'C1', 'dots', 4, 4, 28, 40);
select 'เจ้าของเห็นบริษัท: ' || count(*) from companies;
select 'อาคารสังกัด: ' || company_id from groups;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
select 'คนนอกเห็นบริษัท: ' || count(*) from companies;
insert into companies (workspace_id, id, name, color) values ('22222222-2222-2222-2222-222222222222', 'CX', 'แอบเพิ่ม', '#000');
