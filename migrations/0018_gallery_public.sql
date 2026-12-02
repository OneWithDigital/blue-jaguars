-- Photos the owner or an admin picks for the public website. Empty means the
-- photo stays inside the team room (the default for every photo).
alter table gallery_items add column if not exists public_section text not null default '';
alter table gallery_items drop constraint if exists gallery_items_public_section_check;
alter table gallery_items add constraint gallery_items_public_section_check
  check (public_section in ('', 'training', 'competition', 'medals'));
alter table gallery_items add column if not exists public_order integer not null default 0;
create index if not exists gallery_items_public_idx on gallery_items (public_section) where public_section <> '';
