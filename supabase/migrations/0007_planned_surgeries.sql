-- Planned surgeries: patients waiting for an elective procedure, booked onto
-- a surgery day (date + hospital), then admitted to the Ward when operated.
-- Adds one new table only; no existing table or row is changed. Idempotent,
-- so it is safe to run more than once.

create table if not exists planned_surgeries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  patient_name text not null,
  patient_age int,
  patient_phone text,
  patient_ref text,
  diagnosis text,
  procedure text,
  facility text,
  cost numeric,                          -- package amount quoted to the patient
  workup_done text[],                    -- pre-op workup items already done
  status text not null default 'waiting', -- waiting | booked | done | cancelled
  surgery_date date,
  next_call_date date,                   -- next follow-up call
  notes text,
  case_id uuid,                          -- Ward case created when admitted
  updated_at timestamptz default now(),
  created_at timestamptz default now()
);

alter table planned_surgeries enable row level security;

drop policy if exists "planned_surgeries_owner" on planned_surgeries;
create policy "planned_surgeries_owner" on planned_surgeries for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
