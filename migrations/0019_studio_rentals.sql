-- Studio rentals: the people and groups who rent the dojo, their weekly time
-- slots, and what they paid each month. Owner and admins only (Studio section).

create table if not exists studio_renters (
  id serial primary key,
  name text not null,
  contact_name text not null default '',
  email text not null default '',
  phone text not null default '',
  activity text not null default '',
  group_size text not null default '',
  status text not null default 'inquiry' check (status in ('inquiry', 'talking', 'active', 'ended')),
  hourly_rate_cents integer not null default 0 check (hourly_rate_cents >= 0),
  insurance_on_file boolean not null default false,
  insurance_expires date,
  agreement_signed boolean not null default false,
  notes text not null default '',
  inquiry_id integer references site_inquiries(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists studio_slots (
  id serial primary key,
  renter_id integer not null references studio_renters(id) on delete cascade,
  weekday integer not null check (weekday between 0 and 6),
  start_time text not null,
  end_time text not null,
  starts_on date not null default current_date,
  ends_on date,
  notes text not null default '',
  created_at timestamptz not null default now(),
  check (end_time > start_time)
);

create index if not exists studio_slots_renter_idx on studio_slots (renter_id);

create table if not exists studio_payments (
  id serial primary key,
  renter_id integer not null references studio_renters(id) on delete cascade,
  month date not null,
  hours numeric(6, 2) not null default 0,
  amount_cents integer not null default 0 check (amount_cents >= 0),
  paid boolean not null default false,
  paid_on date,
  note text not null default '',
  unique (renter_id, month)
);
