-- Referral archive, and the amount actually paid alongside the agreed fee.
-- Adds nullable columns only; no existing row is changed. Idempotent ("if not
-- exists" everywhere), so it is safe to run more than once.

-- Closed referrals moved out of the Referred list (null = not archived)
alter table cases add column if not exists referral_archived_date date;

-- Amount actually received when it differs from the agreed fee, e.g. after a
-- discount. Null = paid in full, so existing paid rows keep counting their
-- full fee as income.
alter table cases add column if not exists fee_paid_amount numeric;
alter table opd_entries add column if not exists fee_paid_amount numeric;
alter table hospital_visits add column if not exists paid_amount numeric;
