-- MyRota's normalized live tables plus a row-for-row archive of the four
-- Google Sheet tabs the app reads. Import and verify before switching reads.

create table if not exists public.team_members (
  id integer primary key check (id between 1 and 999),
  name text not null check (char_length(name) between 1 and 80),
  team text not null check (team in ('Support', 'Development'))
);

create table if not exists public.rota_assignments (
  work_date date not null,
  employee_id integer not null check (employee_id between 1 and 999),
  shift_code text not null check (shift_code in ('A', 'B', 'C', 'PL', 'RH', 'CH', 'HD', 'WS', 'W')),
  member_name text,
  team text check (team is null or team in ('Support', 'Development')),
  primary key (work_date, employee_id)
);

create index if not exists rota_assignments_employee_date_idx
  on public.rota_assignments (employee_id, work_date);

create table if not exists public.screen_share_assignments (
  work_date date primary key,
  presenter text not null check (char_length(presenter) between 1 and 80)
);

create table if not exists public.rota_settings (
  id smallint primary key default 1 check (id = 1),
  team_initialized boolean not null default false,
  next_employee_id integer not null default 22 check (next_employee_id between 22 and 1000)
);

create table if not exists public.sheet_source_rows (
  sheet_name text not null check (sheet_name in ('MyRota Data', 'MyRota Team', 'MyRota Team_DEVELOPMENT', 'MyRota ScreenShare')),
  row_number integer not null check (row_number > 0),
  cells jsonb not null check (jsonb_typeof(cells) = 'array'),
  primary key (sheet_name, row_number)
);

alter table public.team_members enable row level security;
alter table public.rota_assignments enable row level security;
alter table public.screen_share_assignments enable row level security;
alter table public.rota_settings enable row level security;
alter table public.sheet_source_rows enable row level security;

revoke all on public.team_members from anon, authenticated;
revoke all on public.rota_assignments from anon, authenticated;
revoke all on public.screen_share_assignments from anon, authenticated;
revoke all on public.rota_settings from anon, authenticated;
revoke all on public.sheet_source_rows from anon, authenticated;

grant all on public.team_members to service_role;
grant all on public.rota_assignments to service_role;
grant all on public.screen_share_assignments to service_role;
grant all on public.rota_settings to service_role;
grant all on public.sheet_source_rows to service_role;
