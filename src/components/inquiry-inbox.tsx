import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { errText } from "@/components/boot";
import { getInquiries, resolveInquiry, type InquiryRow } from "@/lib/public-api";

const KIND_LABEL: Record<InquiryRow["kind"], string> = { trial: "Visit or join", rental: "Studio rental" };

function visitDay(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

/** Desk list of requests sent from the public website (owner and admins only). */
export function InquiryInbox() {
  const inquiries = useQuery({ queryKey: ["inquiries"], queryFn: () => getInquiries() });
  const rows = inquiries.data ?? [];
  const open = rows.filter((row) => !row.resolved);
  return (
    <section>
      <h2 className="mb-1 font-display text-3xl tracking-wide">Website requests</h2>
      <p className="mb-3 max-w-2xl text-sm text-mute">
        Visit, join and studio rental requests from the public site. Reply by email; mark them done when handled.{" "}
        {inquiries.isSuccess ? (open.length ? `${open.length} open.` : "Nothing open.") : ""}
      </p>
      {inquiries.isError ? <p className="text-sm text-gold">{errText(inquiries.error)}</p> : null}
      {rows.length ? (
        <ul className="divide-y divide-line rounded-2xl border border-line">
          {rows.map((row) => (
            <InquiryItem key={row.id} row={row} />
          ))}
        </ul>
      ) : inquiries.isSuccess ? (
        <p className="text-sm text-mute">No requests yet.</p>
      ) : null}
    </section>
  );
}

function InquiryItem({ row }: { row: InquiryRow }) {
  const queryClient = useQueryClient();
  const toggle = useMutation({
    mutationFn: () => resolveInquiry({ data: { id: row.id, resolved: !row.resolved } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["inquiries"] }),
  });
  const when = new Date(row.created_at.replace(" ", "T"));
  const details: Array<[string, string]> = (
    [
      ["Visit", [row.visit_class, row.visit_date ? visitDay(row.visit_date) : ""].filter(Boolean).join(" · ")],
      ["Business or group", row.organization],
      ["Class", row.activity],
      ["Ages", row.ages],
      ["Days and times", row.preferred_times],
      ["Group size", row.group_size],
      ["Start", row.start_when],
      ["Insured", row.insured],
    ] as Array<[string, string]>
  ).filter(([, value]) => Boolean(value));
  return (
    <li className={"px-4 py-3 text-sm " + (row.resolved ? "opacity-60" : "")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs tracking-[0.14em] text-gold uppercase">
          {KIND_LABEL[row.kind]}
          {row.activity ? ` · ${row.activity}` : ""}
          {row.interest ? ` · ${row.interest}` : ""}
          {Number.isNaN(when.getTime()) ? "" : ` · ${when.toLocaleDateString(undefined, { month: "short", day: "numeric" })}`}
        </span>
        <button
          type="button"
          disabled={toggle.isPending}
          onClick={() => toggle.mutate()}
          className="min-h-11 rounded-full border border-line px-3 text-xs text-mute"
        >
          {row.resolved ? "Reopen" : "Mark done"}
        </button>
      </div>
      <p className="mt-1 text-paper">
        {row.name} ·{" "}
        <a className="text-blue underline" href={`mailto:${row.email}`}>
          {row.email}
        </a>
        {row.phone ? (
          <>
            {" · "}
            <a className="text-blue underline" href={`tel:${row.phone}`}>
              {row.phone}
            </a>
          </>
        ) : null}
      </p>
      {details.length ? (
        <dl className="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-[auto_1fr]">
          {details.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-mute">{label}</dt>
              <dd className="text-paper">{value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {row.message ? <p className="mt-2 whitespace-pre-wrap text-paper">{row.message}</p> : null}
    </li>
  );
}
