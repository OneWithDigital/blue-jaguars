-- Families can tell us they paid dues ("I've paid" in the monthly reminder).
-- Who reported it and when, so the owner can check it against Bluevine.
alter table dues add column if not exists reported_by_name text not null default '';
alter table dues add column if not exists reported_at timestamptz;
