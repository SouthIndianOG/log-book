-- Facility, comorbidities, obstetric index, case fees, and the hospital
-- payment tracker. Idempotent: every column uses "if not exists", so it is
-- safe to run even if some columns were already added by hand in the dashboard.

-- ---------------------------------------------------------------------------
-- New columns on cases
-- ---------------------------------------------------------------------------
alter table cases add column if not exists facility text;
alter table cases add column if not exists comorbidities text[];
alter table cases add column if not exists oi_gravida int;
alter table cases add column if not exists oi_parity int;
alter table cases add column if not exists oi_living int;
alter table cases add column if not exists oi_prev_delivery text; -- none | prev_vd | prev_cs
alter table cases add column if not exists oi_ga text;
alter table cases add column if not exists fee numeric;
alter table cases add column if not exists fee_status text;       -- unpaid | paid
alter table cases add column if not exists fee_paid_date date;

-- ---------------------------------------------------------------------------
-- New column on opd_entries
-- ---------------------------------------------------------------------------
alter table opd_entries add column if not exists facility text;

-- ---------------------------------------------------------------------------
-- Columns the app already syncs but 0001_init.sql never created
-- ---------------------------------------------------------------------------
alter table cases add column if not exists patient_age int;
alter table cases add column if not exists role text not null default 'performed';
alter table cases add column if not exists discharge_condition text;
alter table cases add column if not exists discharge_followup_date date;
alter table cases add column if not exists hpe_status text default 'none';
alter table cases add column if not exists hpe_notes text;

alter table case_entries add column if not exists temp_c numeric;
alter table case_entries add column if not exists bp_sys int;
alter table case_entries add column if not exists bp_dia int;
alter table case_entries add column if not exists hr int;
alter table case_entries add column if not exists spo2 int;
alter table case_entries add column if not exists pain_nrs int;
alter table case_entries add column if not exists diet text;
alter table case_entries add column if not exists ambulation text;
alter table case_entries add column if not exists catheter text;
alter table case_entries add column if not exists drain_status text;
alter table case_entries add column if not exists drain_ml numeric;
alter table case_entries add column if not exists drain_colour text;
alter table case_entries add column if not exists iv_status text;
alter table case_entries add column if not exists flatus_passed boolean;
alter table case_entries add column if not exists bowel_opened boolean;

alter table opd_entries add column if not exists patient_age int;
alter table opd_entries add column if not exists usg_scan_type text;
alter table opd_entries add column if not exists usg_efw numeric;
alter table opd_entries add column if not exists usg_afi numeric;
alter table opd_entries add column if not exists mtp_indication text;
alter table opd_entries add column if not exists contraception_action text;
alter table opd_entries add column if not exists contraception_due_date date;
alter table opd_entries add column if not exists gdm_management text;
alter table opd_entries add column if not exists ectopic_mgmt_type text;
alter table opd_entries add column if not exists ectopic_hcg_value numeric;
alter table opd_entries add column if not exists ectopic_day_num int;
alter table opd_entries add column if not exists ectopic_mass_size text;
alter table opd_entries add column if not exists ectopic_symptoms text;
alter table opd_entries add column if not exists ectopic_next_hcg_date date;
alter table opd_entries add column if not exists hpe_status text default 'none';
alter table opd_entries add column if not exists hpe_notes text;

-- ---------------------------------------------------------------------------
-- hospital_visits: OPD visits at a hospital, tracked for payment reconciliation
-- ---------------------------------------------------------------------------
create table if not exists hospital_visits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  hospital text not null,
  visit_date date not null,
  patient_name text not null,
  patient_ref text,
  service text,
  amount numeric not null default 0,
  payment_status text not null default 'unpaid', -- unpaid | paid
  paid_date date,
  notes text,
  updated_at timestamptz default now(),
  created_at timestamptz default now()
);

alter table hospital_visits enable row level security;

drop policy if exists "hospital_visits_owner" on hospital_visits;
create policy "hospital_visits_owner" on hospital_visits for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
