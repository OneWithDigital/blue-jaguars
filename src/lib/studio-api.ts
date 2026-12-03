import { createServerFn } from "@tanstack/react-start";
import { getSql } from "@/lib/db";
import { authMiddleware } from "@/lib/auth/middleware";
import { requireStaff } from "@/lib/dojo-api";
import { RENTER_STATUSES, type RenterStatus } from "@/lib/studio";

/**
 * Studio rentals (owner and admins only): renters, their weekly time slots and
 * monthly payments. Money travels and is stored as whole cents.
 */

export type RenterRow = {
  id: number;
  name: string;
  contact_name: string;
  email: string;
  phone: string;
  activity: string;
  group_size: string;
  status: RenterStatus;
  hourly_rate_cents: number;
  insurance_on_file: boolean;
  insurance_expires: string;
  agreement_signed: boolean;
  notes: string;
  inquiry_id: number | null;
};

export type SlotRow = {
  id: number;
  renter_id: number;
  weekday: number;
  start_time: string;
  end_time: string;
  starts_on: string;
  ends_on: string;
  notes: string;
};

export type PaymentRow = {
  id: number;
  renter_id: number;
  month: string;
  hours: number;
  amount_cents: number;
  paid: boolean;
  paid_on: string;
  note: string;
};

/** Karate classes, so the Studio calendar and conflict checks can see them. */
export type StudioClass = {
  id: number;
  weekday: number;
  start_time: string;
  end_time: string;
  title: string;
  one_off_date: string | null;
  starts_on: string | null;
  ends_on: string | null;
};

export type StudioData = {
  renters: RenterRow[];
  slots: SlotRow[];
  payments: PaymentRow[];
  classes: StudioClass[];
  skips: Array<{ class_id: number; day: string }>;
};

function obj(input: unknown): Record<string, unknown> {
  return input && typeof input === "object" ? (input as Record<string, unknown>) : {};
}

function text(value: unknown, max: number): string {
  return String(value ?? "").trim().slice(0, max);
}

function bool(value: unknown): boolean {
  return value === true || value === "true" || value === "t" || value === 1;
}

function idOf(raw: Record<string, unknown>, key = "id"): number {
  const id = Number(raw[key]);
  if (!Number.isInteger(id) || id <= 0) throw new Error("Missing id");
  return id;
}

function dateOrEmpty(value: unknown, label: string): string {
  const raw = text(value, 10);
  if (!raw) return "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) throw new Error(`${label} needs a date`);
  return raw;
}

function timeOf(value: unknown, label: string): string {
  const raw = text(value, 5);
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(raw)) throw new Error(`${label} needs a time`);
  return raw;
}

function cents(value: unknown, label: string): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || n > 10_000_000) throw new Error(`${label} needs an amount`);
  return Math.round(n);
}

export const getStudio = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<StudioData> => {
    await requireStaff(context.userId);
    const sql = await getSql();
    const renters = await sql<RenterRow>`
      select id, name, contact_name, email, phone, activity, group_size, status, hourly_rate_cents,
             insurance_on_file, coalesce(insurance_expires::text, '') as insurance_expires,
             agreement_signed, notes, inquiry_id
      from studio_renters
      order by case status when 'active' then 0 when 'talking' then 1 when 'inquiry' then 2 else 3 end, name
    `;
    const slots = await sql<SlotRow>`
      select id, renter_id, weekday, start_time, end_time, starts_on::text as starts_on,
             coalesce(ends_on::text, '') as ends_on, notes
      from studio_slots
      order by weekday, start_time
    `;
    const payments = await sql<PaymentRow>`
      select id, renter_id, to_char(month, 'YYYY-MM') as month, hours::float8 as hours, amount_cents, paid,
             coalesce(paid_on::text, '') as paid_on, note
      from studio_payments
      where month >= (date_trunc('month', current_date) - interval '12 months')::date
      order by month desc
    `;
    const classes = await sql<StudioClass>`
      select id, weekday, start_time, end_time, title, one_off_date::text as one_off_date,
             starts_on::text as starts_on, ends_on::text as ends_on
      from class_sessions
      where is_sample = false and (one_off_date is null or one_off_date >= current_date - 62)
      order by weekday, start_time
    `;
    const skips = await sql<{ class_id: number; day: string }>`
      select class_id, day::text as day from class_skips where day >= current_date - 62
    `;
    return {
      renters: renters.map((row) => ({
        ...row,
        id: Number(row.id),
        hourly_rate_cents: Number(row.hourly_rate_cents),
        insurance_on_file: bool(row.insurance_on_file),
        agreement_signed: bool(row.agreement_signed),
        inquiry_id: row.inquiry_id == null ? null : Number(row.inquiry_id),
      })),
      slots: slots.map((row) => ({ ...row, id: Number(row.id), renter_id: Number(row.renter_id), weekday: Number(row.weekday) })),
      payments: payments.map((row) => ({
        ...row,
        id: Number(row.id),
        renter_id: Number(row.renter_id),
        hours: Number(row.hours),
        amount_cents: Number(row.amount_cents),
        paid: bool(row.paid),
      })),
      classes: classes.map((row) => ({ ...row, id: Number(row.id), weekday: Number(row.weekday) })),
      skips: skips.map((row) => ({ class_id: Number(row.class_id), day: row.day })),
    };
  });

export const saveRenter = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = obj(input);
    const name = text(raw.name, 120);
    if (name.length < 2) throw new Error("Add the renter's name or business");
    const status = text(raw.status, 10) as RenterStatus;
    if (!(RENTER_STATUSES as readonly string[]).includes(status)) throw new Error("Pick a status");
    return {
      id: raw.id ? idOf(raw) : null,
      name,
      contact_name: text(raw.contact_name, 120),
      email: text(raw.email, 200).toLowerCase(),
      phone: text(raw.phone, 40),
      activity: text(raw.activity, 60),
      group_size: text(raw.group_size, 40),
      status,
      hourly_rate_cents: cents(raw.hourly_rate_cents ?? 0, "Hourly rate"),
      insurance_on_file: bool(raw.insurance_on_file),
      insurance_expires: dateOrEmpty(raw.insurance_expires, "Insurance expiry"),
      agreement_signed: bool(raw.agreement_signed),
      notes: text(raw.notes, 2000),
    };
  })
  .handler(async ({ context, data }) => {
    await requireStaff(context.userId);
    const sql = await getSql();
    const expires = data.insurance_expires || null;
    if (data.id) {
      await sql`
        update studio_renters set
          name = ${data.name}, contact_name = ${data.contact_name}, email = ${data.email}, phone = ${data.phone},
          activity = ${data.activity}, group_size = ${data.group_size}, status = ${data.status},
          hourly_rate_cents = ${data.hourly_rate_cents}, insurance_on_file = ${data.insurance_on_file},
          insurance_expires = ${expires}, agreement_signed = ${data.agreement_signed}, notes = ${data.notes}
        where id = ${data.id}
      `;
      return { id: data.id };
    }
    const rows = await sql<{ id: number }>`
      insert into studio_renters
        (name, contact_name, email, phone, activity, group_size, status, hourly_rate_cents,
         insurance_on_file, insurance_expires, agreement_signed, notes)
      values
        (${data.name}, ${data.contact_name}, ${data.email}, ${data.phone}, ${data.activity}, ${data.group_size},
         ${data.status}, ${data.hourly_rate_cents}, ${data.insurance_on_file}, ${expires}, ${data.agreement_signed},
         ${data.notes})
      returning id
    `;
    return { id: Number(rows[0]?.id) };
  });

/** Make a renter from a "Rent the studio" website request (or return the one already made). */
export const renterFromInquiry = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => ({ inquiry_id: idOf(obj(input), "inquiry_id") }))
  .handler(async ({ context, data }) => {
    await requireStaff(context.userId);
    const sql = await getSql();
    const existing = await sql<{ id: number }>`select id from studio_renters where inquiry_id = ${data.inquiry_id} limit 1`;
    if (existing[0]) return { id: Number(existing[0].id), created: false };
    const rows = await sql<{
      name: string;
      email: string;
      phone: string;
      organization: string;
      activity: string;
      group_size: string;
      preferred_times: string;
      start_when: string;
      insured: string;
      message: string;
      kind: string;
    }>`
      select name, email, phone, organization, activity, group_size, preferred_times, start_when, insured, message, kind
      from site_inquiries where id = ${data.inquiry_id}
    `;
    const inquiry = rows[0];
    if (!inquiry || inquiry.kind !== "rental") throw new Error("That rental request is gone");
    const notes = [
      inquiry.preferred_times ? `Asked for: ${inquiry.preferred_times}` : "",
      inquiry.start_when ? `Hoping to start: ${inquiry.start_when}` : "",
      inquiry.insured ? `Insurance (their answer): ${inquiry.insured}` : "",
      inquiry.message,
    ]
      .filter(Boolean)
      .join("\n");
    const created = await sql<{ id: number }>`
      insert into studio_renters (name, contact_name, email, phone, activity, group_size, status, notes, inquiry_id)
      values (${inquiry.organization || inquiry.name}, ${inquiry.name}, ${inquiry.email}, ${inquiry.phone},
              ${inquiry.activity}, ${inquiry.group_size}, 'talking', ${notes}, ${data.inquiry_id})
      returning id
    `;
    await sql`update site_inquiries set resolved = true where id = ${data.inquiry_id}`;
    return { id: Number(created[0]?.id), created: true };
  });

export const deleteRenter = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => ({ id: idOf(obj(input)) }))
  .handler(async ({ context, data }) => {
    await requireStaff(context.userId);
    const sql = await getSql();
    await sql`delete from studio_renters where id = ${data.id}`;
    return { ok: true };
  });

export const saveSlot = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = obj(input);
    const weekday = Number(raw.weekday);
    if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) throw new Error("Pick a day");
    const start_time = timeOf(raw.start_time, "Start");
    const end_time = timeOf(raw.end_time, "End");
    if (end_time <= start_time) throw new Error("End needs to be after Start");
    const starts_on = dateOrEmpty(raw.starts_on, "First day");
    if (!starts_on) throw new Error("Pick the first day");
    const ends_on = dateOrEmpty(raw.ends_on, "Last day");
    if (ends_on && ends_on < starts_on) throw new Error("The last day is before the first day");
    return {
      id: raw.id ? idOf(raw) : null,
      renter_id: idOf(raw, "renter_id"),
      weekday,
      start_time,
      end_time,
      starts_on,
      ends_on,
      notes: text(raw.notes, 300),
    };
  })
  .handler(async ({ context, data }) => {
    await requireStaff(context.userId);
    const sql = await getSql();
    const ends = data.ends_on || null;
    if (data.id) {
      await sql`
        update studio_slots set renter_id = ${data.renter_id}, weekday = ${data.weekday}, start_time = ${data.start_time},
          end_time = ${data.end_time}, starts_on = ${data.starts_on}, ends_on = ${ends}, notes = ${data.notes}
        where id = ${data.id}
      `;
      return { id: data.id };
    }
    const rows = await sql<{ id: number }>`
      insert into studio_slots (renter_id, weekday, start_time, end_time, starts_on, ends_on, notes)
      values (${data.renter_id}, ${data.weekday}, ${data.start_time}, ${data.end_time}, ${data.starts_on}, ${ends}, ${data.notes})
      returning id
    `;
    return { id: Number(rows[0]?.id) };
  });

export const deleteSlot = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => ({ id: idOf(obj(input)) }))
  .handler(async ({ context, data }) => {
    await requireStaff(context.userId);
    const sql = await getSql();
    await sql`delete from studio_slots where id = ${data.id}`;
    return { ok: true };
  });

/** Record a renter's bill for a month: hours, amount, and paid or not. */
export const savePayment = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = obj(input);
    const month = text(raw.month, 7);
    if (!/^\d{4}-\d{2}$/.test(month)) throw new Error("Pick a month");
    const hours = Number(raw.hours);
    if (!Number.isFinite(hours) || hours < 0 || hours > 744) throw new Error("Hours need a number");
    const paid = bool(raw.paid);
    return {
      renter_id: idOf(raw, "renter_id"),
      month,
      hours: Math.round(hours * 100) / 100,
      amount_cents: cents(raw.amount_cents, "Amount"),
      paid,
      paid_on: paid ? dateOrEmpty(raw.paid_on, "Paid date") : "",
      note: text(raw.note, 300),
    };
  })
  .handler(async ({ context, data }) => {
    await requireStaff(context.userId);
    const sql = await getSql();
    const month = `${data.month}-01`;
    const paidOn = data.paid ? data.paid_on || null : null;
    await sql`
      insert into studio_payments (renter_id, month, hours, amount_cents, paid, paid_on, note)
      values (${data.renter_id}, ${month}, ${data.hours}, ${data.amount_cents}, ${data.paid},
              coalesce(${paidOn}::date, case when ${data.paid} then current_date end), ${data.note})
      on conflict (renter_id, month) do update set
        hours = excluded.hours, amount_cents = excluded.amount_cents, paid = excluded.paid,
        paid_on = excluded.paid_on, note = excluded.note
    `;
    return { ok: true };
  });
