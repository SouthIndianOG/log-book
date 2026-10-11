-- Follow-ups: LSCS urgency + family planning, referral to a higher centre,
-- and fees on OPD log entries. Idempotent ("if not exists" everywhere), so it
-- is safe to run more than once.

-- Surgery details kept apart from the procedure name
alter table cases add column if not exists urgency text;          -- emergency | elective
alter table cases add column if not exists family_planning text;  -- none | ppiucd | sterilisation | other

-- Referral to a higher centre (cases.status also takes the value 'referred')
alter table cases add column if not exists referred_date date;
alter table cases add column if not exists referred_to text;
alter table cases add column if not exists referral_reason text;
alter table cases add column if not exists referral_outcome text;  -- delivered | surgery_done | recovered_discharged | died | lost_to_follow_up | still_admitted
alter table cases add column if not exists referral_outcome_date date;
alter table cases add column if not exists referral_outcome_notes text;

-- Fee billed on an OPD log entry (same shape as the fee on cases)
alter table opd_entries add column if not exists fee numeric;
alter table opd_entries add column if not exists fee_status text;  -- unpaid | paid
alter table opd_entries add column if not exists fee_paid_date date;
