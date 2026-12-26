-- หลังบ้านหุ่นยนต์ ทุกอย่างอยู่ใน schema "robot" ซึ่งไม่เปิดผ่าน API ของ Supabase
-- เข้าถึงได้เฉพาะ Edge Function "robot" ผ่าน role robot_app ที่เห็นแค่ schema นี้
create schema robot;
revoke all on schema robot from public;

create table robot.settings (
  id int primary key default 1 check (id = 1),
  name text not null default 'เลเซอร์อาย',
  persona text not null default '',
  model text not null default 'claude-opus-5-6',
  web_search boolean not null default true,
  daily_limit int not null default 300,
  rev timestamptz not null default now()
);
insert into robot.settings default values;

create table robot.docs (
  id bigint generated always as identity primary key,
  title text not null,
  kind text not null,
  enabled boolean not null default true,
  ready boolean not null default false,
  created_at timestamptz not null default now()
);
create table robot.chunks (
  id bigint generated always as identity primary key,
  doc_id bigint not null references robot.docs on delete cascade,
  page int not null,
  body text not null,
  tokens text[] not null
);
create index on robot.chunks (doc_id);
create index on robot.chunks using gin (tokens);

create table robot.links (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('api', 'mcp')),
  tool text not null unique check (tool ~ '^[a-z][a-z0-9_]{1,39}$'),
  title text not null,
  description text not null,
  mode text not null default 'test' check (mode in ('off', 'test', 'live')),
  place text not null default 'cloud' check (place in ('cloud', 'device')),
  confirm boolean not null default false,
  method text not null default 'POST' check (method in ('GET', 'POST', 'PUT', 'PATCH', 'DELETE')),
  url text not null default '',
  params jsonb not null default '[]',
  body text not null default '',
  auth_header text not null default 'Authorization',
  secret text not null default '',
  created_at timestamptz not null default now()
);

create table robot.devices (
  id bigint generated always as identity primary key,
  name text not null,
  pair_hash text,
  pair_expires timestamptz,
  token_hash text unique,
  last_seen timestamptz,
  created_at timestamptz not null default now()
);

create table robot.chats (
  id uuid primary key default gen_random_uuid(),
  owner text not null,
  rev timestamptz not null,
  -- เก็บเป็น text เพราะ jsonb สลับลำดับ key ซึ่งทำให้ประวัติที่ส่งกลับให้ Claude ไม่ตรงของเดิม
  request text not null,
  messages text not null default '[]',
  state text not null default '{}',
  updated_at timestamptz not null default now()
);
create table robot.logs (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  owner text not null,
  kind text not null check (kind in ('say', 'link')),
  input text not null,
  output text not null,
  ok boolean not null default true,
  info jsonb not null default '{}'
);
create index on robot.logs (at);
create table robot.attempts (at timestamptz not null default now(), ip text not null);

-- ค้นด้วยชิ้นตัวอักษร 3 ตัว เพราะภาษาไทยไม่เว้นวรรค คำที่พบน้อยมีน้ำหนักมาก
create function robot.search(q text[], k int, skip bigint[] default '{}')
returns table (id bigint, title text, page int, body text, score float8)
language sql stable set search_path = '' as $$
  with n as (
    select count(*)::float8 as n from robot.chunks c join robot.docs d on d.id = c.doc_id where d.enabled and d.ready
  ), hit as (
    select c.id, t.tok from (select distinct unnest(q) as tok) t
    join robot.chunks c on c.tokens operator(pg_catalog.@>) array[t.tok]
    join robot.docs d on d.id = c.doc_id where d.enabled and d.ready
  ), w as (select tok, ln(1 + n.n / count(*)) as w from hit, n group by tok, n.n),
  s as (select hit.id, sum(w.w) as score from hit join w using (tok) group by hit.id),
  best as (select s.id, s.score from s where not (s.id = any(skip)) order by s.score desc, s.id limit k)
  select c.id, d.title, c.page, c.body, best.score / nullif(ln(1 + n.n) * cardinality(q), 0)
  from best join robot.chunks c on c.id = best.id join robot.docs d on d.id = c.doc_id, n
  order by best.score desc, c.id
$$;

do $$ begin
  if not exists (select from pg_roles where rolname = 'robot_app') then create role robot_app nologin; end if;
end $$;
grant robot_app to postgres;
grant usage on schema robot to robot_app;
grant select, insert, update, delete on all tables in schema robot to robot_app;
revoke all on function robot.search from public;
grant execute on function robot.search to robot_app;
do $$ declare t record; begin
  for t in select tablename from pg_tables where schemaname = 'robot' loop
    execute format('alter table robot.%I enable row level security', t.tablename);
    execute format('create policy app on robot.%I to robot_app using (true) with check (true)', t.tablename);
  end loop;
end $$;
