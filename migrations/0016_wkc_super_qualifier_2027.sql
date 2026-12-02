-- WKC Super Qualifier, February 13, 2027 (Monroe, MI).
-- Safe to run more than once: the row is added only if an event with the
-- same name and date is not already on the calendar. Instructors can edit or
-- remove it from Events like any other event.

insert into tournaments (name, event_date, rating, presenter, venue, info_url, notes, is_sample)
select 'WKC Super Qualifier', '2027-02-13', '', 'WKC Team USA',
       'Monroe High School, 901 Herr Rd., Monroe, MI 48161',
       'https://wkcamerica.com',
       'Top 8 places move on to Nationals. Registration 7:30 AM; 13 and under start 9:00 AM; 14 and up start 11:30 AM. Entry $80 first division, $10 each additional division; spectators $10. No preregistration, cash only. Rules and divisions: wkcamerica.com',
       false
where not exists (
  select 1 from tournaments where name = 'WKC Super Qualifier' and event_date = '2027-02-13'
);
