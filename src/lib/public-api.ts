import { createServerFn } from "@tanstack/react-start";
import { getSql } from "@/lib/db";
import { authMiddleware } from "@/lib/auth/middleware";
import { requireStaff } from "@/lib/dojo-api";

/** What the public website shows. Nothing here is private team data. */
export type PublicClass = {
  id: number;
  weekday: number;
  start_time: string;
  end_time: string;
  title: string;
  ages: string;
  focus: string;
};

export type PublicEvent = {
  id: number;
  name: string;
  event_date: string;
  venue: string;
  info_url: string;
};

export type PublicSite = {
  name: string;
  motto: string;
  city: string;
  classes: PublicClass[];
  events: PublicEvent[];
};

export const RENTAL_ACTIVITIES = [
  "Yoga",
  "Stretching and mobility",
  "Core strength",
  "Bodyweight fitness",
  "Mat Pilates",
  "Martial arts",
  "Something else",
] as const;

export type InquiryKind = "trial" | "rental";

export type InquiryRow = {
  id: number;
  kind: InquiryKind;
  name: string;
  email: string;
  phone: string;
  organization: string;
  activity: string;
  ages: string;
  preferred_times: string;
  group_size: string;
  start_when: string;
  insured: string;
  message: string;
  resolved: boolean;
  created_at: string;
};

function obj(input: unknown): Record<string, unknown> {
  return input && typeof input === "object" ? (input as Record<string, unknown>) : {};
}

function text(value: unknown, max: number): string {
  return String(value ?? "").trim().slice(0, max);
}

export const getPublicSite = createServerFn({ method: "GET" }).handler(async (): Promise<PublicSite> => {
  const sql = await getSql();
  const settings = await sql<{ name: string; motto: string; city: string }>`
    select name, motto, city from dojo_settings where id = 1
  `;
  const classes = await sql<PublicClass>`
    select id, weekday, start_time, end_time, title, ages, focus
    from class_sessions
    where is_sample = false
    order by weekday, start_time
  `;
  const events = await sql<PublicEvent>`
    select id, name, event_date::text as event_date, venue, info_url
    from tournaments
    where is_sample = false and event_date >= current_date
    order by event_date, name
    limit 6
  `;
  return {
    name: settings[0]?.name || "Blue Jaguars",
    motto: settings[0]?.motto || "",
    city: settings[0]?.city || "",
    classes,
    events,
  };
});

// Public forms: a few requests per visitor and a ceiling per hour for the site.
const sentBy = new Map<string, number[]>();
let siteWindow: number[] = [];

function allowSend(key: string): void {
  const now = Date.now();
  const mine = (sentBy.get(key) ?? []).filter((at) => now - at < 10 * 60_000);
  siteWindow = siteWindow.filter((at) => now - at < 60 * 60_000);
  if (mine.length >= 3) throw new Error("Thanks! We have your request. Give it a few minutes before sending another.");
  if (siteWindow.length >= 40) throw new Error("We're getting a lot of requests right now. Please try again in an hour.");
  mine.push(now);
  siteWindow.push(now);
  sentBy.set(key, mine);
  if (sentBy.size > 2000) sentBy.clear();
}

export const sendInquiry = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const raw = obj(input);
    const kind = text(raw.kind, 10);
    if (kind !== "trial" && kind !== "rental") throw new Error("Pick what you're asking about");
    const name = text(raw.name, 120);
    if (name.length < 2) throw new Error("Add your name");
    const email = text(raw.email, 200).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Add an email we can reply to");
    const activity = text(raw.activity, 60);
    if (kind === "rental" && !activity) throw new Error("Pick the kind of class you'd run");
    return {
      kind: kind as InquiryKind,
      name,
      email,
      phone: text(raw.phone, 40),
      organization: text(raw.organization, 120),
      activity,
      ages: text(raw.ages, 120),
      preferred_times: text(raw.preferred_times, 300),
      group_size: text(raw.group_size, 40),
      start_when: text(raw.start_when, 80),
      insured: text(raw.insured, 20),
      message: text(raw.message, 2000),
      // Hidden field people never see; bots fill it in.
      trap: text(raw.website, 200),
    };
  })
  .handler(async ({ data }) => {
    const { assertSameSiteRequest } = await import("./auth/isolation.server");
    assertSameSiteRequest();
    if (data.trap) return { ok: true };
    const { visitorKey } = await import("./request-ip.server");
    allowSend(visitorKey());
    const sql = await getSql();
    await sql`
      insert into site_inquiries
        (kind, name, email, phone, organization, activity, ages, preferred_times, group_size, start_when, insured, message)
      values
        (${data.kind}, ${data.name}, ${data.email}, ${data.phone}, ${data.organization}, ${data.activity}, ${data.ages},
         ${data.preferred_times}, ${data.group_size}, ${data.start_when}, ${data.insured}, ${data.message})
    `;
    // Email the owner so requests are seen right away. A mail problem never
    // loses the request: it is already saved for the Desk.
    try {
      const mail = await import("./mail.server");
      if (mail.mailConfigured()) {
        const { env } = await import("./env.server");
        const owner = await sql<{ owner_email: string }>`select owner_email from dojo_settings where id = 1`;
        const to = env("INQUIRY_NOTIFY_TO") ?? env("FEEDBACK_NOTIFY_TO") ?? owner[0]?.owner_email?.trim();
        if (to) await mail.sendInquiryNotice(to, data);
      }
    } catch (error) {
      console.error("[inquiry] notice email failed:", error instanceof Error ? error.message : error);
    }
    return { ok: true };
  });

export const getInquiries = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<InquiryRow[]> => {
    await requireStaff(context.userId);
    const sql = await getSql();
    return sql<InquiryRow>`
      select id, kind, name, email, phone, organization, activity, ages, preferred_times, group_size,
             start_when, insured, message, resolved, created_at::text as created_at
      from site_inquiries
      order by resolved asc, created_at desc
      limit 100
    `;
  });

export const resolveInquiry = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = obj(input);
    const id = Number(raw.id);
    if (!Number.isInteger(id) || id < 1) throw new Error("Missing request");
    return { id, resolved: raw.resolved === true || raw.resolved === "true" };
  })
  .handler(async ({ context, data }) => {
    await requireStaff(context.userId);
    const sql = await getSql();
    await sql`update site_inquiries set resolved = ${data.resolved} where id = ${data.id}`;
    return { ok: true };
  });
