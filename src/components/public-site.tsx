import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState, type FormEvent, type ReactNode } from "react";
import { errText } from "@/components/boot";
import { clock, DISCIPLINES, WEEKDAYS } from "@/lib/dojo";
import {
  getPublicSite,
  RENTAL_ACTIVITIES,
  sendInquiry,
  type InquiryKind,
  type PublicClass,
  type PublicEvent,
} from "@/lib/public-api";

const field = "w-full rounded-lg border border-line bg-ink px-3 py-3 text-paper placeholder:text-mute/60";
const kicker = "font-display text-sm tracking-[0.3em] text-gold uppercase";
const sectionTitle = "font-display text-4xl leading-none tracking-wide sm:text-5xl";

function usePublicSite() {
  return useQuery({ queryKey: ["public-site"], queryFn: () => getPublicSite(), staleTime: 5 * 60_000 });
}

/* ------------------------------------------------------------------ shell */

function PublicHeader() {
  const [open, setOpen] = useState(false);
  const links: Array<{ label: string; to: string; hash?: string }> = [
    { label: "The team", to: "/", hash: "team" },
    { label: "Classes", to: "/", hash: "classes" },
    { label: "Tournaments", to: "/", hash: "events" },
    { label: "Rent the studio", to: "/rent" },
  ];
  return (
    <header className="sticky top-0 z-30 border-b border-line/60 bg-ink/85 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-8">
        <Link to="/" className="font-display text-xl tracking-[0.2em] text-paper">
          BLUE <span className="text-blue">JAGUARS</span>
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-6 text-sm md:flex">
          {links.map((link) => (
            <Link key={link.label} to={link.to} hash={link.hash} className="text-mute hover:text-paper">
              {link.label}
            </Link>
          ))}
          <Link to="/login" className="inline-flex min-h-11 items-center rounded-full border border-line px-4 text-paper hover:border-blue">
            Parents sign in
          </Link>
        </nav>
        <button
          type="button"
          className="grid min-h-11 min-w-11 place-items-center rounded-lg border border-line md:hidden"
          aria-expanded={open}
          aria-controls="public-menu"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((value) => !value)}
        >
          <span aria-hidden="true" className="font-display text-lg">{open ? "×" : "☰"}</span>
        </button>
      </div>
      {open ? (
        <nav id="public-menu" aria-label="Main" className="border-t border-line/60 px-4 pb-4 md:hidden">
          {links.map((link) => (
            <Link
              key={link.label}
              to={link.to}
              hash={link.hash}
              onClick={() => setOpen(false)}
              className="flex min-h-11 items-center border-b border-line/40 text-paper"
            >
              {link.label}
            </Link>
          ))}
          <Link to="/login" onClick={() => setOpen(false)} className="mt-3 flex min-h-11 items-center justify-center rounded-full bg-blue font-semibold text-ink">
            Parents sign in
          </Link>
        </nav>
      ) : null}
    </header>
  );
}

function PublicFooter({ name }: { name: string }) {
  return (
    <footer className="border-t border-line/60">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-10 text-sm text-mute sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <p>
          <span className="font-display tracking-[0.2em] text-paper">{name.toUpperCase()}</span> Sports Karate
        </p>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2">
          <Link to="/" hash="try" className="hover:text-paper">Try a class</Link>
          <Link to="/rent" className="hover:text-paper">Rent the studio</Link>
          <Link to="/login" className="hover:text-paper">Parents sign in</Link>
          <Link to="/privacy" className="hover:text-paper">Privacy</Link>
        </nav>
      </div>
    </footer>
  );
}

function PublicShell({ children }: { children: ReactNode }) {
  const site = usePublicSite();
  return (
    <div className="min-h-screen bg-ink text-paper">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-blue focus:px-4 focus:py-2 focus:text-ink">
        Skip to content
      </a>
      <PublicHeader />
      <main id="main">{children}</main>
      <PublicFooter name={site.data?.name ?? "Blue Jaguars"} />
    </div>
  );
}

function Hero({ eyebrow, title, lead, children }: { eyebrow: string; title: ReactNode; lead: string; children?: ReactNode }) {
  return (
    <section className="relative overflow-hidden">
      <img src="/media/jaguar-still.jpg?v=tornado" alt="" className="absolute inset-0 h-full w-full object-cover opacity-70" />
      <div className="absolute inset-0 bg-gradient-to-r from-ink via-ink/85 to-ink/30" />
      <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-ink to-transparent" />
      <div className="relative mx-auto max-w-6xl px-4 pt-20 pb-24 sm:px-8 sm:pt-28 sm:pb-32">
        <div className="bj-rise max-w-xl">
          <p className={kicker}>{eyebrow}</p>
          <h1 className="mt-3 font-display text-5xl leading-[0.95] tracking-wide sm:text-7xl">{title}</h1>
          <p className="mt-5 text-lg text-paper/85">{lead}</p>
          {children ? <div className="mt-8 flex flex-wrap gap-3">{children}</div> : null}
        </div>
      </div>
    </section>
  );
}

function PrimaryLink({ to, hash, children }: { to: string; hash?: string; children: ReactNode }) {
  return (
    <Link to={to} hash={hash} className="inline-flex min-h-12 items-center rounded-full bg-blue px-6 font-semibold text-ink hover:bg-blue/90">
      {children}
    </Link>
  );
}

function GhostLink({ to, hash, children }: { to: string; hash?: string; children: ReactNode }) {
  return (
    <Link to={to} hash={hash} className="inline-flex min-h-12 items-center rounded-full border border-paper/40 px-6 font-semibold text-paper hover:border-paper">
      {children}
    </Link>
  );
}

/* ------------------------------------------------------------- home page */

const DISCIPLINE_COPY: Record<(typeof DISCIPLINES)[number], string> = {
  Forms: "Kata performed for the judges: precision, power and presence.",
  Weapons: "Traditional weapons routines built for the competition floor.",
  "Point Sparring": "Fast, controlled exchanges scored point by point.",
  "Continuous Sparring": "Rounds of nonstop sparring that build endurance and timing.",
};

export function PublicHome() {
  const site = usePublicSite();
  const data = site.data;
  return (
    <PublicShell>
      <Hero
        eyebrow={`${data?.name ?? "Blue Jaguars"} · Sports Karate`}
        title={
          <>
            Train hard.
            <br />
            <span className="text-blue">Compete proud.</span>
          </>
        }
        lead={
          data?.motto
            ? `${data.motto} Blue Jaguars is a sport karate team for kids and families${data.city ? ` in ${data.city}` : ""}, training together and competing on the tournament circuit.`
            : "Blue Jaguars is a sport karate team for kids and families, training together and competing on the tournament circuit."
        }
      >
        <PrimaryLink to="/" hash="try">Try a class</PrimaryLink>
        <GhostLink to="/rent">Rent the studio</GhostLink>
      </Hero>

      <section id="team" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16 sm:px-8">
        <p className={kicker}>The team</p>
        <h2 className={`${sectionTitle} mt-2 max-w-2xl`}>A dojo that trains like a team</h2>
        <p className="mt-4 max-w-2xl text-mute">
          Our athletes learn traditional skills and take them to the competition floor. Families travel to tournaments
          together, cheer each other on and track every athlete's progress through the season.
        </p>
        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {DISCIPLINES.map((name) => (
            <li key={name} className="rounded-card border border-line bg-panel p-5">
              <h3 className="font-display text-2xl tracking-wide text-paper">{name}</h3>
              <p className="mt-2 text-sm text-mute">{DISCIPLINE_COPY[name]}</p>
            </li>
          ))}
        </ul>
      </section>

      {data?.classes.length ? (
        <section id="classes" className="scroll-mt-20 border-y border-line/60 bg-panel/40">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-8">
            <p className={kicker}>Classes</p>
            <h2 className={`${sectionTitle} mt-2`}>Weekly training</h2>
            <p className="mt-4 max-w-2xl text-mute">New athletes are welcome to try a class before joining. Send a request below and we'll find the right one.</p>
            <ClassList classes={data.classes} />
          </div>
        </section>
      ) : (
        <div id="classes" />
      )}

      {data?.events.length ? (
        <section id="events" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16 sm:px-8">
          <p className={kicker}>On the road</p>
          <h2 className={`${sectionTitle} mt-2`}>Upcoming tournaments</h2>
          <EventList events={data.events} />
        </section>
      ) : (
        <div id="events" />
      )}

      <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-8">
        <div className="relative overflow-hidden rounded-card border border-gold/40 bg-panel p-6 sm:p-10">
          <div className="max-w-2xl">
            <p className={kicker}>Space for your class</p>
            <h2 className="mt-2 font-display text-4xl leading-none tracking-wide">Rent the studio</h2>
            <p className="mt-4 text-mute">
              Teach yoga, stretching, core strength, mat Pilates, bodyweight fitness or martial arts in our studio. Book
              regular weekly time around our karate schedule. You run your class your way.
            </p>
            <div className="mt-6">
              <PrimaryLink to="/rent">See how renting works</PrimaryLink>
            </div>
          </div>
        </div>
      </section>

      <section id="try" className="scroll-mt-20 border-t border-line/60 bg-panel/40">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-8 lg:grid-cols-[1fr_1.2fr]">
          <div>
            <p className={kicker}>Get started</p>
            <h2 className={`${sectionTitle} mt-2`}>Try a class</h2>
            <p className="mt-4 text-mute">
              Tell us a little about your athlete and we'll reply with a class time to come try. Ask us about family
              membership while you're here.
            </p>
          </div>
          <InquiryForm kind="trial" />
        </div>
      </section>
    </PublicShell>
  );
}

function ClassList({ classes }: { classes: PublicClass[] }) {
  return (
    <ul className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {classes.map((item) => (
        <li key={item.id} className="rounded-card border border-line bg-ink p-5">
          <p className="text-xs tracking-[0.16em] text-gold uppercase">
            {WEEKDAYS[item.weekday]} · {clock(item.start_time)} to {clock(item.end_time)}
          </p>
          <h3 className="mt-2 font-display text-2xl tracking-wide">{item.title}</h3>
          <p className="mt-1 text-sm text-mute">{[item.ages, item.focus].filter(Boolean).join(" · ")}</p>
        </li>
      ))}
    </ul>
  );
}

function eventDate(value: string): string {
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
}

function EventList({ events }: { events: PublicEvent[] }) {
  return (
    <ul className="mt-8 divide-y divide-line rounded-card border border-line">
      {events.map((event) => (
        <li key={event.id} className="flex flex-col gap-1 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
          <div className="min-w-0">
            <p className="text-xs tracking-[0.16em] text-gold uppercase">{eventDate(event.event_date)}</p>
            <h3 className="mt-1 font-display text-2xl tracking-wide">{event.name}</h3>
            {event.venue ? <p className="text-sm text-mute">{event.venue}</p> : null}
          </div>
          {event.info_url ? (
            <a href={event.info_url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 shrink-0 items-center text-sm text-blue hover:underline">
              Event info <span className="sr-only">for {event.name} (opens in a new tab)</span>
            </a>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/* ------------------------------------------------------------- rent page */

const RENT_STEPS = [
  { title: "Send a request", body: "Tell us what you teach, the days and times you're after and roughly how many people you expect." },
  { title: "We talk it through", body: "We'll reply to confirm the fit, open time slots and pricing, and answer your questions." },
  { title: "Agree on the details", body: "We put the arrangement in writing: schedule, access, floor and equipment use, cleanup and payment." },
  { title: "Start teaching", body: "You run your own class and collect your own participant fees. We keep the space ready." },
];

const RENT_DETAILS = [
  "Regular weekly time slots",
  "Access, arrival and setup times",
  "Group size limits",
  "Floor, mat and equipment use",
  "Storage for your gear",
  "Cleanup between sessions",
  "Parking",
  "Payment terms and damage responsibility",
];

export function RentPage() {
  const site = usePublicSite();
  const classes = site.data?.classes ?? [];
  return (
    <PublicShell>
      <Hero
        eyebrow="Rent the studio"
        title={
          <>
            Your class.
            <br />
            <span className="text-gold">Our floor.</span>
          </>
        }
        lead="Looking for a place to teach? Rent the Blue Jaguars studio by the hour for a regular weekly class. You run your program; we provide the space."
      >
        <a href="#request" className="inline-flex min-h-12 items-center rounded-full bg-blue px-6 font-semibold text-ink hover:bg-blue/90">
          Request studio time
        </a>
      </Hero>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-8">
        <p className={kicker}>A good fit for</p>
        <h2 className={`${sectionTitle} mt-2`}>Classes that share a mat well</h2>
        <ul className="mt-8 flex flex-wrap gap-3">
          {RENTAL_ACTIVITIES.filter((name) => name !== "Something else").map((name) => (
            <li key={name} className="rounded-full border border-line bg-panel px-4 py-2 text-paper">
              {name}
            </li>
          ))}
        </ul>
        <p className="mt-6 max-w-2xl text-mute">
          Teaching something else? Ask anyway. We'll let you know if it suits the space.
        </p>
      </section>

      <section className="border-y border-line/60 bg-panel/40">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-8">
          <p className={kicker}>How it works</p>
          <h2 className={`${sectionTitle} mt-2`}>Four steps to your first class</h2>
          <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {RENT_STEPS.map((step, index) => (
              <li key={step.title} className="rounded-card border border-line bg-ink p-5">
                <span className="font-display text-4xl text-blue">{String(index + 1).padStart(2, "0")}</span>
                <h3 className="mt-2 font-display text-2xl tracking-wide">{step.title}</h3>
                <p className="mt-2 text-sm text-mute">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-8 lg:grid-cols-2">
        <div>
          <p className={kicker}>Karate comes first</p>
          <h2 className="mt-2 font-display text-4xl leading-none tracking-wide">When the studio is busy</h2>
          <p className="mt-4 text-mute">
            Our team trains at these times each week, so rentals fit around them, with time left for arrivals, setup and
            cleaning. Everything else is open to ask about.
          </p>
          {classes.length ? <BusyWeek classes={classes} /> : <p className="mt-6 text-sm text-mute">Ask us for current open times.</p>}
        </div>
        <div>
          <p className={kicker}>What we'll agree on</p>
          <h2 className="mt-2 font-display text-4xl leading-none tracking-wide">Clear terms, no surprises</h2>
          <ul className="mt-6 space-y-3">
            {RENT_DETAILS.map((item) => (
              <li key={item} className="flex gap-3 text-paper">
                <span aria-hidden="true" className="mt-2 size-2 shrink-0 rounded-full bg-gold" />
                {item}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="request" className="scroll-mt-20 border-t border-line/60 bg-panel/40">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-8 lg:grid-cols-[1fr_1.4fr]">
          <div>
            <p className={kicker}>Request studio time</p>
            <h2 className={`${sectionTitle} mt-2`}>Tell us about your class</h2>
            <p className="mt-4 text-mute">
              This is a request, not a booking. We'll reply by email, usually within a few days, to talk about open times,
              pricing and next steps.
            </p>
          </div>
          <InquiryForm kind="rental" />
        </div>
      </section>
    </PublicShell>
  );
}

function BusyWeek({ classes }: { classes: PublicClass[] }) {
  const days = WEEKDAYS.map((label, weekday) => ({
    label,
    blocks: classes.filter((item) => item.weekday === weekday),
  })).filter((day) => day.blocks.length);
  return (
    <ul className="mt-6 divide-y divide-line rounded-card border border-line">
      {days.map((day) => (
        <li key={day.label} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-5 py-3">
          <span className="w-12 font-display text-xl tracking-wide text-gold">{day.label}</span>
          <span className="text-sm text-paper">
            {day.blocks.map((item) => `${clock(item.start_time)} to ${clock(item.end_time)}`).join(", ")}
          </span>
        </li>
      ))}
    </ul>
  );
}

/* --------------------------------------------------------- request forms */

type FormState = {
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
  website: string;
};

const EMPTY: FormState = {
  name: "",
  email: "",
  phone: "",
  organization: "",
  activity: "",
  ages: "",
  preferred_times: "",
  group_size: "",
  start_when: "",
  insured: "",
  message: "",
  website: "",
};

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-paper">
        {label}
        {hint ? <span className="text-mute"> ({hint})</span> : null}
      </span>
      {children}
    </label>
  );
}

export function InquiryForm({ kind }: { kind: InquiryKind }) {
  const [form, setForm] = useState<FormState>(EMPTY);
  const set = (key: keyof FormState) => (value: string) => setForm((prev) => ({ ...prev, [key]: value }));
  const send = useMutation({
    mutationFn: () => sendInquiry({ data: { kind, ...form } }),
  });

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    send.mutate();
  }

  if (send.isSuccess) {
    return (
      <div role="status" className="rounded-card border border-blue/50 bg-ink p-6">
        <p className={kicker}>Request sent</p>
        <h3 className="mt-2 font-display text-3xl tracking-wide">Thanks, {form.name.split(" ")[0] || "friend"}!</h3>
        <p className="mt-3 text-mute">
          We'll reply to <span className="text-paper">{form.email}</span>
          {kind === "rental" ? " to talk about open times and next steps." : " with a class time for your athlete to try."}
        </p>
      </div>
    );
  }

  const rental = kind === "rental";
  return (
    <form onSubmit={onSubmit} className="space-y-4 rounded-card border border-line bg-ink p-5 sm:p-6" noValidate={false}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Your name">
          <input required minLength={2} className={field} value={form.name} onChange={(e) => set("name")(e.target.value)} autoComplete="name" />
        </Field>
        <Field label="Email">
          <input required type="email" className={field} value={form.email} onChange={(e) => set("email")(e.target.value)} autoComplete="email" />
        </Field>
        <Field label="Phone" hint="optional">
          <input type="tel" className={field} value={form.phone} onChange={(e) => set("phone")(e.target.value)} autoComplete="tel" />
        </Field>
        {rental ? (
          <Field label="Business or group" hint="optional">
            <input className={field} value={form.organization} onChange={(e) => set("organization")(e.target.value)} autoComplete="organization" />
          </Field>
        ) : (
          <Field label="Athlete age(s)">
            <input className={field} value={form.ages} onChange={(e) => set("ages")(e.target.value)} placeholder="e.g. 7 and 10" />
          </Field>
        )}
      </div>

      {rental ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Class you'd run">
              <select required className={field} value={form.activity} onChange={(e) => set("activity")(e.target.value)}>
                <option value="" disabled>
                  Pick one
                </option>
                {RENTAL_ACTIVITIES.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Expected group size">
              <input className={field} value={form.group_size} onChange={(e) => set("group_size")(e.target.value)} placeholder="e.g. 8 to 12" inputMode="numeric" />
            </Field>
          </div>
          <Field label="Days and times you'd like">
            <input className={field} value={form.preferred_times} onChange={(e) => set("preferred_times")(e.target.value)} placeholder="e.g. Saturday mornings, 1 hour weekly" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Hoping to start" hint="optional">
              <input className={field} value={form.start_when} onChange={(e) => set("start_when")(e.target.value)} placeholder="e.g. January" />
            </Field>
            <Field label="Do you carry liability insurance?">
              <select className={field} value={form.insured} onChange={(e) => set("insured")(e.target.value)}>
                <option value="">Choose</option>
                <option value="Yes">Yes</option>
                <option value="No">No</option>
                <option value="Not sure">Not sure</option>
              </select>
            </Field>
          </div>
        </>
      ) : (
        <Field label="Best days to try a class" hint="optional">
          <input className={field} value={form.preferred_times} onChange={(e) => set("preferred_times")(e.target.value)} placeholder="e.g. weeknights" />
        </Field>
      )}

      <Field label={rental ? "Anything else we should know?" : "Anything we should know?"} hint="optional">
        <textarea rows={4} className={field} value={form.message} onChange={(e) => set("message")(e.target.value)} />
      </Field>

      {/* Bots fill this in; people never see it. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>
          Website
          <input tabIndex={-1} autoComplete="off" value={form.website} onChange={(e) => set("website")(e.target.value)} />
        </label>
      </div>

      {send.isError ? (
        <p role="alert" className="text-sm text-gold">
          {errText(send.error)}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={send.isPending}
        className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-blue px-6 font-semibold text-ink disabled:opacity-60 sm:w-auto"
      >
        {send.isPending ? "Sending…" : rental ? "Send rental request" : "Request a trial class"}
      </button>
      <p className="text-xs text-mute">
        We only use your details to reply to this request. See our{" "}
        <Link to="/privacy" className="underline">
          privacy notice
        </Link>
        .
      </p>
    </form>
  );
}
