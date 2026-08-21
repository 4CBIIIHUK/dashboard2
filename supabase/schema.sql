create extension if not exists pgcrypto;

create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  color text not null,
  is_owner boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.channels (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.week_plan (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid references public.channels(id) on delete cascade,
  day_of_week integer not null check (day_of_week between 0 and 6),
  member_id uuid references public.members(id) on delete cascade,
  quantity integer not null default 1 check (quantity between 1 and 10),
  video_type text not null default 'vertical',
  status text not null default 'voiceover' check (status in ('voiceover', 'waiting', 'done')),
  week_start date not null,
  created_at timestamptz not null default now()
);

create table if not exists public.views (
  id uuid primary key default gen_random_uuid(),
  member_id uuid references public.members(id) on delete cascade,
  views_count integer not null default 0 check (views_count >= 0),
  week_start date not null,
  created_at timestamptz not null default now()
);

create table if not exists public.videos (
  id uuid primary key default gen_random_uuid(),
  url text not null,
  title text not null default '',
  channel_name text not null default '',
  thumbnail_url text,
  duration text,
  member_id uuid references public.members(id) on delete set null,
  views_count integer not null default 0 check (views_count >= 0),
  week_start date not null,
  created_at timestamptz not null default now()
);

create table if not exists public.settings (
  id uuid primary key default gen_random_uuid(),
  cpm numeric(10, 2) not null default 0.04,
  rpm numeric(10, 2) not null default 4.50,
  usd_rate numeric(10, 2) not null default 84.00,
  executor_share numeric(10, 2) not null default 20.00,
  updated_at timestamptz not null default now()
);

drop index if exists week_plan_assignment_key;
create index if not exists week_plan_day_member_idx
  on public.week_plan (channel_id, day_of_week, member_id, week_start);

create unique index if not exists views_member_week_key
  on public.views (member_id, week_start);

create index if not exists videos_week_key
  on public.videos (week_start);

-- Миграция старых статусов ('planned') на новую систему стадий.
do $$
begin
  update public.week_plan
  set status = 'voiceover'
  where status is null or status not in ('voiceover', 'waiting', 'done');

  alter table public.week_plan alter column status set default 'voiceover';

  if not exists (
    select 1 from pg_constraint where conname = 'week_plan_status_check'
  ) then
    alter table public.week_plan
      add constraint week_plan_status_check
      check (status in ('voiceover', 'waiting', 'done'));
  end if;
end $$;

insert into public.members (name, color, is_owner)
select 'Иглобрюх', '#8b5cf6', true
where not exists (select 1 from public.members where is_owner = true);

insert into public.channels (name)
select channel_name
from (values ('Канал 1'), ('Канал 2'), ('Канал 3')) as defaults(channel_name)
where not exists (select 1 from public.channels);

insert into public.settings (cpm, rpm, usd_rate, executor_share)
select 0.04, 4.5, 84, 20
where not exists (select 1 from public.settings);

-- Миграция для существующих проектов: новые колонки без потери данных.
alter table public.settings add column if not exists executor_share numeric(10, 2) not null default 20.00;
alter table public.videos add column if not exists channel_name text not null default '';
alter table public.videos add column if not exists thumbnail_url text;
alter table public.videos add column if not exists duration text;

update public.settings set cpm = 0.04 where cpm is null;
update public.settings set rpm = 4.5 where rpm is null;
update public.settings set usd_rate = 84 where usd_rate is null;
update public.settings set executor_share = 20 where executor_share is null;

-- Ролики не удаляются вместе с участником.
do $$
begin
  alter table public.videos drop constraint if exists videos_member_id_fkey;
  alter table public.videos
    add constraint videos_member_id_fkey
    foreign key (member_id) references public.members(id) on delete set null;
exception when duplicate_object then null;
end $$;

-- Посев не должен плодить второго владельца / вторую строку settings.
update public.members
set is_owner = false
where is_owner = true
  and id not in (
    select id from public.members
    where is_owner = true
    order by created_at asc, id
    limit 1
  );

delete from public.settings
where id not in (
  select id from public.settings
  order by updated_at asc nulls last, id
  limit 1
);

delete from public.videos v
where exists (
  select 1 from public.videos older
  where older.url = v.url
    and (older.created_at < v.created_at or (older.created_at = v.created_at and older.id < v.id))
);

create unique index if not exists members_one_owner
  on public.members (is_owner)
  where is_owner;

create unique index if not exists settings_singleton
  on public.settings ((true));

create unique index if not exists videos_url_key
  on public.videos (url);

alter table public.members enable row level security;
alter table public.channels enable row level security;
alter table public.week_plan enable row level security;
alter table public.views enable row level security;
alter table public.videos enable row level security;
alter table public.settings enable row level security;

drop policy if exists "weekflow members access" on public.members;
create policy "weekflow members access" on public.members for all using (true) with check (true);
drop policy if exists "weekflow channels access" on public.channels;
create policy "weekflow channels access" on public.channels for all using (true) with check (true);
drop policy if exists "weekflow plan access" on public.week_plan;
create policy "weekflow plan access" on public.week_plan for all using (true) with check (true);
drop policy if exists "weekflow views access" on public.views;
create policy "weekflow views access" on public.views for all using (true) with check (true);
drop policy if exists "weekflow videos access" on public.videos;
create policy "weekflow videos access" on public.videos for all using (true) with check (true);
drop policy if exists "weekflow settings access" on public.settings;
create policy "weekflow settings access" on public.settings for all using (true) with check (true);

do $$
declare
  table_name text;
begin
  foreach table_name in array array['members', 'channels', 'week_plan', 'views', 'videos', 'settings']
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', table_name);
    exception when duplicate_object then
      null;
    end;
  end loop;
end $$;
