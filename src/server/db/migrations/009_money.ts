export default `
-- XP is money. Every change is one row, a balance is the sum of a user's rows, and the unique
-- constraint means the same earning can never be credited twice.
create table if not exists xp_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id),
  amount integer not null check (amount <> 0),
  reason text not null,
  reference_id text not null,
  note text,
  created_at timestamptz not null default now(),
  constraint xp_ledger_once unique (user_id, reason, reference_id)
);
create index if not exists xp_ledger_user_idx on xp_ledger (user_id, created_at desc);

-- One sitting of a chapter mock exam. The paper (with the answers) never leaves the server until
-- the attempt has been submitted. user_id is null for signed-out practice, which earns nothing.
create table if not exists mock_exam_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) on delete cascade,
  course_id text not null,
  chapter_id text not null,
  paper jsonb not null,
  answers jsonb not null default '{}'::jsonb,
  started_at timestamptz not null default now(),
  deadline_at timestamptz not null,
  submitted_at timestamptz,
  score integer,
  passed boolean,
  xp_awarded integer,
  xp_reason text
);
create index if not exists mock_exam_attempts_user_idx
  on mock_exam_attempts (user_id, course_id, chapter_id, started_at desc);

-- Reading time counted from the server's clock.
create table if not exists reading_state (
  user_id uuid primary key references users(id) on delete cascade,
  last_beat_at timestamptz not null
);
create table if not exists reading_days (
  user_id uuid not null references users(id) on delete cascade,
  day date not null,
  seconds integer not null default 0,
  primary key (user_id, day)
);

create sequence if not exists withdrawal_no start 1001;
create table if not exists withdrawals (
  id text primary key default ('WD-' || nextval('withdrawal_no')),
  user_id uuid not null references users(id),
  method text not null check (method in ('bank', 'usdt')),
  bank_id text,
  bank_name text,
  account_number text,
  account_name text,
  binance_uid text,
  amount_etb integer not null check (amount_etb > 0),
  amount_usdt numeric(12, 2),
  xp_deducted integer not null check (xp_deducted > 0),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'paid', 'rejected')),
  admin_note text,
  transaction_reference text,
  idempotency_key text not null,
  requested_at timestamptz not null default now(),
  approved_at timestamptz,
  paid_at timestamptz,
  rejected_at timestamptz,
  processed_by uuid references users(id) on delete set null,
  constraint withdrawals_once unique (user_id, idempotency_key)
);
create index if not exists withdrawals_user_idx on withdrawals (user_id, requested_at desc);
create index if not exists withdrawals_status_idx on withdrawals (status, requested_at desc);

alter table users add column if not exists referral_code text;
create unique index if not exists users_referral_code_uq
  on users (referral_code) where referral_code is not null;
create table if not exists referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_id uuid not null references users(id),
  referred_id uuid not null references users(id),
  counted boolean not null default true,
  xp integer not null default 0,
  reason text,
  created_at timestamptz not null default now(),
  constraint referrals_once unique (referred_id)
);
create index if not exists referrals_referrer_idx on referrals (referrer_id, created_at desc);
`;
