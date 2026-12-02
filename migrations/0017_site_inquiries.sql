-- Requests sent from the public website: "Try a class" and "Rent the studio".
-- Anyone can send one; only the owner and admins can read them (Desk).
create table if not exists site_inquiries (
  id serial primary key,
  kind text not null check (kind in ('trial', 'rental')),
  name text not null,
  email text not null,
  phone text not null default '',
  organization text not null default '',
  activity text not null default '',
  ages text not null default '',
  preferred_times text not null default '',
  group_size text not null default '',
  start_when text not null default '',
  insured text not null default '',
  message text not null default '',
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists site_inquiries_open_idx on site_inquiries (resolved, created_at desc);
