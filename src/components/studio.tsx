import * as Dialog from "@radix-ui/react-dialog";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleAlert, Pencil, Plus, Trash2, X } from "lucide-react";
import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Boot, errText } from "@/components/boot";
import { amountInput, money, monthLabel, shiftMonthKey } from "@/lib/books";
import { addDaysISO, clock, localDateISO, WEEKDAYS } from "@/lib/dojo";
import { getInquiries, type InquiryRow } from "@/lib/public-api";
import {
  blocksOverlap,
  blockHours,
  hoursInMonth,
  meetsOn,
  RENTER_STATUSES,
  STATUS_LABEL,
  type RenterStatus,
} from "@/lib/studio";
import {
  deleteRenter,
  deleteSlot,
  getStudio,
  renterFromInquiry,
  savePayment,
  saveRenter,
  saveSlot,
  type PaymentRow,
  type RenterRow,
  type SlotRow,
  type StudioClass,
  type StudioData,
} from "@/lib/studio-api";

const field =
  "w-full rounded-lg border border-line bg-ink px-3 py-3 text-base text-paper outline-none focus:border-blue";
const label = "mb-1 block text-xs tracking-[0.14em] text-mute uppercase";
const ghost = "inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line px-3 text-sm";
const primary = "inline-flex min-h-11 items-center gap-2 rounded-full bg-blue px-4 text-sm font-semibold text-ink disabled:opacity-60";

const STATUS_TONE: Record<RenterStatus, string> = {
  inquiry: "border-line text-mute",
  talking: "border-gold/60 text-gold",
  active: "border-blue text-blue",
  ended: "border-line text-mute/70",
};

function thisMonth(): string {
  return localDateISO().slice(0, 7);
}

function weekStart(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return addDaysISO(iso, -new Date(y, m - 1, d).getDay());
}

function dayLabel(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

function useStudioSave<T>(fn: (input: T) => Promise<unknown>, onDone?: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["studio"] });
      await queryClient.invalidateQueries({ queryKey: ["inquiries"] });
      onDone?.();
    },
  });
}

/** Problems with a slot: overlaps with karate classes or other active renters. */
function slotConflicts(slot: Omit<SlotRow, "id" | "notes"> & { id?: number }, data: StudioData): string[] {
  const out: string[] = [];
  for (const item of data.classes) {
    if (blocksOverlap(slot, item)) out.push(`Overlaps karate: ${item.title} ${clock(item.start_time)}`);
  }
  for (const other of data.slots) {
    if (other.id === slot.id) continue;
    const renter = data.renters.find((row) => row.id === other.renter_id);
    if (!renter || renter.status === "ended") continue;
    if (blocksOverlap(slot, other)) out.push(`Overlaps ${renter.name} ${clock(other.start_time)}`);
  }
  return out;
}

export function Studio() {
  const studio = useQuery({ queryKey: ["studio"], queryFn: () => getStudio() });
  const [renterSheet, setRenterSheet] = useState<RenterRow | "new" | null>(null);
  const [slotSheet, setSlotSheet] = useState<{ renter: RenterRow; slot: SlotRow | null } | null>(null);

  if (studio.isLoading) return <Boot label="Opening the studio book" />;
  if (studio.isError) return <p className="text-gold">{errText(studio.error)}</p>;
  const data = studio.data!;

  return (
    <div className="space-y-12">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-display text-sm tracking-[0.28em] text-gold">Owner and admins</p>
          <h1 className="font-display text-5xl leading-none tracking-wide">Studio</h1>
          <p className="mt-2 max-w-2xl text-sm text-mute">
            Renters, their weekly time and what they owe. Active renters&apos; time shows on the public site as
            &ldquo;Studio booked&rdquo;, without names.
          </p>
        </div>
        <button type="button" className={primary} onClick={() => setRenterSheet("new")}>
          <Plus className="size-4" /> Add renter
        </button>
      </div>

      <RentalRequests data={data} />
      <WeekView data={data} />
      <Payments data={data} />
      <Renters data={data} onEdit={(row) => setRenterSheet(row)} onSlot={(renter, slot) => setSlotSheet({ renter, slot })} />

      {renterSheet ? (
        <RenterForm existing={renterSheet === "new" ? null : renterSheet} onClose={() => setRenterSheet(null)} />
      ) : null}
      {slotSheet ? (
        <SlotForm data={data} renter={slotSheet.renter} existing={slotSheet.slot} onClose={() => setSlotSheet(null)} />
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------- rental requests */

function RentalRequests({ data }: { data: StudioData }) {
  const inquiries = useQuery({ queryKey: ["inquiries"], queryFn: () => getInquiries() });
  const linked = new Set(data.renters.map((row) => row.inquiry_id).filter((id): id is number => id !== null));
  const open = (inquiries.data ?? []).filter((row) => row.kind === "rental" && !row.resolved && !linked.has(row.id));
  if (!open.length) return null;
  return (
    <section>
      <h2 className="mb-1 font-display text-3xl tracking-wide">New rental requests</h2>
      <p className="mb-3 text-sm text-mute">From the website&apos;s Rent the studio form. Add one as a renter to start tracking it.</p>
      <ul className="divide-y divide-line rounded-2xl border border-line">
        {open.map((row) => (
          <RequestItem key={row.id} row={row} />
        ))}
      </ul>
    </section>
  );
}

function RequestItem({ row }: { row: InquiryRow }) {
  const add = useStudioSave(() => renterFromInquiry({ data: { inquiry_id: row.id } }));
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
      <div className="min-w-0">
        <p className="text-paper">
          {row.organization || row.name}
          {row.activity ? <span className="text-gold"> · {row.activity}</span> : null}
        </p>
        <p className="text-mute">
          {[row.name !== row.organization && row.organization ? row.name : "", row.email, row.preferred_times, row.group_size ? `${row.group_size} people` : ""]
            .filter(Boolean)
            .join(" · ")}
        </p>
        {add.isError ? <p className="text-gold">{errText(add.error)}</p> : null}
      </div>
      <button type="button" className={ghost} disabled={add.isPending} onClick={() => add.mutate(undefined)}>
        <Plus className="size-4" /> Add as renter
      </button>
    </li>
  );
}

/* -------------------------------------------------------------- calendar */

type Block = { key: string; start: string; end: string; title: string; kind: "class" | "rental" | "pending" };

function blocksOn(day: string, data: StudioData): Block[] {
  const out: Block[] = [];
  for (const item of data.classes as StudioClass[]) {
    if (!meetsOn(item, day)) continue;
    if (data.skips.some((skip) => skip.class_id === item.id && skip.day === day)) continue;
    out.push({ key: `c${item.id}`, start: item.start_time, end: item.end_time, title: item.title, kind: "class" });
  }
  for (const slot of data.slots) {
    const renter = data.renters.find((row) => row.id === slot.renter_id);
    if (!renter || renter.status === "ended" || !meetsOn(slot, day)) continue;
    out.push({
      key: `s${slot.id}`,
      start: slot.start_time,
      end: slot.end_time,
      title: renter.name,
      kind: renter.status === "active" ? "rental" : "pending",
    });
  }
  return out.sort((a, b) => a.start.localeCompare(b.start));
}

const BLOCK_TONE: Record<Block["kind"], string> = {
  class: "border-blue/50 bg-blue/15",
  rental: "border-gold/60 bg-gold/20",
  pending: "border-dashed border-gold/50 bg-transparent",
};

function WeekView({ data }: { data: StudioData }) {
  const [start, setStart] = useState(() => weekStart(localDateISO()));
  const days = Array.from({ length: 7 }, (_, index) => addDaysISO(start, index));
  const today = localDateISO();
  return (
    <section aria-labelledby="studio-week">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="studio-week" className="font-display text-3xl tracking-wide">
            Week of {dayLabel(start)}
          </h2>
          <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-mute">
            <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-sm bg-blue/60" />Karate</span>
            <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-sm bg-gold/70" />Active rental</span>
            <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-sm border border-dashed border-gold" />Not active yet</span>
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" className={ghost} aria-label="Previous week" onClick={() => setStart(addDaysISO(start, -7))}>←</button>
          <button type="button" className={ghost} onClick={() => setStart(weekStart(today))}>This week</button>
          <button type="button" className={ghost} aria-label="Next week" onClick={() => setStart(addDaysISO(start, 7))}>→</button>
        </div>
      </div>
      <ol className="grid gap-2 md:grid-cols-7">
        {days.map((day) => {
          const blocks = blocksOn(day, data);
          return (
            <li key={day} className={"min-h-24 rounded-xl border p-2 " + (day === today ? "border-blue" : "border-line")}>
              <p className="mb-2 text-xs tracking-[0.12em] text-gold uppercase">{dayLabel(day)}</p>
              {blocks.length ? (
                <ul className="space-y-1.5">
                  {blocks.map((block) => (
                    <li key={block.key} className={"rounded-md border px-2 py-1 text-xs " + BLOCK_TONE[block.kind]}>
                      <span className="block text-mute">
                        {clock(block.start)} to {clock(block.end)}
                      </span>
                      <span className="block break-words text-paper">{block.title}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-mute/70">Open</p>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/* -------------------------------------------------------------- payments */

function Payments({ data }: { data: StudioData }) {
  const [month, setMonth] = useState(thisMonth);
  const [editing, setEditing] = useState<{ renter: RenterRow; payment: PaymentRow | null; hours: number; due: number } | null>(null);
  const rows = data.renters
    .map((renter) => {
      const slots = data.slots.filter((slot) => slot.renter_id === renter.id);
      const hours = hoursInMonth(slots, month);
      const due = Math.round(hours * renter.hourly_rate_cents);
      const payment = data.payments.find((row) => row.renter_id === renter.id && row.month === month) ?? null;
      return { renter, hours, due, payment };
    })
    .filter((row) => row.hours > 0 || row.payment);
  const billed = rows.reduce((total, row) => total + (row.payment ? row.payment.amount_cents : row.due), 0);
  const collected = rows.reduce((total, row) => total + (row.payment?.paid ? row.payment.amount_cents : 0), 0);

  return (
    <section aria-labelledby="studio-pay">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <h2 id="studio-pay" className="font-display text-3xl tracking-wide">
          Payments · {monthLabel(month)}
        </h2>
        <div className="flex gap-2">
          <button type="button" className={ghost} aria-label="Previous month" onClick={() => setMonth(shiftMonthKey(month, -1))}>←</button>
          <button type="button" className={ghost} onClick={() => setMonth(thisMonth())}>This month</button>
          <button type="button" className={ghost} aria-label="Next month" onClick={() => setMonth(shiftMonthKey(month, 1))}>→</button>
        </div>
      </div>
      <dl className="mb-4 grid grid-cols-3 gap-2">
        <Total label="Billed" value={money(billed)} />
        <Total label="Collected" value={money(collected)} tone="text-blue" />
        <Total label="Outstanding" value={money(Math.max(0, billed - collected))} tone={billed - collected > 0 ? "text-gold" : "text-paper"} />
      </dl>
      {rows.length ? (
        <div className="relative overflow-x-auto rounded-2xl border border-line">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-line text-xs tracking-[0.12em] text-mute uppercase">
              <tr>
                <th scope="col" className="px-4 py-2 font-normal">Renter</th>
                <th scope="col" className="px-4 py-2 font-normal">Hours booked</th>
                <th scope="col" className="px-4 py-2 font-normal">Rate</th>
                <th scope="col" className="px-4 py-2 font-normal">Amount</th>
                <th scope="col" className="px-4 py-2 font-normal">Status</th>
                <th scope="col" className="px-4 py-2 font-normal"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map(({ renter, hours, due, payment }) => (
                <PaymentLine
                  key={renter.id}
                  month={month}
                  renter={renter}
                  hours={hours}
                  due={due}
                  payment={payment}
                  onEdit={() => setEditing({ renter, payment, hours, due })}
                />
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-mute">No studio time booked in {monthLabel(month)}.</p>
      )}
      <p className="mt-2 text-xs text-mute">Hours come from each renter&apos;s weekly slots. Edit a row to change the amount for a month (a cancelled week, a discount).</p>
      {editing ? <PaymentForm month={month} {...editing} onClose={() => setEditing(null)} /> : null}
    </section>
  );
}

function Total({ label: name, value, tone = "text-paper" }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-xl border border-line bg-panel px-3 py-2">
      <dt className="text-xs tracking-[0.12em] text-mute uppercase">{name}</dt>
      <dd className={`font-display text-2xl tabular-nums ${tone}`}>{value}</dd>
    </div>
  );
}

function PaymentLine({
  month,
  renter,
  hours,
  due,
  payment,
  onEdit,
}: {
  month: string;
  renter: RenterRow;
  hours: number;
  due: number;
  payment: PaymentRow | null;
  onEdit: () => void;
}) {
  const toggle = useStudioSave(() =>
    savePayment({
      data: {
        renter_id: renter.id,
        month,
        hours: payment?.hours ?? hours,
        amount_cents: payment?.amount_cents ?? due,
        paid: !payment?.paid,
        paid_on: "",
        note: payment?.note ?? "",
      },
    }),
  );
  const amount = payment ? payment.amount_cents : due;
  return (
    <tr>
      <td className="px-4 py-3">
        <span className="block text-paper">{renter.name}</span>
        {payment?.note ? <span className="block text-xs text-mute">{payment.note}</span> : null}
      </td>
      <td className="px-4 py-3 tabular-nums">{payment ? payment.hours : hours}</td>
      <td className="px-4 py-3 tabular-nums">{renter.hourly_rate_cents ? `${money(renter.hourly_rate_cents)}/hr` : <span className="text-gold">Set rate</span>}</td>
      <td className="px-4 py-3 tabular-nums">{money(amount)}</td>
      <td className="px-4 py-3">
        {payment?.paid ? (
          <span className="text-blue">Paid{payment.paid_on ? ` ${dayLabel(payment.paid_on)}` : ""}</span>
        ) : (
          <span className="text-gold">Unpaid</span>
        )}
        {toggle.isError ? <span className="block text-xs text-gold">{errText(toggle.error)}</span> : null}
      </td>
      <td className="px-4 py-3">
        <div className="flex justify-end gap-2">
          <button type="button" className={ghost} disabled={toggle.isPending} onClick={() => toggle.mutate(undefined)}>
            {payment?.paid ? "Mark unpaid" : "Mark paid"}
          </button>
          <button type="button" className={ghost} aria-label={`Edit ${renter.name} for ${monthLabel(month)}`} onClick={onEdit}>
            <Pencil className="size-4" />
          </button>
        </div>
      </td>
    </tr>
  );
}

/* --------------------------------------------------------------- renters */

function Renters({
  data,
  onEdit,
  onSlot,
}: {
  data: StudioData;
  onEdit: (row: RenterRow) => void;
  onSlot: (renter: RenterRow, slot: SlotRow | null) => void;
}) {
  const [showEnded, setShowEnded] = useState(false);
  const ended = data.renters.filter((row) => row.status === "ended").length;
  const list = data.renters.filter((row) => showEnded || row.status !== "ended");
  return (
    <section aria-labelledby="studio-renters">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <h2 id="studio-renters" className="font-display text-3xl tracking-wide">Renters</h2>
        {ended ? (
          <button type="button" className={ghost} aria-pressed={showEnded} onClick={() => setShowEnded(!showEnded)}>
            {showEnded ? "Hide ended" : `Show ended (${ended})`}
          </button>
        ) : null}
      </div>
      {list.length ? (
        <ul className="space-y-3">
          {list.map((renter) => (
            <RenterCard key={renter.id} data={data} renter={renter} onEdit={() => onEdit(renter)} onSlot={(slot) => onSlot(renter, slot)} />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-mute">No renters yet. Add one, or add a website rental request as a renter.</p>
      )}
    </section>
  );
}

function renterWarnings(renter: RenterRow): string[] {
  if (renter.status !== "active" && renter.status !== "talking") return [];
  const out: string[] = [];
  if (!renter.insurance_on_file) out.push("No insurance on file");
  else if (renter.insurance_expires && renter.insurance_expires < localDateISO()) out.push("Insurance expired");
  if (!renter.agreement_signed) out.push("Agreement not signed");
  if (renter.status === "active" && !renter.hourly_rate_cents) out.push("No hourly rate");
  return out;
}

function RenterCard({
  data,
  renter,
  onEdit,
  onSlot,
}: {
  data: StudioData;
  renter: RenterRow;
  onEdit: () => void;
  onSlot: (slot: SlotRow | null) => void;
}) {
  const slots = data.slots.filter((slot) => slot.renter_id === renter.id);
  const warnings = renterWarnings(renter);
  const weekly = slots
    .filter((slot) => !slot.ends_on || slot.ends_on >= localDateISO())
    .reduce((total, slot) => total + blockHours(slot), 0);
  return (
    <li className="rounded-2xl border border-line bg-panel p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2">
            <span className="font-display text-2xl tracking-wide">{renter.name}</span>
            <span className={"rounded-full border px-2 py-0.5 text-xs " + STATUS_TONE[renter.status]}>{STATUS_LABEL[renter.status]}</span>
          </p>
          <p className="text-sm text-mute">
            {[renter.activity, renter.group_size ? `${renter.group_size} people` : "", renter.hourly_rate_cents ? `${money(renter.hourly_rate_cents)}/hr` : "", weekly ? `${weekly} hr/week` : ""]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <p className="text-sm">
            {renter.contact_name && renter.contact_name !== renter.name ? <span className="text-paper">{renter.contact_name} · </span> : null}
            {renter.email ? <a className="text-blue underline" href={`mailto:${renter.email}`}>{renter.email}</a> : null}
            {renter.phone ? <> · <a className="text-blue underline" href={`tel:${renter.phone}`}>{renter.phone}</a></> : null}
          </p>
        </div>
        <button type="button" className={ghost} onClick={onEdit}>
          <Pencil className="size-4" /> Edit
        </button>
      </div>
      <p className="mt-2 flex flex-wrap gap-2 text-xs">
        <Badge ok={renter.insurance_on_file}>
          Insurance{renter.insurance_on_file && renter.insurance_expires ? ` to ${dayLabel(renter.insurance_expires)}` : ""}
        </Badge>
        <Badge ok={renter.agreement_signed}>Agreement</Badge>
      </p>
      {warnings.length ? (
        <p className="mt-2 flex items-center gap-1.5 text-sm text-gold">
          <CircleAlert className="size-4 shrink-0" aria-hidden="true" /> {warnings.join(" · ")}
        </p>
      ) : null}
      {renter.notes ? <p className="mt-2 whitespace-pre-wrap text-sm text-mute">{renter.notes}</p> : null}

      <div className="mt-4">
        <p className="mb-2 text-xs tracking-[0.14em] text-mute uppercase">Weekly time</p>
        {slots.length ? (
          <ul className="space-y-2">
            {slots.map((slot) => (
              <SlotLine key={slot.id} data={data} slot={slot} onEdit={() => onSlot(slot)} />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-mute">No time booked yet.</p>
        )}
        <button type="button" className={`${ghost} mt-3`} onClick={() => onSlot(null)}>
          <Plus className="size-4" /> Add time slot
        </button>
      </div>
    </li>
  );
}

function Badge({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <span className={"rounded-full border px-2 py-0.5 " + (ok ? "border-blue/60 text-blue" : "border-line text-mute")}>
      {ok ? "✓ " : "✗ "}
      {children}
    </span>
  );
}

function SlotLine({ data, slot, onEdit }: { data: StudioData; slot: SlotRow; onEdit: () => void }) {
  const remove = useStudioSave(() => deleteSlot({ data: { id: slot.id } }));
  const conflicts = slotConflicts(slot, data);
  const past = slot.ends_on && slot.ends_on < localDateISO();
  return (
    <li className={"flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line px-3 py-2 text-sm " + (past ? "opacity-60" : "")}>
      <div className="min-w-0">
        <p className="text-paper">
          {WEEKDAYS[slot.weekday]} {clock(slot.start_time)} to {clock(slot.end_time)}
        </p>
        <p className="text-xs text-mute">
          From {dayLabel(slot.starts_on)}
          {slot.ends_on ? ` to ${dayLabel(slot.ends_on)}` : ", ongoing"}
          {slot.notes ? ` · ${slot.notes}` : ""}
        </p>
        {conflicts.length ? (
          <p className="mt-1 flex items-center gap-1 text-xs text-gold">
            <CircleAlert className="size-3.5 shrink-0" aria-hidden="true" /> {conflicts.join(" · ")}
          </p>
        ) : null}
        {remove.isError ? <p className="text-xs text-gold">{errText(remove.error)}</p> : null}
      </div>
      <div className="flex gap-2">
        <button type="button" className={ghost} aria-label="Edit time slot" onClick={onEdit}>
          <Pencil className="size-4" />
        </button>
        <button
          type="button"
          className={ghost}
          aria-label="Remove time slot"
          disabled={remove.isPending}
          onClick={() => {
            if (window.confirm("Remove this time slot? Past payments stay recorded.")) remove.mutate(undefined);
          }}
        >
          <Trash2 className="size-4" />
        </button>
      </div>
    </li>
  );
}

/* ----------------------------------------------------------------- forms */

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/80" />
        <Dialog.Content className="fixed inset-x-0 bottom-0 z-50 max-h-[92vh] overflow-y-auto rounded-t-2xl border border-line bg-panel p-5 text-paper sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-full sm:max-w-xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl">
          <div className="mb-4 flex items-start justify-between gap-3">
            <Dialog.Title className="font-display text-3xl tracking-wide">{title}</Dialog.Title>
            <Dialog.Close className="grid size-11 shrink-0 place-items-center rounded-lg border border-line" aria-label="Close">
              <X className="size-4" />
            </Dialog.Close>
          </div>
          <Dialog.Description className="sr-only">{title}</Dialog.Description>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function RenterForm({ existing, onClose }: { existing: RenterRow | null; onClose: () => void }) {
  const [form, setForm] = useState({
    name: existing?.name ?? "",
    contact_name: existing?.contact_name ?? "",
    email: existing?.email ?? "",
    phone: existing?.phone ?? "",
    activity: existing?.activity ?? "",
    group_size: existing?.group_size ?? "",
    status: existing?.status ?? ("talking" as RenterStatus),
    rate: existing ? amountInput(existing.hourly_rate_cents) : "",
    insurance_on_file: existing?.insurance_on_file ?? false,
    insurance_expires: existing?.insurance_expires ?? "",
    agreement_signed: existing?.agreement_signed ?? false,
    notes: existing?.notes ?? "",
  });
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((prev) => ({ ...prev, [key]: value }));
  const save = useStudioSave(
    () =>
      saveRenter({
        data: {
          id: existing?.id,
          ...form,
          hourly_rate_cents: Math.round((Number(form.rate) || 0) * 100),
        },
      }),
    onClose,
  );
  const remove = useStudioSave(() => deleteRenter({ data: { id: existing!.id } }), onClose);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    save.mutate(undefined);
  }

  return (
    <Sheet title={existing ? "Edit renter" : "Add renter"} onClose={onClose}>
      <form className="space-y-3" onSubmit={onSubmit}>
        <label className="block">
          <span className={label}>Renter or business</span>
          <input required minLength={2} className={field} value={form.name} onChange={(e) => set("name", e.target.value)} />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className={label}>Contact person</span>
            <input className={field} value={form.contact_name} onChange={(e) => set("contact_name", e.target.value)} />
          </label>
          <label className="block">
            <span className={label}>Status</span>
            <select className={field} value={form.status} onChange={(e) => set("status", e.target.value as RenterStatus)}>
              {RENTER_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {STATUS_LABEL[status]}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className={label}>Email</span>
            <input type="email" className={field} value={form.email} onChange={(e) => set("email", e.target.value)} />
          </label>
          <label className="block">
            <span className={label}>Phone</span>
            <input type="tel" className={field} value={form.phone} onChange={(e) => set("phone", e.target.value)} />
          </label>
          <label className="block">
            <span className={label}>Class they run</span>
            <input className={field} value={form.activity} onChange={(e) => set("activity", e.target.value)} placeholder="e.g. Yoga" />
          </label>
          <label className="block">
            <span className={label}>Group size</span>
            <input className={field} value={form.group_size} onChange={(e) => set("group_size", e.target.value)} />
          </label>
          <label className="block">
            <span className={label}>Hourly rate ($)</span>
            <input inputMode="decimal" className={field} value={form.rate} onChange={(e) => set("rate", e.target.value)} placeholder="0.00" />
          </label>
          <label className="block">
            <span className={label}>Insurance expires</span>
            <input type="date" className={field} value={form.insurance_expires} onChange={(e) => set("insurance_expires", e.target.value)} />
          </label>
        </div>
        <div className="flex flex-wrap gap-4">
          <label className="inline-flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" className="size-5" checked={form.insurance_on_file} onChange={(e) => set("insurance_on_file", e.target.checked)} />
            Insurance certificate on file
          </label>
          <label className="inline-flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" className="size-5" checked={form.agreement_signed} onChange={(e) => set("agreement_signed", e.target.checked)} />
            Rental agreement signed
          </label>
        </div>
        <label className="block">
          <span className={label}>Notes</span>
          <textarea rows={3} className={field} value={form.notes} onChange={(e) => set("notes", e.target.value)} />
        </label>
        {save.isError ? <p className="text-sm text-gold">{errText(save.error)}</p> : null}
        {remove.isError ? <p className="text-sm text-gold">{errText(remove.error)}</p> : null}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button type="submit" className={primary} disabled={save.isPending}>
            {save.isPending ? "Saving…" : "Save renter"}
          </button>
          {existing ? (
            <button
              type="button"
              className={`${ghost} text-gold`}
              disabled={remove.isPending}
              onClick={() => {
                if (window.confirm(`Delete ${existing.name}, their time slots and payment history? To keep the history, set the status to Ended instead.`)) {
                  remove.mutate(undefined);
                }
              }}
            >
              <Trash2 className="size-4" /> Delete
            </button>
          ) : null}
        </div>
      </form>
    </Sheet>
  );
}

function SlotForm({
  data,
  renter,
  existing,
  onClose,
}: {
  data: StudioData;
  renter: RenterRow;
  existing: SlotRow | null;
  onClose: () => void;
}) {
  const [form, setForm] = useState({
    weekday: existing?.weekday ?? 6,
    start_time: existing?.start_time ?? "09:00",
    end_time: existing?.end_time ?? "10:00",
    starts_on: existing?.starts_on ?? localDateISO(),
    ends_on: existing?.ends_on ?? "",
    notes: existing?.notes ?? "",
  });
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((prev) => ({ ...prev, [key]: value }));
  const conflicts = useMemo(
    () =>
      form.end_time > form.start_time
        ? slotConflicts({ ...form, id: existing?.id, renter_id: renter.id }, data)
        : [],
    [form, existing, renter, data],
  );
  const save = useStudioSave(() => saveSlot({ data: { id: existing?.id, renter_id: renter.id, ...form } }), onClose);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    save.mutate(undefined);
  }

  return (
    <Sheet title={`${existing ? "Edit" : "Add"} time · ${renter.name}`} onClose={onClose}>
      <form className="space-y-3" onSubmit={onSubmit}>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block">
            <span className={label}>Day</span>
            <select className={field} value={form.weekday} onChange={(e) => set("weekday", Number(e.target.value))}>
              {WEEKDAYS.map((day, index) => (
                <option key={day} value={index}>
                  {day}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className={label}>Start</span>
            <input type="time" required className={field} value={form.start_time} onChange={(e) => set("start_time", e.target.value)} />
          </label>
          <label className="block">
            <span className={label}>End</span>
            <input type="time" required className={field} value={form.end_time} onChange={(e) => set("end_time", e.target.value)} />
          </label>
          <label className="block">
            <span className={label}>First day</span>
            <input type="date" required className={field} value={form.starts_on} onChange={(e) => set("starts_on", e.target.value)} />
          </label>
          <label className="block sm:col-span-2">
            <span className={label}>Last day (blank = ongoing)</span>
            <input type="date" className={field} value={form.ends_on} onChange={(e) => set("ends_on", e.target.value)} />
          </label>
        </div>
        <label className="block">
          <span className={label}>Note</span>
          <input className={field} value={form.notes} onChange={(e) => set("notes", e.target.value)} placeholder="e.g. includes 15 min setup" />
        </label>
        {conflicts.length ? (
          <div role="status" className="rounded-xl border border-gold/60 bg-gold/10 p-3 text-sm text-gold">
            <p className="flex items-center gap-1.5 font-semibold">
              <CircleAlert className="size-4" aria-hidden="true" /> This time overlaps
            </p>
            <ul className="mt-1 list-disc pl-5">
              {conflicts.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <p className="mt-1 text-xs">You can still save it, for example if the studio has room for both.</p>
          </div>
        ) : null}
        {save.isError ? <p className="text-sm text-gold">{errText(save.error)}</p> : null}
        <button type="submit" className={primary} disabled={save.isPending}>
          {save.isPending ? "Saving…" : "Save time slot"}
        </button>
      </form>
    </Sheet>
  );
}

function PaymentForm({
  month,
  renter,
  payment,
  hours,
  due,
  onClose,
}: {
  month: string;
  renter: RenterRow;
  payment: PaymentRow | null;
  hours: number;
  due: number;
  onClose: () => void;
}) {
  const [form, setForm] = useState({
    hours: String(payment?.hours ?? hours),
    amount: amountInput(payment?.amount_cents ?? due),
    paid: payment?.paid ?? false,
    paid_on: payment?.paid_on || localDateISO(),
    note: payment?.note ?? "",
  });
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((prev) => ({ ...prev, [key]: value }));
  const save = useStudioSave(
    () =>
      savePayment({
        data: {
          renter_id: renter.id,
          month,
          hours: Number(form.hours) || 0,
          amount_cents: Math.round((Number(form.amount) || 0) * 100),
          paid: form.paid,
          paid_on: form.paid ? form.paid_on : "",
          note: form.note,
        },
      }),
    onClose,
  );
  return (
    <Sheet title={`${renter.name} · ${monthLabel(month)}`} onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate(undefined);
        }}
      >
        <p className="text-sm text-mute">
          Booked: {hours} hours{renter.hourly_rate_cents ? ` at ${money(renter.hourly_rate_cents)}/hr = ${money(due)}` : ""}.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className={label}>Hours</span>
            <input
              inputMode="decimal"
              className={field}
              value={form.hours}
              onChange={(e) => {
                const next = e.target.value;
                setForm((prev) => ({
                  ...prev,
                  hours: next,
                  amount: renter.hourly_rate_cents ? amountInput(Math.round((Number(next) || 0) * renter.hourly_rate_cents)) : prev.amount,
                }));
              }}
            />
          </label>
          <label className="block">
            <span className={label}>Amount ($)</span>
            <input inputMode="decimal" className={field} value={form.amount} onChange={(e) => set("amount", e.target.value)} />
          </label>
        </div>
        <label className="inline-flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" className="size-5" checked={form.paid} onChange={(e) => set("paid", e.target.checked)} />
          Paid
        </label>
        {form.paid ? (
          <label className="block">
            <span className={label}>Paid on</span>
            <input type="date" className={field} value={form.paid_on} onChange={(e) => set("paid_on", e.target.value)} />
          </label>
        ) : null}
        <label className="block">
          <span className={label}>Note</span>
          <input className={field} value={form.note} onChange={(e) => set("note", e.target.value)} placeholder="e.g. skipped Dec 26, paid by Venmo" />
        </label>
        {save.isError ? <p className="text-sm text-gold">{errText(save.error)}</p> : null}
        <button type="submit" className={primary} disabled={save.isPending}>
          {save.isPending ? "Saving…" : "Save"}
        </button>
      </form>
    </Sheet>
  );
}
