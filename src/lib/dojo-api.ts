import { createServerFn } from "@tanstack/react-start";
import { getSql } from "@/lib/db";
import { authMiddleware } from "@/lib/auth/middleware";
import { pointsFor, DISCIPLINES, parseEvents } from "@/lib/dojo";

type Role = "member" | "instructor" | "owner";

export type Settings = {
  name: string;
  city: string;
  motto: string;
  about: string;
  member_code: string;
  instructor_code: string;
  wifi_name: string;
  wifi_password: string;
  dues_url: string;
};

export type ClassSession = {
  id: number;
  weekday: number;
  start_time: string;
  end_time: string;
  title: string;
  room: string;
  instructor: string;
  ages: string;
  focus: string;
  is_sample: boolean;
  one_off_date: string | null;
  starts_on: string | null;
  ends_on: string | null;
};

export type ClassSkipRow = { class_id: number; day: string };

export type Tournament = {
  id: number;
  name: string;
  event_date: string;
  rating: string;
  presenter: string;
  venue: string;
  info_url: string;
  notes: string;
  is_sample: boolean;
};

export type CleaningWeek = {
  id: number;
  week_start: string;
  family_name: string;
  tasks: string;
  done: boolean;
  is_sample: boolean;
};

export type Instructor = {
  id: number;
  name: string;
  rank: string;
  role: string;
  bio: string;
  email: string;
  phone: string;
  is_sample: boolean;
};

export type Student = {
  id: number;
  student_name: string;
  belt: string;
  age: number | null;
  gender: string;
  skill: string;
  style: string;
  events: string;
  weight_class: string;
  parent_name: string;
  parent_email: string;
  parent_phone: string;
  parent2_name: string;
  parent2_email: string;
  parent2_phone: string;
  notes: string;
  has_key: boolean;
  is_sample: boolean;
  weapon: string;
  wins: number;
  losses: number;
  other_gold: number;
  other_silver: number;
  other_bronze: number;
  photo_version: number;
};

export type FeedbackRow = {
  id: number;
  author_name: string;
  author_email: string;
  kind: "idea" | "problem" | "other";
  page: string;
  message: string;
  resolved: boolean;
  created_at: string;
};

export type Vendor = {
  id: number;
  name: string;
  url: string;
  blurb: string;
  category: string;
};

export type MskcResult = {
  id: number;
  student_name: string;
  division: string;
  discipline: string;
  event_name: string;
  event_date: string;
  rating: string;
  place: number;
  points: number;
  is_sample: boolean;
};

export type AttendanceMark = {
  student_id: number;
  day: string;
  going: boolean;
};

export type UsualMark = {
  student_id: number;
  weekday: number;
  going: boolean;
};

export type DueMark = {
  student_id: number;
  month: string;
  paid: boolean;
  /** Parent who tapped "I've paid", empty when an admin marked it. */
  reported_by_name: string;
  reported_at: string;
};

/** The signed-in parent's dues for one month (their own athletes only). */
export type MyDues = {
  month: string;
  dues_url: string;
  athletes: Array<{ id: number; name: string; paid: boolean }>;
};

export type BoardPost = {
  id: number;
  user_id: string;
  author_name: string;
  body: string;
  created_at: string;
};

export type AccessMember = {
  user_id: string;
  role: Role;
  name: string;
  email: string;
  joined_at: string;
};

export type PortalData = {
  role: Role;
  settings: Settings;
  classes: ClassSession[];
  skips: ClassSkipRow[];
  tournaments: Tournament[];
  cleaning: CleaningWeek[];
  instructors: Instructor[];
  students: Student[];
  vendors: Vendor[];
  results: MskcResult[];
  attendance: AttendanceMark[];
  usual: UsualMark[];
  viewer_email: string;
  dues: DueMark[];
  posts: BoardPost[];
  access: AccessMember[];
  hasSample: boolean;
  tour_done: boolean;
  feedback: FeedbackRow[];
};

function asBool(value: unknown): boolean {
  return value === true || value === "t" || value === "true" || value === 1;
}

function asNum(value: unknown): number {
  return typeof value === "number" ? value : Number(value);
}

function text(value: unknown, max: number): string {
  return String(value ?? "").trim().slice(0, max);
}

function required(value: unknown, label: string, max: number): string {
  const next = text(value, max);
  if (!next) throw new Error(`${label} is required`);
  return next;
}

function obj(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== "object") throw new Error("Missing details");
  return input as Record<string, unknown>;
}

function webLinkOrEmpty(value: unknown): string {
  const raw = text(value, 300);
  if (!raw) return "";
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("The event page needs a full web address, including https://");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("The event page must be an http or https link");
  return url.toString();
}

function ratingOrEmpty(value: unknown): string {
  const raw = text(value, 8).toUpperCase();
  if (raw && raw !== "AAA" && raw !== "AA" && raw !== "A") throw new Error("Rating is AAA, AA, or A");
  return raw;
}

function idOf(input: unknown): number {
  const id = asNum(obj(input).id);
  if (!Number.isInteger(id) || id <= 0) throw new Error("Missing id");
  return id;
}

async function roleFor(userId: string): Promise<Role | null> {
  const sql = await getSql();
  await claimOwner(sql, userId);
  const rows = await sql<{ role: string }>`
    select role from dojo_members where user_id = ${userId} limit 1
  `;
  const role = rows[0]?.role;
  if (role === "member" || role === "instructor" || role === "owner") return role;
  return null;
}

async function claimOwner(sql: Awaited<ReturnType<typeof getSql>>, userId: string): Promise<void> {
  const settings = await sql<{ owner_email: string }>`select owner_email from dojo_settings where id = 1`;
  const owner = (settings[0]?.owner_email ?? "").trim().toLowerCase();
  if (!owner) return;
  // Only a provider-verified email (Google) can claim the owner seat. Email and
  // password sign-up does not verify addresses, so anyone could register the
  // owner's email there.
  const users = await sql<{ email: string; verified: boolean }>`
    select email, "emailVerified" as verified from "user" where id = ${userId} limit 1
  `;
  const email = (users[0]?.email ?? "").trim().toLowerCase();
  if (!email || email !== owner || !asBool(users[0]?.verified)) return;
  await sql`
    insert into dojo_members (user_id, role) values (${userId}, 'owner')
    on conflict (user_id) do update set role = 'owner'
  `;
}

async function requireMember(userId: string): Promise<Role> {
  const role = await roleFor(userId);
  if (!role) throw new Error("Join the team first");
  return role;
}

export async function requireStaff(userId: string): Promise<Role> {
  const role = await requireMember(userId);
  if (role !== "instructor" && role !== "owner") throw new Error("Only admins can change this");
  return role;
}

async function requireOwner(userId: string): Promise<void> {
  const role = await requireMember(userId);
  if (role !== "owner") throw new Error("Only the owner can change this");
}

async function userEmail(sql: Awaited<ReturnType<typeof getSql>>, userId: string): Promise<string> {
  const users = await sql<{ email: string }>`select email from "user" where id = ${userId} limit 1`;
  return (users[0]?.email ?? "").trim().toLowerCase();
}

function isParentOf(email: string, row: { parent_email: string; parent2_email: string }): boolean {
  const mine = email.trim().toLowerCase();
  if (!mine) return false;
  return row.parent_email.trim().toLowerCase() === mine || row.parent2_email.trim().toLowerCase() === mine;
}

async function assertCanMark(
  sql: Awaited<ReturnType<typeof getSql>>,
  userId: string,
  role: Role,
  studentId: number,
): Promise<void> {
  if (role === "owner" || role === "instructor") return;
  const email = await userEmail(sql, userId);
  const rows = await sql<{ parent_email: string; parent2_email: string }>`
    select parent_email, parent2_email from students where id = ${studentId}
  `;
  if (!rows[0] || !isParentOf(email, rows[0])) throw new Error("You can only mark your own athletes");
}

export const getMembership = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const role = await roleFor(context.userId);
    if (!role) return { joined: false as const };
    return { joined: true as const, role };
  });

// Wrong team-code attempts per signed-in user, so codes cannot be guessed.
const JOIN_WINDOW_MS = 15 * 60 * 1000;
const JOIN_MAX_MISSES = 5;
const joinMisses = new Map<string, { count: number; since: number }>();

function assertJoinAllowed(userId: string): void {
  const entry = joinMisses.get(userId);
  if (!entry) return;
  if (Date.now() - entry.since > JOIN_WINDOW_MS) {
    joinMisses.delete(userId);
    return;
  }
  if (entry.count >= JOIN_MAX_MISSES) {
    throw new Error("Too many wrong codes. Wait 15 minutes, or ask an instructor for the code.");
  }
}

function recordJoinMiss(userId: string): void {
  const now = Date.now();
  const entry = joinMisses.get(userId);
  if (!entry || now - entry.since > JOIN_WINDOW_MS) joinMisses.set(userId, { count: 1, since: now });
  else entry.count += 1;
}

export const joinDojo = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const code = text(obj(input).code, 40);
    if (code.length < 4) throw new Error("Enter the team code");
    return { code };
  })
  .handler(async ({ context, data }) => {
    assertJoinAllowed(context.userId);
    const sql = await getSql();
    const settings = await sql<{ member_code: string; instructor_code: string }>`
      select member_code, instructor_code from dojo_settings where id = 1
    `;
    const row = settings[0];
    if (!row) throw new Error("The dojo is not set up yet");
    const entered = data.code.toUpperCase();
    let role: Role | null = null;
    if (entered === row.instructor_code.trim().toUpperCase()) role = "instructor";
    else if (entered === row.member_code.trim().toUpperCase()) role = "member";
    if (!role) {
      recordJoinMiss(context.userId);
      throw new Error("That code does not match");
    }
    joinMisses.delete(context.userId);
    const existing = await roleFor(context.userId);
    if (!existing) {
      await sql`
        insert into dojo_members (user_id, role) values (${context.userId}, ${role})
      `;
    } else if (role === "instructor" && existing === "member") {
      await sql`
        update dojo_members set role = 'instructor' where user_id = ${context.userId}
      `;
    }
    await claimOwner(sql, context.userId);
    const next = (await roleFor(context.userId)) ?? role;
    return { role: next };
  });

export const getPortal = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<PortalData> => {
    const role = await requireMember(context.userId);
    const sql = await getSql();
    const settingsRows = await sql<Settings & { owner_email: string }>`
      select name, city, motto, about, member_code, instructor_code, wifi_name, wifi_password, dues_url
      from dojo_settings where id = 1
    `;
    const settings = settingsRows[0];
    if (!settings) throw new Error("The dojo is not set up yet");
    const classes = await sql<ClassSession>`
      select id, weekday, start_time, end_time, title, room, instructor, ages, focus, is_sample,
             one_off_date::text as one_off_date, starts_on::text as starts_on, ends_on::text as ends_on
      from class_sessions
      where one_off_date is null or one_off_date >= current_date - 7
      order by weekday, start_time, id
    `;
    const skips = await sql<ClassSkipRow>`
      select class_id, day::text as day from class_skips
      where day >= current_date - 7
      order by day, class_id
    `;
    const tournaments = await sql<Tournament>`
      select id, name, event_date::text as event_date, rating, presenter, venue, info_url, notes, is_sample
      from tournaments
      order by event_date, id
    `;
    const cleaning = await sql<CleaningWeek>`
      select id, week_start::text as week_start, family_name, tasks, done, is_sample
      from cleaning_weeks
      order by week_start, id
    `;
    const instructors = await sql<Instructor>`
      select id, name, rank, role, bio, email, phone, is_sample
      from instructors
      order by id
    `;
    const students = await sql<Student>`
      select id, student_name, belt, age, gender, skill, style, events, weight_class,
             parent_name, parent_email, parent_phone, parent2_name, parent2_email, parent2_phone,
             notes, has_key, is_sample,
             weapon, wins, losses, other_gold, other_silver, other_bronze, photo_version
      from students
      order by student_name, id
    `;
    const vendors = await sql<Vendor>`
      select id, name, url, blurb, category from vendors order by category, name, id
    `;
    const results = await sql<MskcResult>`
      select id, student_name, division, discipline, event_name, event_date::text as event_date,
             rating, place, points, is_sample
      from mskc_results
      order by event_date desc, id desc
    `;
    const staff = role === "instructor" || role === "owner";
    const access = staff
      ? await sql<AccessMember>`
          select m.user_id, m.role, u.name, u.email, m.joined_at::text as joined_at
          from dojo_members m
          join "user" u on u.id = m.user_id
          order by m.joined_at
        `
      : [];
    const attendance = await sql<AttendanceMark>`
      select student_id, day::text as day, going
      from attendance
      -- Cover the whole week on screen (Sunday start) plus timezone slack.
      where day >= current_date - 8 and day < current_date + 14
      order by day, student_id
    `;
    const usual = await sql<UsualMark>`
      select student_id, weekday, going from attendance_usual order by student_id, weekday
    `;
    const viewer_email = await userEmail(sql, context.userId);
    const dues = staff
      ? await sql<DueMark>`
          select student_id, month, paid, reported_by_name, coalesce(reported_at::text, '') as reported_at
          from dues order by month, student_id
        `
      : [];
    const posts = await sql<BoardPost>`
      select id, user_id, author_name, body, created_at::text as created_at
      from (
        select id, user_id, author_name, body, created_at
        from board_posts
        order by created_at desc
        limit 80
      ) recent
      order by created_at asc
    `;
    const tourRows = await sql<{ tour_done: boolean }>`
      select tour_done from dojo_members where user_id = ${context.userId} limit 1
    `;
    const feedback = staff
      ? await sql<FeedbackRow>`
          select id, author_name, author_email, kind, page, message, resolved, created_at::text as created_at
          from site_feedback
          order by resolved asc, created_at desc
          limit 100
        `
      : [];
    const visibleSettings: Settings = {
      ...settings,
      member_code: role === "owner" ? settings.member_code : "",
      instructor_code: role === "owner" ? settings.instructor_code : "",
    };
    const gallerySample = await sql<{ s: boolean }>`
      select exists(select 1 from gallery_items where is_sample = true) as s
    `;
    const hasSample =
      classes.some((row) => asBool(row.is_sample)) ||
      instructors.some((row) => asBool(row.is_sample)) ||
      students.some((row) => asBool(row.is_sample)) ||
      cleaning.some((row) => asBool(row.is_sample)) ||
      results.some((row) => asBool(row.is_sample)) ||
      asBool(gallerySample[0]?.s);
    return {
      role,
      settings: visibleSettings,
      classes: classes.map((row) => ({
        ...row,
        id: asNum(row.id),
        weekday: asNum(row.weekday),
        is_sample: asBool(row.is_sample),
        one_off_date: row.one_off_date || null,
        starts_on: row.starts_on || null,
        ends_on: row.ends_on || null,
      })),
      skips: skips.map((row) => ({ class_id: asNum(row.class_id), day: row.day })),
      tournaments: tournaments.map((row) => ({ ...row, id: asNum(row.id), is_sample: asBool(row.is_sample) })),
      cleaning: cleaning.map((row) => ({ ...row, id: asNum(row.id), done: asBool(row.done), is_sample: asBool(row.is_sample) })),
      instructors: instructors.map((row) => ({ ...row, id: asNum(row.id), is_sample: asBool(row.is_sample) })),
      students: students.map((row) => ({
        ...row,
        id: asNum(row.id),
        age: row.age == null ? null : asNum(row.age),
        has_key: staff ? asBool(row.has_key) : false,
        is_sample: asBool(row.is_sample),
        wins: asNum(row.wins),
        losses: asNum(row.losses),
        other_gold: asNum(row.other_gold),
        other_silver: asNum(row.other_silver),
        other_bronze: asNum(row.other_bronze),
        photo_version: asNum(row.photo_version),
      })),
      vendors: vendors.map((row) => ({ ...row, id: asNum(row.id) })),
      results: results.map((row) => ({
        ...row,
        id: asNum(row.id),
        place: asNum(row.place),
        points: asNum(row.points),
        is_sample: asBool(row.is_sample),
      })),
      access: access.map((row) => ({
        ...row,
        role: row.role === "owner" || row.role === "instructor" ? row.role : "member",
      })),
      attendance: attendance.map((row) => ({ ...row, student_id: asNum(row.student_id), going: asBool(row.going) })),
      usual: usual.map((row) => ({ ...row, student_id: asNum(row.student_id), weekday: asNum(row.weekday), going: asBool(row.going) })),
      viewer_email,
      dues: dues.map((row) => ({ ...row, student_id: asNum(row.student_id), paid: asBool(row.paid) })),
      posts: posts.map((row) => ({ ...row, id: asNum(row.id) })),
      hasSample,
      tour_done: asBool(tourRows[0]?.tour_done),
      feedback: feedback.map((row) => ({
        ...row,
        id: asNum(row.id),
        kind: row.kind === "problem" || row.kind === "other" ? row.kind : "idea",
        resolved: asBool(row.resolved),
      })),
    };
  });

export const updateSettings = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = obj(input);
    const member_code = required(raw.member_code, "Parent code", 40).toUpperCase();
    const instructor_code = required(raw.instructor_code, "Instructor code", 40).toUpperCase();
    if (member_code === instructor_code) throw new Error("The two codes need to be different");
    for (const [label, code] of [
      ["Parent code", member_code],
      ["Admin code", instructor_code],
    ] as const) {
      if (code.length < 8) throw new Error(`${label} needs at least 8 characters so it can't be guessed`);
      if (!/^[A-Z0-9-]+$/.test(code)) throw new Error(`${label} can use letters, numbers, and dashes only`);
    }
    return {
      name: required(raw.name, "Team name", 80),
      city: required(raw.city, "City", 80),
      motto: required(raw.motto, "Motto", 120),
      about: required(raw.about, "About", 600),
      member_code,
      instructor_code,
    };
  })
  .handler(async ({ context, data }) => {
    await requireOwner(context.userId);
    const sql = await getSql();
    await sql`
      update dojo_settings set
        name = ${data.name},
        city = ${data.city},
        motto = ${data.motto},
        about = ${data.about},
        member_code = ${data.member_code},
        instructor_code = ${data.instructor_code}
      where id = 1
    `;
    return { ok: true };
  });

function dateOrNull(value: unknown, label: string): string | null {
  const raw = text(value, 10);
  if (!raw) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) throw new Error(`${label} needs a real date`);
  return raw;
}

function weekdayOfISO(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export const upsertClass = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = obj(input);
    const id = raw.id == null || raw.id === "" ? null : asNum(raw.id);
    const one_off_date = dateOrNull(raw.one_off_date, "The class date");
    let weekday = asNum(raw.weekday);
    if (one_off_date) weekday = weekdayOfISO(one_off_date);
    if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) throw new Error("Pick a day");
    const starts_on = one_off_date ? null : dateOrNull(raw.starts_on, "Starts");
    const ends_on = one_off_date ? null : dateOrNull(raw.ends_on, "Ends");
    if (starts_on && ends_on && ends_on < starts_on) throw new Error("Ends needs to be after Starts");
    const start_time = required(raw.start_time, "Start", 8);
    const end_time = required(raw.end_time, "End", 8);
    if (end_time <= start_time) throw new Error("End needs to be after Start");
    const instructor = text(raw.instructor, 200)
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean)
      .join(", ");
    if (!instructor) throw new Error("Pick at least one instructor");
    return {
      id,
      weekday,
      one_off_date,
      starts_on,
      ends_on,
      start_time,
      end_time,
      title: required(raw.title, "Class name", 80),
      room: text(raw.room, 80) || "Main floor",
      instructor,
      ages: text(raw.ages, 80),
      focus: text(raw.focus, 160),
    };
  })
  .handler(async ({ context, data }) => {
    await requireStaff(context.userId);
    const sql = await getSql();
    if (data.id) {
      await sql`
        update class_sessions set
          weekday = ${data.weekday},
          one_off_date = ${data.one_off_date},
          starts_on = ${data.starts_on},
          ends_on = ${data.ends_on},
          start_time = ${data.start_time},
          end_time = ${data.end_time},
          title = ${data.title},
          room = ${data.room},
          instructor = ${data.instructor},
          ages = ${data.ages},
          focus = ${data.focus},
          is_sample = false
        where id = ${data.id}
      `;
    } else {
      await sql`
        insert into class_sessions
          (weekday, one_off_date, starts_on, ends_on, start_time, end_time, title, room, instructor, ages, focus, is_sample)
        values
          (${data.weekday}, ${data.one_off_date}, ${data.starts_on}, ${data.ends_on}, ${data.start_time}, ${data.end_time},
           ${data.title}, ${data.room}, ${data.instructor}, ${data.ages}, ${data.focus}, false)
      `;
    }
    return { ok: true };
  });

/** Skip (or bring back) one date of a weekly class, e.g. a holiday or tournament day. */
export const setClassSkip = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = obj(input);
    const class_id = asNum(raw.class_id);
    if (!Number.isInteger(class_id) || class_id <= 0) throw new Error("Pick a class");
    const day = dateOrNull(raw.day, "Date");
    if (!day) throw new Error("Pick a date");
    return { class_id, day, skip: raw.skip === true || raw.skip === "true" };
  })
  .handler(async ({ context, data }) => {
    await requireStaff(context.userId);
    const sql = await getSql();
    if (data.skip) {
      await sql`
        insert into class_skips (class_id, day) values (${data.class_id}, ${data.day})
        on conflict (class_id, day) do nothing
      `;
    } else {
      await sql`delete from class_skips where class_id = ${data.class_id} and day = ${data.day}`;
    }
    return { ok: true };
  });

export const deleteClass = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(idOf)
  .handler(async ({ context, data }) => {
    await requireStaff(context.userId);
    const sql = await getSql();
    await sql`delete from class_sessions where id = ${data}`;
    return { ok: true };
  });

export const upsertTournament = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = obj(input);
    const event_date = required(raw.event_date, "Date", 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(event_date)) throw new Error("Use a real date");
    const id = raw.id == null || raw.id === "" ? null : asNum(raw.id);
    return {
      id,
      name: required(raw.name, "Event", 120),
      event_date,
      rating: ratingOrEmpty(raw.rating),
      presenter: text(raw.presenter, 120),
      venue: text(raw.venue, 180),
      info_url: webLinkOrEmpty(raw.info_url),
      notes: text(raw.notes, 400),
    };
  })
  .handler(async ({ context, data }) => {
    await requireStaff(context.userId);
    const sql = await getSql();
    if (data.id) {
      await sql`
        update tournaments set
          name = ${data.name},
          event_date = ${data.event_date},
          rating = ${data.rating},
          presenter = ${data.presenter},
          venue = ${data.venue},
          info_url = ${data.info_url},
          notes = ${data.notes},
          is_sample = false
        where id = ${data.id}
      `;
    } else {
      await sql`
        insert into tournaments (name, event_date, rating, presenter, venue, info_url, notes, is_sample)
        values (${data.name}, ${data.event_date}, ${data.rating}, ${data.presenter}, ${data.venue}, ${data.info_url}, ${data.notes}, false)
      `;
    }
    return { ok: true };
  });

export const deleteTournament = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(idOf)
  .handler(async ({ context, data }) => {
    await requireStaff(context.userId);
    const sql = await getSql();
    await sql`delete from tournaments where id = ${data}`;
    return { ok: true };
  });

export const upsertCleaning = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = obj(input);
    const week_start = required(raw.week_start, "Week", 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(week_start)) throw new Error("Use a real date");
    const id = raw.id == null || raw.id === "" ? null : asNum(raw.id);
    return {
      id,
      week_start,
      family_name: required(raw.family_name, "Family", 80),
      tasks: required(raw.tasks, "Tasks", 300),
    };
  })
  .handler(async ({ context, data }) => {
    await requireStaff(context.userId);
    const sql = await getSql();
    if (data.id) {
      await sql`
        update cleaning_weeks set
          week_start = ${data.week_start},
          family_name = ${data.family_name},
          tasks = ${data.tasks},
          is_sample = false
        where id = ${data.id}
      `;
    } else {
      await sql`
        insert into cleaning_weeks (week_start, family_name, tasks, done, is_sample)
        values (${data.week_start}, ${data.family_name}, ${data.tasks}, false, false)
      `;
    }
    return { ok: true };
  });

export const toggleCleaning = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(idOf)
  .handler(async ({ context, data }) => {
    await requireMember(context.userId);
    const sql = await getSql();
    await sql`update cleaning_weeks set done = not done where id = ${data}`;
    return { ok: true };
  });

export const deleteCleaning = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(idOf)
  .handler(async ({ context, data }) => {
    await requireStaff(context.userId);
    const sql = await getSql();
    await sql`delete from cleaning_weeks where id = ${data}`;
    return { ok: true };
  });

export const upsertInstructor = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = obj(input);
    const id = raw.id == null || raw.id === "" ? null : asNum(raw.id);
    return {
      id,
      name: required(raw.name, "Name", 80),
      rank: required(raw.rank, "Rank", 40),
      role: required(raw.role, "Role", 80),
      bio: text(raw.bio, 500),
      email: text(raw.email, 120),
      phone: text(raw.phone, 40),
    };
  })
  .handler(async ({ context, data }) => {
    await requireStaff(context.userId);
    const sql = await getSql();
    if (data.id) {
      await sql`
        update instructors set
          name = ${data.name}, rank = ${data.rank}, role = ${data.role},
          bio = ${data.bio}, email = ${data.email}, phone = ${data.phone}, is_sample = false
        where id = ${data.id}
      `;
    } else {
      await sql`
        insert into instructors (name, rank, role, bio, email, phone, is_sample)
        values (${data.name}, ${data.rank}, ${data.role}, ${data.bio}, ${data.email}, ${data.phone}, false)
      `;
    }
    return { ok: true };
  });

export const deleteInstructor = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(idOf)
  .handler(async ({ context, data }) => {
    await requireStaff(context.userId);
    const sql = await getSql();
    await sql`delete from instructors where id = ${data}`;
    return { ok: true };
  });

function emailOrEmpty(value: unknown, label: string): string {
  const raw = text(value, 120).toLowerCase();
  if (!raw) return "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw)) throw new Error(`${label} does not look like an email address`);
  return raw;
}

function disciplineOf(value: unknown): string {
  const raw = required(value, "Discipline", 30);
  const clean = raw === "Sparring" ? "Point Sparring" : raw;
  if (!(DISCIPLINES as readonly string[]).includes(clean)) throw new Error("Pick forms, weapons, point sparring, or continuous sparring");
  return clean;
}

function count(value: unknown, label: string): number {
  const raw = String(value ?? "").trim();
  if (!raw) return 0;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0 || n > 999) throw new Error(`${label} should be a whole number from 0 to 999`);
  return n;
}

async function userName(sql: Awaited<ReturnType<typeof getSql>>, userId: string): Promise<string> {
  const users = await sql<{ name: string }>`select name from "user" where id = ${userId} limit 1`;
  return (users[0]?.name ?? "").trim();
}

/**
 * Staff can edit any athlete. A parent can add athletes (tied to their sign-in
 * email) and edit only the ones whose parent email matches it.
 */
async function assertCanEditStudent(
  sql: Awaited<ReturnType<typeof getSql>>,
  userId: string,
  role: Role,
  studentId: number,
): Promise<void> {
  if (role === "owner" || role === "instructor") return;
  const email = await userEmail(sql, userId);
  const rows = await sql<{ parent_email: string; parent2_email: string; added_by: string }>`
    select parent_email, parent2_email, added_by from students where id = ${studentId}
  `;
  const row = rows[0];
  if (!row) throw new Error("That athlete is not on the roster");
  if (isParentOf(email, row) || row.added_by === userId) return;
  throw new Error("You can only edit your own athletes");
}

export const upsertStudent = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = obj(input);
    const id = raw.id == null || raw.id === "" ? null : asNum(raw.id);
    const ageRaw = text(raw.age, 3);
    let age: number | null = null;
    if (ageRaw) {
      age = Number(ageRaw);
      if (!Number.isInteger(age) || age < 3 || age > 99) throw new Error("Age should be between 3 and 99");
    }
    const gender = text(raw.gender, 8);
    if (gender && gender !== "girl" && gender !== "boy") throw new Error("Pick girl or boy");
    const skill = text(raw.skill, 8);
    if (skill && skill !== "NOV" && skill !== "INT" && skill !== "ADV") throw new Error("Pick a skill level");
    const style = text(raw.style, 8);
    if (style && style !== "TRAD" && style !== "OPEN") throw new Error("Pick traditional or open");
    const weight_class = text(raw.weight_class, 8);
    if (weight_class && weight_class !== "light" && weight_class !== "heavy") throw new Error("Pick a weight class");
    const events = parseEvents(text(raw.events, 120)).join(",");
    return {
      id,
      student_name: required(raw.student_name, "Athlete", 80),
      belt: required(raw.belt, "Belt", 20),
      age,
      gender,
      skill,
      style,
      events,
      weight_class,
      parent_name: text(raw.parent_name, 80),
      parent_email: text(raw.parent_email, 120),
      parent_phone: text(raw.parent_phone, 40),
      parent2_name: text(raw.parent2_name, 80),
      parent2_email: emailOrEmpty(raw.parent2_email, "Second parent email"),
      parent2_phone: text(raw.parent2_phone, 40),
      notes: text(raw.notes, 240),
      has_key: raw.has_key === true || raw.has_key === "true",
      weapon: text(raw.weapon, 60),
      wins: count(raw.wins, "Wins"),
      losses: count(raw.losses, "Losses"),
      other_gold: count(raw.other_gold, "Gold medals"),
      other_silver: count(raw.other_silver, "Silver medals"),
      other_bronze: count(raw.other_bronze, "Bronze medals"),
    };
  })
  .handler(async ({ context, data }) => {
    const role = await requireMember(context.userId);
    const staff = role === "owner" || role === "instructor";
    const sql = await getSql();
    let parentName = data.parent_name;
    let parentEmail = data.parent_email;
    const viewerEmail = staff ? "" : await userEmail(sql, context.userId);
    if (!staff) {
      if (!viewerEmail) throw new Error("Your sign-in has no email address");
      if (!parentName) parentName = await userName(sql, context.userId);
    }
    if (!parentName) throw new Error("Parent is required");
    if (data.id) {
      await assertCanEditStudent(sql, context.userId, role, data.id);
      const prev = await sql<{ student_name: string; has_key: boolean; parent_email: string }>`
        select student_name, has_key, parent_email from students where id = ${data.id}
      `;
      // A parent edit never moves the card off the main parent's sign-in.
      if (!staff) parentEmail = prev[0]?.parent_email || viewerEmail;
      const hasKey = staff ? data.has_key : asBool(prev[0]?.has_key);
      await sql`
        update students set
          student_name = ${data.student_name},
          belt = ${data.belt},
          age = ${data.age},
          gender = ${data.gender},
          skill = ${data.skill},
          style = ${data.style},
          events = ${data.events},
          weight_class = ${data.weight_class},
          parent_name = ${parentName},
          parent_email = ${parentEmail},
          parent_phone = ${data.parent_phone},
          parent2_name = ${data.parent2_name},
          parent2_email = ${data.parent2_email},
          parent2_phone = ${data.parent2_phone},
          notes = ${data.notes},
          has_key = ${hasKey},
          weapon = ${data.weapon},
          wins = ${data.wins},
          losses = ${data.losses},
          other_gold = ${data.other_gold},
          other_silver = ${data.other_silver},
          other_bronze = ${data.other_bronze},
          is_sample = false
        where id = ${data.id}
      `;
      const oldName = prev[0]?.student_name;
      if (oldName && oldName !== data.student_name) {
        await sql`
          update mskc_results set student_name = ${data.student_name} where student_name = ${oldName}
        `;
      }
      return { ok: true, id: data.id };
    }
    if (!staff) {
      // A new card from a parent is always tied to their own sign-in.
      parentEmail = viewerEmail;
      const twin = await sql<{ parent_email: string; parent2_email: string }>`
        select parent_email, parent2_email from students where lower(student_name) = lower(${data.student_name}) limit 1
      `;
      if (twin[0]) {
        const theirs = isParentOf(viewerEmail, twin[0]);
        throw new Error(
          theirs
            ? `${data.student_name} is already on the roster under your email. Use Edit on that card.`
            : `${data.student_name} is already on the roster. Ask the parent who added them, or an instructor, to add your email as the second parent on that card.`,
        );
      }
    }
    const made = await sql<{ id: number }>`
      insert into students (
        student_name, belt, age, gender, skill, style, events, weight_class,
        parent_name, parent_email, parent_phone, parent2_name, parent2_email, parent2_phone,
        notes, has_key, is_sample,
        weapon, wins, losses, other_gold, other_silver, other_bronze, added_by
      )
      values (
        ${data.student_name}, ${data.belt}, ${data.age}, ${data.gender}, ${data.skill}, ${data.style},
        ${data.events}, ${data.weight_class}, ${parentName}, ${parentEmail}, ${data.parent_phone},
        ${data.parent2_name}, ${data.parent2_email}, ${data.parent2_phone},
        ${data.notes}, ${staff ? data.has_key : false}, false,
        ${data.weapon}, ${data.wins}, ${data.losses}, ${data.other_gold}, ${data.other_silver}, ${data.other_bronze},
        ${context.userId}
      )
      returning id
    `;
    return { ok: true, id: asNum(made[0]?.id) };
  });

const PHOTO_MAX = 600_000;

export const setStudentPhoto = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = obj(input);
    const id = asNum(raw.id);
    if (!Number.isInteger(id) || id <= 0) throw new Error("Missing athlete");
    const photo = String(raw.photo ?? "").trim();
    if (photo && (!/^data:image\/jpeg;base64,[a-z0-9+/=]+$/i.test(photo) || photo.length > PHOTO_MAX)) {
      throw new Error("That photo is too large or not a photo. Try a different one.");
    }
    return { id, photo };
  })
  .handler(async ({ context, data }) => {
    const role = await requireMember(context.userId);
    const sql = await getSql();
    await assertCanEditStudent(sql, context.userId, role, data.id);
    if (data.photo) {
      await sql`
        insert into student_photos (student_id, data, updated_at) values (${data.id}, ${data.photo}, now())
        on conflict (student_id) do update set data = excluded.data, updated_at = now()
      `;
    } else {
      await sql`delete from student_photos where student_id = ${data.id}`;
    }
    if (data.photo) {
      await sql`update students set photo_version = photo_version + 1 where id = ${data.id}`;
    } else {
      await sql`update students set photo_version = 0 where id = ${data.id}`;
    }
    return { ok: true };
  });

/** Photo bytes for the roster, for signed-in team members only. */
export async function studentPhotoFor(userId: string, studentId: number): Promise<string | null> {
  const role = await roleFor(userId);
  if (!role) return null;
  const sql = await getSql();
  const rows = await sql<{ data: string }>`select data from student_photos where student_id = ${studentId}`;
  return rows[0]?.data ?? null;
}

export const finishTour = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    await requireMember(context.userId);
    const sql = await getSql();
    await sql`update dojo_members set tour_done = true where user_id = ${context.userId}`;
    return { ok: true };
  });

// One feedback note per user per minute keeps the inbox clean.
const feedbackAt = new Map<string, number>();

export const sendFeedback = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = obj(input);
    const kind = text(raw.kind, 10);
    if (kind !== "idea" && kind !== "problem" && kind !== "other") throw new Error("Pick what kind of note this is");
    const message = text(raw.message, 2000);
    if (message.length < 3) throw new Error("Write a few words first");
    return { kind, message, page: text(raw.page, 40) };
  })
  .handler(async ({ context, data }) => {
    await requireMember(context.userId);
    const last = feedbackAt.get(context.userId) ?? 0;
    if (Date.now() - last < 60_000) throw new Error("Thanks! Give it a minute before sending another note.");
    feedbackAt.set(context.userId, Date.now());
    const sql = await getSql();
    const name = await userName(sql, context.userId);
    const email = await userEmail(sql, context.userId);
    await sql`
      insert into site_feedback (user_id, author_name, author_email, kind, page, message)
      values (${context.userId}, ${name}, ${email}, ${data.kind}, ${data.page}, ${data.message})
    `;
    // Email the owner so new notes are seen without opening the Desk. A mail
    // problem never blocks saving the note.
    try {
      const mail = await import("./mail.server");
      if (mail.mailConfigured()) {
        const { env } = await import("./env.server");
        const owner = await sql<{ owner_email: string }>`select owner_email from dojo_settings where id = 1`;
        const to = env("FEEDBACK_NOTIFY_TO") ?? owner[0]?.owner_email?.trim();
        if (to) await mail.sendFeedbackNotice(to, { kind: data.kind, page: data.page, message: data.message, name, email });
      }
    } catch (error) {
      console.error("[feedback] notice email failed:", error instanceof Error ? error.message : error);
    }
    return { ok: true };
  });

export const resolveFeedback = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = obj(input);
    return { id: idOf(raw), resolved: raw.resolved === true || raw.resolved === "true" };
  })
  .handler(async ({ context, data }) => {
    await requireStaff(context.userId);
    const sql = await getSql();
    await sql`update site_feedback set resolved = ${data.resolved} where id = ${data.id}`;
    return { ok: true };
  });

export const deleteStudent = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(idOf)
  .handler(async ({ context, data }) => {
    await requireStaff(context.userId);
    const sql = await getSql();
    const rows = await sql<{ student_name: string }>`select student_name from students where id = ${data}`;
    const name = rows[0]?.student_name;
    // Placements are keyed by name, not id, so they do not cascade. Remove them
    // with the athlete, unless another roster entry shares the same name.
    if (name) {
      const twins = await sql<{ n: number }>`
        select count(*)::int as n from students where student_name = ${name} and id <> ${data}
      `;
      if (!asNum(twins[0]?.n)) {
        await sql`delete from mskc_results where student_name = ${name}`;
      }
    }
    await sql`delete from students where id = ${data}`;
    return { ok: true };
  });

export const upsertVendor = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = obj(input);
    const id = raw.id == null || raw.id === "" ? null : asNum(raw.id);
    const url = required(raw.url, "Link", 300);
    if (!/^https?:\/\//i.test(url)) throw new Error("Link should start with http");
    return {
      id,
      name: required(raw.name, "Name", 80),
      url,
      blurb: text(raw.blurb, 180),
      category: text(raw.category, 40) || "Gear",
    };
  })
  .handler(async ({ context, data }) => {
    await requireStaff(context.userId);
    const sql = await getSql();
    if (data.id) {
      await sql`
        update vendors set name = ${data.name}, url = ${data.url}, blurb = ${data.blurb}, category = ${data.category}
        where id = ${data.id}
      `;
    } else {
      await sql`
        insert into vendors (name, url, blurb, category)
        values (${data.name}, ${data.url}, ${data.blurb}, ${data.category})
      `;
    }
    return { ok: true };
  });

export const deleteVendor = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(idOf)
  .handler(async ({ context, data }) => {
    await requireStaff(context.userId);
    const sql = await getSql();
    await sql`delete from vendors where id = ${data}`;
    return { ok: true };
  });

export const upsertResult = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = obj(input);
    const place = asNum(raw.place);
    if (!Number.isInteger(place) || place < 1 || place > 4) throw new Error("Place is 1st through 4th");
    const rating = required(raw.rating, "Rating", 8).toUpperCase();
    if (!["AAA", "AA", "A"].includes(rating)) throw new Error("Rating is AAA, AA, or A");
    const event_date = required(raw.event_date, "Date", 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(event_date)) throw new Error("Use a real date");
    const id = raw.id == null || raw.id === "" ? null : asNum(raw.id);
    const points = pointsFor(rating, place);
    return {
      id,
      student_name: required(raw.student_name, "Athlete", 80),
      division: required(raw.division, "Division", 80),
      discipline: disciplineOf(raw.discipline),
      event_name: required(raw.event_name, "Event", 120),
      event_date,
      rating,
      place,
      points,
    };
  })
  .handler(async ({ context, data }) => {
    await requireStaff(context.userId);
    const sql = await getSql();
    if (data.id) {
      await sql`
        update mskc_results set
          student_name = ${data.student_name},
          division = ${data.division},
          discipline = ${data.discipline},
          event_name = ${data.event_name},
          event_date = ${data.event_date},
          rating = ${data.rating},
          place = ${data.place},
          points = ${data.points},
          is_sample = false
        where id = ${data.id}
      `;
    } else {
      await sql`
        insert into mskc_results
          (student_name, division, discipline, event_name, event_date, rating, place, points, is_sample)
        values
          (${data.student_name}, ${data.division}, ${data.discipline}, ${data.event_name}, ${data.event_date}, ${data.rating}, ${data.place}, ${data.points}, false)
      `;
    }
    return { ok: true, points: data.points };
  });

export const deleteResult = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(idOf)
  .handler(async ({ context, data }) => {
    await requireStaff(context.userId);
    const sql = await getSql();
    await sql`delete from mskc_results where id = ${data}`;
    return { ok: true };
  });

export const removeAccess = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const user_id = required(obj(input).user_id, "Member", 80);
    return { user_id };
  })
  .handler(async ({ context, data }) => {
    await requireStaff(context.userId);
    if (data.user_id === context.userId) throw new Error("You can't remove yourself");
    const sql = await getSql();
    const caller = await roleFor(context.userId);
    const target = await sql<{ role: string }>`select role from dojo_members where user_id = ${data.user_id}`;
    const targetRole = target[0]?.role;
    if (!targetRole) return { ok: true };
    if (targetRole === "owner") throw new Error("The owner stays");
    if (targetRole === "instructor" && caller !== "owner") throw new Error("Only the owner can remove an admin");
    await sql`delete from dojo_members where user_id = ${data.user_id}`;
    return { ok: true };
  });

export const clearSample = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    await requireStaff(context.userId);
    const sql = await getSql();
    await sql`delete from class_sessions where is_sample = true`;
    await sql`delete from instructors where is_sample = true`;
    await sql`delete from students where is_sample = true`;
    await sql`delete from cleaning_weeks where is_sample = true`;
    await sql`delete from mskc_results where is_sample = true`;
    await sql`delete from gallery_albums where is_sample = true`;
    return { ok: true };
  });

function isoDay(value: unknown): string {
  const day = text(value, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error("Pick a day");
  return day;
}

function isoMonth(value: unknown): string {
  const month = text(value, 7);
  if (!/^\d{4}-\d{2}$/.test(month)) throw new Error("Pick a month");
  return month;
}

export const updateWifi = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = obj(input);
    return {
      wifi_name: text(raw.wifi_name, 80),
      wifi_password: text(raw.wifi_password, 80),
    };
  })
  .handler(async ({ context, data }) => {
    await requireStaff(context.userId);
    const sql = await getSql();
    await sql`
      update dojo_settings set wifi_name = ${data.wifi_name}, wifi_password = ${data.wifi_password} where id = 1
    `;
    return { ok: true };
  });

export const setMemberRole = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = obj(input);
    const role = text(raw.role, 20);
    if (role !== "member" && role !== "instructor") throw new Error("Pick family or admin");
    return { user_id: required(raw.user_id, "Member", 80), role };
  })
  .handler(async ({ context, data }) => {
    await requireOwner(context.userId);
    if (data.user_id === context.userId) throw new Error("Your owner role stays with this email");
    const sql = await getSql();
    const target = await sql<{ role: string }>`select role from dojo_members where user_id = ${data.user_id}`;
    if (!target[0]) throw new Error("That person is not in the team");
    if (target[0].role === "owner") throw new Error("The owner stays");
    await sql`update dojo_members set role = ${data.role} where user_id = ${data.user_id}`;
    return { ok: true };
  });

export const setAttendance = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = obj(input);
    const student_id = asNum(raw.student_id);
    if (!Number.isInteger(student_id) || student_id <= 0) throw new Error("Pick an athlete");
    return { student_id, day: isoDay(raw.day), going: raw.going === true || raw.going === "true" };
  })
  .handler(async ({ context, data }) => {
    const role = await requireMember(context.userId);
    const sql = await getSql();
    await assertCanMark(sql, context.userId, role, data.student_id);
    await sql`
      insert into attendance (student_id, day, going)
      values (${data.student_id}, ${data.day}, ${data.going})
      on conflict (student_id, day) do update set going = ${data.going}
    `;
    return { ok: true };
  });

export const saveUsualWeek = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = obj(input);
    if (!Array.isArray(raw.marks) || raw.marks.length > 400) throw new Error("Missing the week");
    const marks = raw.marks.map((item) => {
      const row = obj(item);
      const student_id = asNum(row.student_id);
      const weekday = asNum(row.weekday);
      if (!Number.isInteger(student_id) || student_id <= 0) throw new Error("Pick an athlete");
      if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) throw new Error("Pick a day");
      return { student_id, weekday, going: row.going === true || row.going === "true" };
    });
    if (!Array.isArray(raw.days) || raw.days.length > 7) throw new Error("Missing the week");
    const days = raw.days.map((day) => isoDay(day));
    return { marks, days };
  })
  .handler(async ({ context, data }) => {
    const role = await requireMember(context.userId);
    const sql = await getSql();
    const ids = [...new Set(data.marks.map((mark) => mark.student_id))];
    for (const studentId of ids) await assertCanMark(sql, context.userId, role, studentId);
    for (const mark of data.marks) {
      await sql`
        insert into attendance_usual (student_id, weekday, going)
        values (${mark.student_id}, ${mark.weekday}, ${mark.going})
        on conflict (student_id, weekday) do update set going = ${mark.going}
      `;
    }
    if (ids.length && data.days.length) {
      await sql`
        delete from attendance
        where student_id = any(${ids}) and day = any(${data.days}::date[])
      `;
    }
    return { ok: true };
  });

export const setDues = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = obj(input);
    const student_id = asNum(raw.student_id);
    if (!Number.isInteger(student_id) || student_id <= 0) throw new Error("Pick an athlete");
    return { student_id, month: isoMonth(raw.month), paid: raw.paid === true || raw.paid === "true" };
  })
  .handler(async ({ context, data }) => {
    await requireStaff(context.userId);
    const sql = await getSql();
    await sql`
      insert into dues (student_id, month, paid)
      values (${data.student_id}, ${data.month}, ${data.paid})
      on conflict (student_id, month) do update set paid = ${data.paid}, reported_by_name = '', reported_at = null
    `;
    return { ok: true };
  });

/** A month a parent may see or report: this month or last (their clock may differ). */
function nearMonth(value: unknown): string {
  const month = isoMonth(value);
  const now = new Date();
  const allowed = [0, -1, 1].map((delta) => {
    const d = new Date(now.getFullYear(), now.getMonth() + delta, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });
  if (!allowed.includes(month)) throw new Error("Pick this month");
  return month;
}

async function myAthletes(sql: Awaited<ReturnType<typeof getSql>>, userId: string) {
  const email = await userEmail(sql, userId);
  if (!email) return [];
  return sql<{ id: number; student_name: string }>`
    select id, student_name from students
    where is_sample = false
      and (lower(trim(parent_email)) = ${email} or lower(trim(parent2_email)) = ${email})
    order by student_name
  `;
}

/** Dues status for the viewer's own athletes, for the monthly reminder. */
export const getMyDues = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator((input: unknown) => ({ month: nearMonth(obj(input).month) }))
  .handler(async ({ context, data }): Promise<MyDues> => {
    await requireMember(context.userId);
    const sql = await getSql();
    const athletes = await myAthletes(sql, context.userId);
    const settings = await sql<{ dues_url: string }>`select dues_url from dojo_settings where id = 1`;
    const paid = athletes.length
      ? await sql<{ student_id: number }>`select student_id from dues where month = ${data.month} and paid = true`
      : [];
    const paidIds = new Set(paid.map((row) => asNum(row.student_id)));
    return {
      month: data.month,
      dues_url: settings[0]?.dues_url ?? "",
      athletes: athletes.map((row) => ({ id: asNum(row.id), name: row.student_name, paid: paidIds.has(asNum(row.id)) })),
    };
  });

/** "I've paid": marks every athlete in the viewer's family paid for the month. */
export const reportDuesPaid = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => ({ month: nearMonth(obj(input).month) }))
  .handler(async ({ context, data }) => {
    await requireMember(context.userId);
    const sql = await getSql();
    const athletes = await myAthletes(sql, context.userId);
    if (!athletes.length) throw new Error("Your athletes aren't linked to your email yet. Ask your coach.");
    const name = (await userName(sql, context.userId)) || "A parent";
    for (const row of athletes) {
      await sql`
        insert into dues (student_id, month, paid, reported_by_name, reported_at)
        values (${asNum(row.id)}, ${data.month}, true, ${name}, now())
        on conflict (student_id, month) do update
          set paid = true, reported_by_name = ${name}, reported_at = now()
          where dues.paid = false
      `;
    }
    return { ok: true };
  });

export const setKey = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = obj(input);
    const student_id = asNum(raw.student_id);
    if (!Number.isInteger(student_id) || student_id <= 0) throw new Error("Pick a family");
    return { student_id, has_key: raw.has_key === true || raw.has_key === "true" };
  })
  .handler(async ({ context, data }) => {
    await requireStaff(context.userId);
    const sql = await getSql();
    await sql`update students set has_key = ${data.has_key} where id = ${data.student_id}`;
    return { ok: true };
  });

export const postMessage = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const body = required(obj(input).body, "Message", 800);
    return { body };
  })
  .handler(async ({ context, data }) => {
    await requireMember(context.userId);
    const sql = await getSql();
    const users = await sql<{ name: string }>`select name from "user" where id = ${context.userId} limit 1`;
    const author = (users[0]?.name ?? "").trim() || "Team";
    await sql`
      insert into board_posts (user_id, author_name, body) values (${context.userId}, ${author}, ${data.body})
    `;
    return { ok: true };
  });

export const deleteMessage = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(idOf)
  .handler(async ({ context, data }) => {
    await requireStaff(context.userId);
    const sql = await getSql();
    await sql`delete from board_posts where id = ${data}`;
    return { ok: true };
  });


