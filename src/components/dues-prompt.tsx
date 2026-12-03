import * as Dialog from "@radix-ui/react-dialog";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleCheck, X } from "lucide-react";
import { useEffect, useState } from "react";
import { errText } from "@/components/boot";
import { getMyDues, reportDuesPaid } from "@/lib/dojo-api";

function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function monthName(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "long" });
}

function names(list: string[]): string {
  if (list.length <= 1) return list[0] ?? "";
  return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
}

const laterKey = (month: string) => `bj-dues-later-${month}`;

/**
 * Monthly dues reminder. From the 1st of each month it pops up for a parent
 * whose athletes are not marked paid yet. "I've paid" marks the whole family
 * paid, so it stops for the other parent too. "Remind me later" hides it until
 * the browser is closed.
 */
export function DuesPrompt() {
  const month = currentMonth();
  const queryClient = useQueryClient();
  const [later, setLater] = useState(true);
  const [paying, setPaying] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    try {
      setLater(sessionStorage.getItem(laterKey(month)) === "1");
    } catch {
      setLater(false);
    }
  }, [month]);

  const dues = useQuery({
    queryKey: ["my-dues", month],
    queryFn: () => getMyDues({ data: { month } }),
    staleTime: 5 * 60_000,
  });
  const report = useMutation({
    mutationFn: () => reportDuesPaid({ data: { month } }),
    onSuccess: async () => {
      setDone(true);
      await queryClient.invalidateQueries({ queryKey: ["my-dues", month] });
      await queryClient.invalidateQueries({ queryKey: ["portal"] });
    },
  });

  const unpaid = (dues.data?.athletes ?? []).filter((row) => !row.paid);
  const open = done || (!later && unpaid.length > 0);

  function remindLater() {
    try {
      sessionStorage.setItem(laterKey(month), "1");
    } catch {
      // storage unavailable: it hides for this page view only
    }
    setLater(true);
  }

  if (!open) return null;
  const athleteNames = names((done ? dues.data?.athletes ?? [] : unpaid).map((row) => row.name));
  const payUrl = dues.data?.dues_url ?? "";

  return (
    <Dialog.Root
      open
      onOpenChange={(next) => {
        if (next) return;
        if (done) setDone(false);
        else remindLater();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/80" />
        <Dialog.Content className="fixed inset-x-0 bottom-0 z-50 max-h-[92vh] overflow-y-auto rounded-t-2xl border border-line bg-panel p-5 text-paper sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-full sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <p className="font-display text-sm tracking-[0.28em] text-gold uppercase">{monthName(month)} dues</p>
            <Dialog.Close className="grid size-11 shrink-0 place-items-center rounded-lg border border-line" aria-label="Close">
              <X className="size-4" />
            </Dialog.Close>
          </div>

          {done ? (
            <>
              <Dialog.Title className="mt-2 flex items-center gap-2 font-display text-4xl leading-none tracking-wide">
                <CircleCheck className="size-8 text-blue" aria-hidden="true" /> Thank you!
              </Dialog.Title>
              <Dialog.Description className="mt-3 text-mute">
                {athleteNames ? `${athleteNames} ${dues.data && dues.data.athletes.length > 1 ? "are" : "is"}` : "Your family is"} marked paid for{" "}
                {monthName(month)}. This reminder won&apos;t show again for anyone in your family until next month.
              </Dialog.Description>
              <Dialog.Close className="mt-6 inline-flex min-h-11 items-center rounded-full bg-blue px-5 font-semibold text-ink">
                Back to the team room
              </Dialog.Close>
            </>
          ) : (
            <>
              <Dialog.Title className="mt-2 font-display text-4xl leading-none tracking-wide">Time for monthly dues</Dialog.Title>
              <Dialog.Description className="mt-3 text-mute">
                {monthName(month)} dues for {athleteNames} are due. Pay on our secure payment page, then come back and tap
                &ldquo;I&apos;ve paid&rdquo; so we can mark your family paid.
              </Dialog.Description>
              {paying ? (
                <p role="status" className="mt-4 rounded-xl border border-blue/50 bg-blue/10 p-3 text-sm">
                  Finished paying? Tap &ldquo;I&apos;ve paid&rdquo; below.
                </p>
              ) : null}
              <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                {payUrl ? (
                  <a
                    href={payUrl}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => setPaying(true)}
                    className={
                      "inline-flex min-h-12 items-center justify-center rounded-full px-5 font-semibold " +
                      (paying ? "border border-line text-paper" : "bg-gold text-ink")
                    }
                  >
                    Pay dues<span className="sr-only"> (opens in a new tab)</span>
                  </a>
                ) : null}
                <button
                  type="button"
                  disabled={report.isPending}
                  onClick={() => report.mutate()}
                  className={
                    "inline-flex min-h-12 items-center justify-center rounded-full px-5 font-semibold disabled:opacity-60 " +
                    (paying || !payUrl ? "bg-blue text-ink" : "border border-line text-paper")
                  }
                >
                  {report.isPending ? "Saving…" : "I've paid"}
                </button>
                <button type="button" onClick={remindLater} className="inline-flex min-h-12 items-center justify-center px-3 text-sm text-mute underline-offset-4 hover:underline">
                  Remind me later
                </button>
              </div>
              {report.isError ? <p className="mt-3 text-sm text-gold">{errText(report.error)}</p> : null}
            </>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
