import * as Dialog from "@radix-ui/react-dialog";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState, type FormEvent, type ReactNode } from "react";
import { errText } from "@/components/boot";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { addDaysISO, clock, DISCIPLINES, localDateISO, WEEKDAYS } from "@/lib/dojo";
import { meetsOn } from "@/lib/studio";
import {
  getPublicSchedule,
  getPublicSite,
  RENTAL_ACTIVITIES,
  sendInquiry,
  VISIT_INTERESTS,
  type InquiryKind,
  type PublicClass,
  type PublicEvent,
  type PublicMedals,
  type PublicPhoto,
  type PublicSchedule,
  type PublicStudioBlock,
} from "@/lib/public-api";

const field = "w-full rounded-lg border border-line bg-ink px-3 py-3 text-paper placeholder:text-mute/60";
const kicker = "font-display text-sm tracking-[0.3em] text-gold uppercase";
const sectionTitle = "font-display text-4xl leading-none tracking-wide sm:text-5xl";

/** Weekly classes still running (not one-time sessions, not ended). */
function weeklyClasses(classes: PublicClass[]): PublicClass[] {
  const today = localDateISO();
  return classes.filter((item) => !item.one_off_date && (!item.ends_on || item.ends_on >= today));
}

/** Rented time still running. */
function currentStudio(blocks: PublicStudioBlock[]): PublicStudioBlock[] {
  const today = localDateISO();
  return blocks.filter((block) => !block.ends_on || block.ends_on >= today);
}

function usePublicSite() {
  return useQuery({ queryKey: ["public-site"], queryFn: () => getPublicSite(), staleTime: 5 * 60_000 });
}

/* ------------------------------------------------------------------ shell */

/** "Team room" for signed-in families, "Parents sign in" for everyone else. */
function AccountLink({ className, onClick }: { className: string; onClick?: () => void }) {
  const { user, isPending } = useCurrentUserState();
  if (user && !isPending) {
    return (
      <Link to="/app" search={{ section: "home" }} onClick={onClick} className={className}>
        Team room
      </Link>
    );
  }
  return (
    <Link to="/login" onClick={onClick} className={className}>
      Parents sign in
    </Link>
  );
}

function PublicHeader() {
  const [open, setOpen] = useState(false);
  const links: Array<{ label: string; to: string; hash?: string }> = [
    { label: "Our story", to: "/", hash: "story" },
    { label: "Classes", to: "/", hash: "classes" },
    { label: "Schedule", to: "/schedule" },
    { label: "Visit", to: "/", hash: "visit" },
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
          <AccountLink className="inline-flex min-h-11 items-center rounded-full border border-line px-4 text-paper hover:border-blue" />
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
          <AccountLink
            onClick={() => setOpen(false)}
            className="mt-3 flex min-h-11 items-center justify-center rounded-full bg-blue font-semibold text-ink"
          />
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
          <Link to="/" hash="visit" className="hover:text-paper">Visit or join</Link>
          <Link to="/schedule" className="hover:text-paper">Schedule</Link>
          <Link to="/rent" className="hover:text-paper">Rent the studio</Link>
          <AccountLink className="hover:text-paper" />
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
        <PrimaryLink to="/" hash="visit">Book a visit</PrimaryLink>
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

      <StorySection medals={data?.medals} photos={data?.photos ?? []} />

      {data && weeklyClasses(data.classes).length ? (
        <section id="classes" className="scroll-mt-20 border-y border-line/60 bg-panel/40">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-8">
            <p className={kicker}>Classes</p>
            <h2 className={`${sectionTitle} mt-2`}>Weekly training</h2>
            <p className="mt-4 max-w-2xl text-mute">New athletes are welcome to visit a class before joining. Pick one in the form below and we'll confirm.</p>
            <ClassList classes={weeklyClasses(data.classes)} />
            <p className="mt-6">
              <Link to="/schedule" className="inline-flex min-h-11 items-center text-blue hover:underline">
                See the month calendar →
              </Link>
            </p>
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
          <p className="mt-6">
            <Link to="/schedule" hash="tournaments" className="inline-flex min-h-11 items-center text-blue hover:underline">
              Full tournament schedule →
            </Link>
          </p>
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

      <section id="visit" className="scroll-mt-20 border-t border-line/60 bg-panel/40">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-8 lg:grid-cols-[1fr_1.2fr]">
          <div>
            <p className={kicker}>Get started</p>
            <h2 className={`${sectionTitle} mt-2`}>Visit or join</h2>
            <p className="mt-4 text-mute">
              Thinking about competition karate for your family? Tell us a little about your athlete and pick a class to
              visit. We'll follow up to confirm a time, answer your questions and talk about joining the team.
            </p>
            <ul className="mt-6 space-y-2 text-sm text-paper/85">
              <li className="flex gap-3"><span aria-hidden="true" className="mt-2 size-2 shrink-0 rounded-full bg-gold" />Watch or join a class with the team</li>
              <li className="flex gap-3"><span aria-hidden="true" className="mt-2 size-2 shrink-0 rounded-full bg-gold" />Meet the instructors and see the dojo</li>
              <li className="flex gap-3"><span aria-hidden="true" className="mt-2 size-2 shrink-0 rounded-full bg-gold" />Ask about membership and the tournament season</li>
            </ul>
          </div>
          <InquiryForm kind="trial" />
        </div>
      </section>
    </PublicShell>
  );
}

/* --------------------------------------------- story and photo wall */

const SECTION_LABEL: Record<PublicPhoto["section"], string> = {
  training: "In the dojo",
  competition: "Competition",
  medals: "Medals",
};

const STORY_PILLARS = [
  {
    title: "World-champion coaching",
    body: "Point fighting and continuous fighting taught by an 8-time world champion instructor.",
  },
  {
    title: "Run by families",
    body: "A parent and coach co-op, so every decision is made with the kids' experience in mind.",
  },
  {
    title: "A karate family",
    body: "Encouraging, fun and educational. Teammates train together, travel together and cheer each other on.",
  },
];

function StorySection({ medals, photos }: { medals?: PublicMedals; photos: PublicPhoto[] }) {
  const totalMedals = medals ? medals.gold + medals.silver + medals.bronze : 0;
  return (
    <section id="story" className="scroll-mt-20 border-t border-line/60">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-8">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.15fr]">
          <div>
            <p className={kicker}>Our story</p>
            <h2 className={`${sectionTitle} mt-2`}>
              From black belts
              <br />
              <span className="text-gold">to competitors</span>
            </h2>
            <p className="mt-6 max-w-md font-display text-2xl leading-snug tracking-wide text-paper/90">
              Built by parents. Coached by a world champion. Grown into a karate family.
            </p>
          </div>
          <div className="space-y-4 text-paper/85">
            <p>
              Blue Jaguars began with a group of parents and kids who weren&apos;t ready to stop. Our children had earned
              their junior black belts, and they were hungry for more. We wanted to help them find a discipline that
              would take everything they had learned to the next level. Competition was the answer.
            </p>
            <p>
              To get them there, we brought in an 8-time world champion instructor to coach point fighting and
              continuous fighting. That kind of expert, competition-focused coaching is rare in our area, and it changed
              the way our athletes train, think and compete.
            </p>
            <p>
              We&apos;re a privately run co-op: parents and coaches working side by side to give every athlete an
              engaging experience on the mat and on tournament weekends. What started as a next step for a few black
              belts has grown into something bigger. It&apos;s an encouraging, fun and educational place to train, a
              real team, and a karate family.
            </p>
            <p className="text-paper">
              Now we&apos;re opening our doors to new students. If your athlete is ready to sharpen their skills and
              experience competition-style karate, come train with us.
            </p>
            <p>
              <Link to="/" hash="visit" className="inline-flex min-h-11 items-center font-semibold text-blue hover:underline">
                Book a visit →
              </Link>
            </p>
          </div>
        </div>

        <ul className="mt-12 grid gap-4 sm:grid-cols-3">
          {STORY_PILLARS.map((pillar) => (
            <li key={pillar.title} className="rounded-card border border-line bg-panel p-5">
              <h3 className="font-display text-2xl tracking-wide text-paper">{pillar.title}</h3>
              <p className="mt-2 text-sm text-mute">{pillar.body}</p>
            </li>
          ))}
        </ul>

        {totalMedals > 0 ? (
          <dl className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Gold medals" value={medals!.gold} tone="text-belt-yellow" />
            <Stat label="Silver medals" value={medals!.silver} tone="text-paper" />
            <Stat label="Bronze medals" value={medals!.bronze} tone="text-belt-orange" />
            <Stat label="Tournaments" value={medals!.events} tone="text-blue" />
          </dl>
        ) : null}

        {photos.length ? <PhotoWall photos={photos} /> : null}
      </div>
    </section>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className="rounded-card border border-line bg-panel px-5 py-4">
      <dd className={`font-display text-5xl leading-none tabular-nums ${tone}`}>{value}</dd>
      <dt className="mt-1 text-xs tracking-[0.16em] text-mute uppercase">{label}</dt>
    </div>
  );
}

function photoLabel(photo: PublicPhoto): string {
  return [SECTION_LABEL[photo.section], photo.discipline, photo.event].filter(Boolean).join(" · ");
}

function PhotoWall({ photos }: { photos: PublicPhoto[] }) {
  const sections = (Object.keys(SECTION_LABEL) as PublicPhoto["section"][]).filter((key) =>
    photos.some((photo) => photo.section === key),
  );
  const [filter, setFilter] = useState<PublicPhoto["section"] | "all">("all");
  const [openAt, setOpenAt] = useState<number | null>(null);
  const shown = filter === "all" ? photos : photos.filter((photo) => photo.section === filter);
  const current = openAt === null ? null : shown[openAt];

  return (
    <div className="mt-12">
      {sections.length > 1 ? (
        <div role="group" aria-label="Show photos" className="mb-5 flex flex-wrap gap-2">
          {(["all", ...sections] as const).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={filter === key}
              onClick={() => {
                setFilter(key);
                setOpenAt(null);
              }}
              className={
                "min-h-11 rounded-full border px-4 text-sm " +
                (filter === key ? "border-blue bg-blue text-ink" : "border-line text-mute hover:text-paper")
              }
            >
              {key === "all" ? "All photos" : SECTION_LABEL[key]}
            </button>
          ))}
        </div>
      ) : null}
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {shown.map((photo, index) => (
          <li key={photo.id} className={index === 0 && shown.length > 4 ? "col-span-2 row-span-2" : ""}>
            <button
              type="button"
              onClick={() => setOpenAt(index)}
              className="group relative block aspect-square w-full overflow-hidden rounded-xl border border-line bg-panel"
            >
              <img
                src={`/api/public-photo/${photo.id}?size=thumb`}
                alt={photoLabel(photo)}
                loading="lazy"
                className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
              />
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/90 to-transparent px-3 pt-8 pb-2 text-left text-xs tracking-[0.12em] text-paper uppercase">
                {SECTION_LABEL[photo.section]}
              </span>
            </button>
          </li>
        ))}
      </ul>

      <Dialog.Root open={current !== null} onOpenChange={(open) => { if (!open) setOpenAt(null); }}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/90" />
          <Dialog.Content
            className="fixed inset-0 z-50 flex flex-col p-4 text-paper sm:p-8"
            onKeyDown={(event) => {
              if (openAt === null) return;
              if (event.key === "ArrowRight" && openAt < shown.length - 1) setOpenAt(openAt + 1);
              if (event.key === "ArrowLeft" && openAt > 0) setOpenAt(openAt - 1);
            }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <Dialog.Title className="font-display text-2xl tracking-wide">
                  {current ? SECTION_LABEL[current.section] : ""}
                </Dialog.Title>
                <Dialog.Description className="text-sm text-mute">
                  {current ? [current.discipline, current.event, current.event_date ? eventDate(current.event_date) : ""].filter(Boolean).join(" · ") || "Blue Jaguars" : ""}
                </Dialog.Description>
              </div>
              <Dialog.Close className="grid size-11 shrink-0 place-items-center rounded-lg border border-line text-xl" aria-label="Close photo">
                ×
              </Dialog.Close>
            </div>
            <div className="flex min-h-0 flex-1 items-center justify-center py-4">
              {current ? (
                <img src={`/api/public-photo/${current.id}`} alt={photoLabel(current)} className="max-h-full max-w-full rounded-xl object-contain" />
              ) : null}
            </div>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                disabled={openAt === null || openAt === 0}
                onClick={() => setOpenAt((value) => (value === null ? value : value - 1))}
                className="min-h-11 rounded-full border border-line px-5 text-sm disabled:opacity-40"
              >
                Previous
              </button>
              <span className="text-sm text-mute tabular-nums">
                {openAt === null ? "" : `${openAt + 1} of ${shown.length}`}
              </span>
              <button
                type="button"
                disabled={openAt === null || openAt >= shown.length - 1}
                onClick={() => setOpenAt((value) => (value === null ? value : value + 1))}
                className="min-h-11 rounded-full border border-line px-5 text-sm disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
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
  const classes = weeklyClasses(site.data?.classes ?? []);
  const booked = currentStudio(site.data?.studio ?? []);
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
            Our team trains, and other renters have the studio, at these times each week. New rentals fit around them, with time left for arrivals, setup and
            cleaning. Everything else is open to ask about.
          </p>
          {classes.length || booked.length ? (
            <BusyWeek classes={classes} booked={booked} />
          ) : (
            <p className="mt-6 text-sm text-mute">Ask us for current open times.</p>
          )}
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

function BusyWeek({ classes, booked }: { classes: PublicClass[]; booked: PublicStudioBlock[] }) {
  const days = WEEKDAYS.map((label, weekday) => ({
    label,
    blocks: [
      ...classes.filter((item) => item.weekday === weekday),
      ...booked.filter((block) => block.weekday === weekday),
    ].sort((a, b) => a.start_time.localeCompare(b.start_time)),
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
  interest: string;
  visit_class: string;
  visit_date: string;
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
  interest: "Visit a class",
  visit_class: "",
  visit_date: "",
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

/** Next few dates a weekly class meets, starting today. */
function nextClassDates(weekday: number, count: number): string[] {
  const today = localDateISO();
  const [y, m, d] = today.split("-").map(Number);
  const offset = (weekday - new Date(y, m - 1, d).getDay() + 7) % 7;
  return Array.from({ length: count }, (_, index) => addDaysISO(today, offset + index * 7));
}

function shortDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

function classLabel(item: PublicClass): string {
  return `${WEEKDAYS[item.weekday]} ${clock(item.start_time)} · ${item.title}${item.ages ? ` (${item.ages})` : ""}`;
}

function VisitPicker({ form, set }: { form: FormState; set: (key: keyof FormState) => (value: string) => void }) {
  const site = usePublicSite();
  const classes = weeklyClasses(site.data?.classes ?? []);
  const picked = classes.find((item) => classLabel(item) === form.visit_class) ?? null;
  const dates = picked ? nextClassDates(picked.weekday, 12).filter((day) => meetsOn(picked, day)).slice(0, 6) : [];
  if (!classes.length) {
    return (
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Day you'd like to visit" hint="optional">
          <input type="date" min={localDateISO()} className={field} value={form.visit_date} onChange={(e) => set("visit_date")(e.target.value)} />
        </Field>
        <Field label="Best time of day" hint="optional">
          <input className={field} value={form.preferred_times} onChange={(e) => set("preferred_times")(e.target.value)} placeholder="e.g. after school" />
        </Field>
      </div>
    );
  }
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Class to visit">
        <select
          className={field}
          value={form.visit_class}
          onChange={(e) => {
            set("visit_class")(e.target.value);
            set("visit_date")("");
          }}
        >
          <option value="">Not sure yet, help me pick</option>
          {classes.map((item) => (
            <option key={item.id} value={classLabel(item)}>
              {classLabel(item)}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Date" hint={picked ? undefined : "pick a class first"}>
        <select disabled={!picked} className={`${field} disabled:opacity-50`} value={form.visit_date} onChange={(e) => set("visit_date")(e.target.value)}>
          <option value="">{picked ? "Any upcoming week" : "—"}</option>
          {dates.map((day) => (
            <option key={day} value={day}>
              {shortDate(day)}
            </option>
          ))}
        </select>
      </Field>
    </div>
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
          {kind === "rental"
            ? " to talk about open times and next steps."
            : form.interest === "Visit a class"
              ? " to confirm your visit."
              : " with answers and next steps."}
        </p>
      </div>
    );
  }

  const rental = kind === "rental";
  return (
    <form onSubmit={onSubmit} className="space-y-4 rounded-card border border-line bg-ink p-5 sm:p-6" noValidate={false}>
      {!rental ? (
        <fieldset>
          <legend className="mb-2 text-sm text-paper">I'm interested in</legend>
          <div className="flex flex-wrap gap-2">
            {VISIT_INTERESTS.map((choice) => (
              <label
                key={choice}
                className={
                  "inline-flex min-h-11 cursor-pointer items-center rounded-full border px-4 text-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-blue " +
                  (form.interest === choice ? "border-blue bg-blue text-ink" : "border-line text-mute hover:text-paper")
                }
              >
                <input
                  type="radio"
                  name={`interest-${kind}`}
                  value={choice}
                  checked={form.interest === choice}
                  onChange={() => set("interest")(choice)}
                  className="sr-only"
                />
                {choice}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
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
      ) : form.interest === "Visit a class" ? (
        <VisitPicker form={form} set={set} />
      ) : (
        <Field label="Best time to reach you" hint="optional">
          <input className={field} value={form.preferred_times} onChange={(e) => set("preferred_times")(e.target.value)} placeholder="e.g. weekday evenings" />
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
        {send.isPending ? "Sending…" : rental ? "Send rental request" : form.interest === "Visit a class" ? "Request a visit" : "Send"}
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

/* ---------------------------------------------------------- schedule page */

type DayEntry =
  | { type: "class" | "booked"; key: string; time: string; sort: string; title: string; detail: string }
  | { type: "event"; key: string; title: string; detail: string; url: string };

function monthKey(iso: string): string {
  return iso.slice(0, 7);
}

function shiftMonth(key: string, by: number): string {
  const [y, m] = key.split("-").map(Number);
  const date = new Date(y, m - 1 + by, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function monthTitle(key: string): string {
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

function entriesFor(day: string, schedule: PublicSchedule): DayEntry[] {
  const events: DayEntry[] = schedule.events
    .filter((event) => event.event_date === day)
    .map((event) => ({
      type: "event",
      key: `e${event.id}`,
      title: event.name,
      detail: [event.presenter, event.venue].filter(Boolean).join(" · "),
      url: event.info_url,
    }));
  const classes: DayEntry[] = schedule.classes
    .filter((item) => meetsOn(item, day) && !schedule.skips.some((skip) => skip.class_id === item.id && skip.day === day))
    .map((item) => ({
      type: "class",
      key: `c${item.id}`,
      time: clock(item.start_time),
      sort: item.start_time,
      title: item.title,
      detail: `${clock(item.start_time)} to ${clock(item.end_time)}${item.ages ? ` · ${item.ages}` : ""}`,
    }));
  const booked: DayEntry[] = schedule.studio
    .filter((block) => meetsOn(block, day))
    .map((block, index) => ({
      type: "booked",
      key: `b${index}-${block.start_time}`,
      time: clock(block.start_time),
      sort: block.start_time,
      title: "Studio booked",
      detail: `${clock(block.start_time)} to ${clock(block.end_time)}`,
    }));
  const timed = [...classes, ...booked].sort((a, b) => (a.type !== "event" && b.type !== "event" ? a.sort.localeCompare(b.sort) : 0));
  return [...events, ...timed];
}

const ENTRY_DOT: Record<DayEntry["type"], string> = { class: "bg-blue", booked: "bg-mute", event: "bg-gold" };
const ENTRY_CHIP: Record<DayEntry["type"], string> = {
  class: "bg-blue/15 text-paper",
  booked: "border border-line text-mute",
  event: "bg-gold/20 font-semibold text-paper",
};

export function SchedulePage() {
  const schedule = useQuery({ queryKey: ["public-schedule"], queryFn: () => getPublicSchedule(), staleTime: 5 * 60_000 });
  const today = localDateISO();
  const thisMonth = monthKey(today);
  const [month, setMonth] = useState(thisMonth);
  const data = schedule.data;
  const upcoming = (data?.events ?? []).filter((event) => event.event_date >= today);

  return (
    <PublicShell>
      <section className="border-b border-line/60">
        <div className="mx-auto max-w-6xl px-4 pt-14 pb-10 sm:px-8">
          <p className={kicker}>Schedule</p>
          <h1 className="mt-2 font-display text-5xl leading-none tracking-wide sm:text-6xl">What's happening at the dojo</h1>
          <p className="mt-4 max-w-2xl text-mute">
            Weekly classes, tournaments and team events. Want to come see a class?{" "}
            <Link to="/" hash="visit" className="text-blue underline">
              Book a visit
            </Link>
            .
          </p>
          <div className="mt-6 flex flex-wrap gap-4 text-sm">
            <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded-full bg-blue" />Class</span>
            <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded-full bg-gold" />Tournament or event</span>
            <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded-full bg-mute" />Studio booked</span>
          </div>
        </div>
      </section>

      <section aria-labelledby="month-title" className="mx-auto max-w-6xl px-4 py-10 sm:px-8">
        <div className="mb-5 flex items-center justify-between gap-3">
          <h2 id="month-title" className="font-display text-3xl tracking-wide sm:text-4xl" aria-live="polite">
            {monthTitle(month)}
          </h2>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setMonth((key) => shiftMonth(key, -1))}
              disabled={month <= shiftMonth(thisMonth, -1)}
              className="min-h-11 rounded-full border border-line px-4 text-sm disabled:opacity-40"
              aria-label="Previous month"
            >
              ←
            </button>
            {month !== thisMonth ? (
              <button type="button" onClick={() => setMonth(thisMonth)} className="min-h-11 rounded-full border border-line px-4 text-sm">
                Today
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setMonth((key) => shiftMonth(key, 1))}
              disabled={month >= shiftMonth(thisMonth, 12)}
              className="min-h-11 rounded-full border border-line px-4 text-sm disabled:opacity-40"
              aria-label="Next month"
            >
              →
            </button>
          </div>
        </div>
        {schedule.isError ? <p className="text-gold">{errText(schedule.error)}</p> : null}
        {data ? <MonthView month={month} today={today} schedule={data} /> : <p className="text-mute">Loading the calendar…</p>}
      </section>

      <section id="tournaments" className="scroll-mt-20 border-t border-line/60 bg-panel/40">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-8">
          <p className={kicker}>On the road</p>
          <h2 className={`${sectionTitle} mt-2`}>Tournaments and events</h2>
          <p className="mt-4 max-w-2xl text-mute">Every event on the team calendar. Follow the event link for divisions, rules and registration.</p>
          {upcoming.length ? <EventList events={upcoming} /> : <p className="mt-6 text-mute">{data ? "No upcoming events posted yet." : ""}</p>}
        </div>
      </section>
    </PublicShell>
  );
}

function MonthView({ month, today, schedule }: { month: string; today: string; schedule: PublicSchedule }) {
  const [y, m] = month.split("-").map(Number);
  const first = new Date(y, m - 1, 1);
  const daysInMonth = new Date(y, m, 0).getDate();
  const lead = first.getDay();
  const days = Array.from({ length: daysInMonth }, (_, index) => `${month}-${String(index + 1).padStart(2, "0")}`);
  const cells: Array<string | null> = [...Array.from({ length: lead }, () => null), ...days];
  while (cells.length % 7) cells.push(null);
  const agenda = days
    .filter((day) => day >= today || monthKey(today) !== month)
    .map((day) => ({ day, entries: entriesFor(day, schedule) }))
    .filter((row) => row.entries.length);

  return (
    <>
      {/* Phone: a day-by-day list. */}
      <ol className="space-y-3 md:hidden">
        {agenda.length ? (
          agenda.map(({ day, entries }) => (
            <li key={day} className={"rounded-card border bg-panel p-4 " + (day === today ? "border-blue" : "border-line")}>
              <p className="text-xs tracking-[0.16em] text-gold uppercase">
                {shortDate(day)}
                {day === today ? " · Today" : ""}
              </p>
              <ul className="mt-2 space-y-2">
                {entries.map((entry) => (
                  <li key={entry.key} className="flex gap-3">
                    <span aria-hidden="true" className={"mt-1.5 size-2.5 shrink-0 rounded-full " + ENTRY_DOT[entry.type]} />
                    <span>
                      <span className="block text-paper">{entry.title}</span>
                      {entry.detail ? <span className="block text-sm text-mute">{entry.detail}</span> : null}
                      {entry.type === "event" && entry.url ? (
                        <a href={entry.url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-sm text-blue underline">
                          Event info
                        </a>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
            </li>
          ))
        ) : (
          <li className="text-mute">Nothing else on the calendar this month.</li>
        )}
      </ol>

      {/* Tablet and up: the month grid. */}
      <div className="hidden overflow-hidden rounded-card border border-line md:block">
        <div className="grid grid-cols-7 border-b border-line bg-panel text-center text-xs tracking-[0.16em] text-mute uppercase">
          {WEEKDAYS.map((label) => (
            <div key={label} className="py-2">
              {label}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((day, index) => {
            if (!day) return <div key={`blank-${index}`} className="min-h-28 border-r border-b border-line/50 bg-ink/40" />;
            const entries = entriesFor(day, schedule);
            const past = day < today;
            return (
              <div
                key={day}
                className={
                  "min-h-28 border-r border-b border-line/50 p-1.5 " + (past ? "opacity-45" : "") + (day === today ? " bg-blue/10" : "")
                }
              >
                <p className={"mb-1 text-right text-xs tabular-nums " + (day === today ? "font-semibold text-blue" : "text-mute")}>
                  {Number(day.slice(8))}
                </p>
                <ul className="space-y-1">
                  {entries.map((entry) => (
                    <li
                      key={entry.key}
                      title={`${entry.title}${entry.detail ? ` · ${entry.detail}` : ""}`}
                      className={
                        "rounded px-1.5 py-1 text-xs leading-tight break-words " +
                        ENTRY_CHIP[entry.type]
                      }
                    >
                      {entry.type !== "event" ? (
                        <>
                          <span className={"block text-[0.7rem] " + (entry.type === "class" ? "text-blue" : "text-mute")}>{entry.time}</span>
                          {entry.title}
                        </>
                      ) : (
                        entry.title
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
