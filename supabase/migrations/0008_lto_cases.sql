-- LTO register: laparoscopic tubal ligation cases logged toward empanelment
-- (60 done independently, logbook submitted to the DSO).
-- Adds one new table only; no existing table or row is changed. Idempotent,
-- so it is safe to run more than once.

create table if not exists lto_cases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  case_date date not null,
  patient_name text not null,
  patient_age int,
  parity text,                           -- as written, e.g. P2L2
  living_children int,
  facility text,                         -- hospital or camp
  ip_number text,
  method text,                           -- ring | clip
  anaesthesia text,
  complication text,
  follow_up text,
  independent boolean not null default true, -- only these count toward 60
  notes text,
  updated_at timestamptz default now(),
  created_at timestamptz default now()
);

alter table lto_cases enable row level security;

drop policy if exists "lto_cases_owner" on lto_cases;
create policy "lto_cases_owner" on lto_cases for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
