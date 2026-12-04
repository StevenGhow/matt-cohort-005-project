// PROTOTYPE — throwaway. Three structurally different notification bell UIs
// for the wayfinder ticket "鈴鐺與 Notification 列表 UI（桌面與手機）".
// Mounted from app/routes/layout.app.tsx, switched with ?variant=A|B|C.
// All data is in-memory mock data; nothing is persisted.
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";
import {
  Bell,
  BookOpen,
  CheckCheck,
  CircleCheck,
  CircleX,
  X,
} from "lucide-react";
import { cn } from "~/lib/utils";

// ─── Mock model (mirrors the decided storage model) ───

type MockNotification = {
  id: number;
  type: "new_course" | "refund_approved" | "refund_declined";
  courseTitle: string;
  courseSlug: string;
  amountCents?: number;
  decisionNote?: string;
  readAt: number | null;
  createdAt: number;
};

const MIN = 60_000;
const now = Date.now();

const SEED: MockNotification[] = [
  {
    id: 1,
    type: "refund_approved",
    courseTitle: "Introduction to TypeScript",
    courseSlug: "introduction-to-typescript",
    amountCents: 4900,
    decisionNote: "Sorry it wasn't a fit — hope to see you again.",
    readAt: null,
    createdAt: now - 5 * MIN,
  },
  {
    id: 2,
    type: "new_course",
    courseTitle: "Shipping with Docker and Kubernetes",
    courseSlug: "shipping-with-docker-and-kubernetes",
    readAt: null,
    createdAt: now - 120 * MIN,
  },
  {
    id: 3,
    type: "refund_declined",
    courseTitle: "Design Systems with Tailwind",
    courseSlug: "design-systems-with-tailwind",
    decisionNote:
      "You've watched past the Watch Limit for this course, so it can't be refunded.",
    readAt: now - 2 * 24 * 60 * MIN,
    createdAt: now - 2 * 24 * 60 * MIN,
  },
  {
    id: 4,
    type: "new_course",
    courseTitle: "Practical Data Visualisation",
    courseSlug: "practical-data-visualisation",
    readAt: now,
    createdAt: now - 10 * 24 * 60 * MIN,
  },
  {
    id: 5,
    type: "new_course",
    courseTitle: "Building REST APIs with Node.js",
    courseSlug: "building-rest-apis-with-nodejs",
    readAt: now,
    createdAt: now - 40 * 24 * 60 * MIN,
  },
];

let nextId = 100;

function useMockNotifications() {
  const [items, setItems] = useState<MockNotification[]>(SEED);
  const unread = items.filter((n) => n.readAt === null).length;
  return {
    items,
    unread,
    markRead: (id: number) =>
      setItems((xs) =>
        xs.map((n) => (n.id === id && !n.readAt ? { ...n, readAt: Date.now() } : n))
      ),
    markAllRead: () =>
      setItems((xs) => xs.map((n) => (n.readAt ? n : { ...n, readAt: Date.now() }))),
    addNew: (count = 1) => {
      const fresh: MockNotification[] = Array.from({ length: count }, () => ({
        id: nextId++,
        type: "new_course",
        courseTitle: "Advanced React Patterns",
        courseSlug: "introduction-to-typescript",
        readAt: null,
        createdAt: Date.now(),
      }));
      setItems((xs) => [...fresh, ...xs]);
      return fresh[0];
    },
    clear: () => setItems([]),
  };
}

type Store = ReturnType<typeof useMockNotifications>;

function badgeText(n: number) {
  return n > 99 ? "99+" : String(n);
}

function ago(t: number) {
  const m = Math.round((Date.now() - t) / MIN);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

function headline(n: MockNotification) {
  switch (n.type) {
    case "new_course":
      return `New course: ${n.courseTitle}`;
    case "refund_approved":
      return `Refund approved for ${n.courseTitle}`;
    case "refund_declined":
      return `Refund declined for ${n.courseTitle}`;
  }
}

function detail(n: MockNotification) {
  switch (n.type) {
    case "new_course":
      return "Just published — take a look.";
    case "refund_approved":
      return `$${((n.amountCents ?? 0) / 100).toFixed(2)} is on its way back to you. Your Enrollment has ended.${
        n.decisionNote ? ` “${n.decisionNote}”` : ""
      }`;
    case "refund_declined":
      return `“${n.decisionNote}” You can raise a new Refund Request.`;
  }
}

function TypeIcon({ type }: { type: MockNotification["type"] }) {
  if (type === "new_course") return <BookOpen className="size-4 text-blue-500" />;
  if (type === "refund_approved")
    return <CircleCheck className="size-4 text-green-600" />;
  return <CircleX className="size-4 text-red-500" />;
}

// Closes when clicking anywhere not marked data-bell-area.
function useClickOutside(onOut: () => void) {
  useEffect(() => {
    function h(e: MouseEvent) {
      if (!(e.target as HTMLElement).closest("[data-bell-area]")) onOut();
    }
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  });
}

function useOpenItem(store: Store, close: () => void) {
  const navigate = useNavigate();
  return (n: MockNotification) => {
    store.markRead(n.id);
    close();
    navigate(`/courses/${n.courseSlug}`);
  };
}

// ─── Shell props shared by every variant ───

export type SidebarSlots = {
  headerSlot?: React.ReactNode;
  navSlot?: React.ReactNode;
};

type ShellProps = {
  renderSidebar: (slots: SidebarSlots) => React.ReactNode;
  children: React.ReactNode;
  devControls: (store: Store, toastOnNew: boolean) => React.ReactNode;
};

// ═══ Variant A — Bell in sidebar header, compact popover; mobile = full-screen page; no toast ═══

function VariantA({ renderSidebar, children, devControls }: ShellProps) {
  const store = useMockNotifications();
  const [open, setOpen] = useState(false);
  useClickOutside(() => setOpen(false));
  const openItem = useOpenItem(store, () => setOpen(false));

  const bell = (
    <button
      data-bell-area
      onClick={() => setOpen((o) => !o)}
      className="relative rounded-md p-1.5 text-sidebar-foreground/70 hover:bg-sidebar-accent"
      aria-label="Notifications"
    >
      <Bell className="size-5" />
      {store.unread > 0 && (
        <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-red-500 ring-2 ring-sidebar" />
      )}
    </button>
  );

  const list = (
    <ul className="divide-y">
      {store.items.map((n) => (
        <li key={n.id}>
          <button
            onClick={() => openItem(n)}
            className={cn(
              "flex w-full gap-3 px-4 py-3 text-left hover:bg-muted",
              !n.readAt && "bg-blue-50 dark:bg-blue-950/30"
            )}
          >
            <TypeIcon type={n.type} />
            <div className="min-w-0 flex-1">
              <div className={cn("text-sm", !n.readAt && "font-semibold")}>
                {headline(n)}
              </div>
              <div className="text-xs text-muted-foreground">{ago(n.createdAt)}</div>
            </div>
          </button>
        </li>
      ))}
      {store.items.length === 0 && (
        <li className="px-4 py-10 text-center text-sm text-muted-foreground">
          You're all caught up.
        </li>
      )}
    </ul>
  );

  const header = (
    <div className="flex items-center justify-between border-b px-4 py-3">
      <span className="font-semibold">
        Notifications {store.unread > 0 && `(${badgeText(store.unread)})`}
      </span>
      <button
        onClick={store.markAllRead}
        className="text-xs text-primary hover:underline disabled:opacity-40"
        disabled={store.unread === 0}
      >
        Mark all as read
      </button>
    </div>
  );

  return (
    <div className="flex h-screen flex-col overflow-hidden md:flex-row">
      <div className="hidden md:flex">{renderSidebar({ headerSlot: bell })}</div>
      {/* mobile top bar */}
      <div className="flex h-12 items-center justify-between border-b bg-sidebar px-4 md:hidden">
        <Link to="/" className="font-bold">Cadence</Link>
        {bell}
      </div>
      <main className="flex-1 overflow-y-auto">{children}</main>

      {open && (
        <>
          {/* desktop popover, next to the sidebar */}
          <div data-bell-area className="fixed left-52 top-12 z-50 hidden max-h-[70vh] w-96 overflow-y-auto rounded-lg border bg-popover shadow-xl md:block">
            {header}
            {list}
          </div>
          {/* mobile full-screen page */}
          <div data-bell-area className="fixed inset-0 z-50 flex flex-col bg-background md:hidden">
            <div className="flex items-center gap-2 border-b px-2 py-2">
              <button onClick={() => setOpen(false)} className="p-2">
                <X className="size-5" />
              </button>
              <div className="flex-1">{header}</div>
            </div>
            <div className="flex-1 overflow-y-auto">{list}</div>
          </div>
        </>
      )}
      {devControls(store, false)}
    </div>
  );
}

// ═══ Variant B — Top app bar with bell + numeric badge, dropdown w/ Unread tab; mobile = bottom sheet; toast ═══

function VariantB({ renderSidebar, children, devControls }: ShellProps) {
  const store = useMockNotifications();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"all" | "unread">("all");
  useClickOutside(() => setOpen(false));
  const openItem = useOpenItem(store, () => setOpen(false));
  const shown = tab === "all" ? store.items : store.items.filter((n) => !n.readAt);

  const panel = (
    <>
      <div className="flex items-center gap-1 border-b px-3 py-2">
        {(["all", "unread"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={cn(
              "rounded-full px-3 py-1 text-sm capitalize",
              tab === t ? "bg-primary text-primary-foreground" : "hover:bg-muted"
            )}
          >
            {t}
          </button>
        ))}
        <button
          onClick={store.markAllRead}
          title="Mark all as read"
          className="ml-auto rounded-md p-1.5 text-muted-foreground hover:bg-muted"
        >
          <CheckCheck className="size-4" />
        </button>
      </div>
      <div className="overflow-y-auto">
        {shown.map((n) => (
          <button
            key={n.id}
            onClick={() => openItem(n)}
            className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-muted"
          >
            <span
              className={cn(
                "mt-1.5 size-2 shrink-0 rounded-full",
                n.readAt ? "bg-transparent" : "bg-blue-500"
              )}
            />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium">{headline(n)}</div>
              <div className="line-clamp-2 text-xs text-muted-foreground">{detail(n)}</div>
              <div className="mt-1 text-[11px] text-muted-foreground">{ago(n.createdAt)}</div>
            </div>
          </button>
        ))}
        {shown.length === 0 && (
          <div className="flex flex-col items-center gap-2 px-4 py-12 text-sm text-muted-foreground">
            <Bell className="size-8 opacity-30" />
            {tab === "unread" ? "No unread notifications." : "No notifications yet."}
          </div>
        )}
      </div>
    </>
  );

  return (
    <div className="flex h-screen overflow-hidden">
      <div className="hidden md:flex">{renderSidebar({})}</div>
      <div className="flex min-w-0 flex-1 flex-col">
        <header
          data-bell-area
          className="relative flex h-14 shrink-0 items-center justify-between border-b px-4"
        >
          <Link to="/" className="font-bold md:invisible">Cadence</Link>
          <button
            onClick={() => setOpen((o) => !o)}
            className="relative rounded-full p-2 hover:bg-muted"
            aria-label="Notifications"
          >
            <Bell className="size-5" />
            {store.unread > 0 && (
              <span className="absolute -right-1 top-0 min-w-5 rounded-full bg-red-500 px-1 text-center text-[11px] font-bold leading-5 text-white">
                {badgeText(store.unread)}
              </span>
            )}
          </button>
          {open && (
            <>
              <div className="absolute right-4 top-12 z-50 hidden max-h-[70vh] w-[26rem] flex-col overflow-hidden rounded-lg border bg-popover shadow-xl md:flex">
                {panel}
              </div>
              <div className="fixed inset-0 z-40 bg-black/40 md:hidden" onClick={() => setOpen(false)} />
              <div className="fixed inset-x-0 bottom-0 z-50 flex max-h-[75vh] flex-col rounded-t-2xl border-t bg-popover shadow-2xl md:hidden">
                <div className="mx-auto my-2 h-1 w-10 rounded-full bg-muted-foreground/30" />
                {panel}
              </div>
            </>
          )}
        </header>
        <main className="flex-1 overflow-y-auto">{children}</main>
      </div>
      {devControls(store, true)}
    </div>
  );
}

// ═══ Variant C — "Notifications" sidebar nav item, right slide-over grouped by day with full cards; mobile = bottom tab bar ═══

function VariantC({ renderSidebar, children, devControls }: ShellProps) {
  const store = useMockNotifications();
  const [open, setOpen] = useState(false);
  const openItem = useOpenItem(store, () => setOpen(false));

  const groups: { label: string; items: MockNotification[] }[] = [
    { label: "Today", items: [] },
    { label: "This week", items: [] },
    { label: "Earlier", items: [] },
  ];
  for (const n of store.items) {
    const days = (Date.now() - n.createdAt) / (24 * 60 * MIN);
    groups[days < 1 ? 0 : days < 7 ? 1 : 2].items.push(n);
  }

  const navItem = (
    <button
      onClick={() => setOpen(true)}
      className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
    >
      <Bell className="size-4" />
      Notifications
      {store.unread > 0 && (
        <span className="ml-auto rounded-full bg-primary px-2 text-xs leading-5 text-primary-foreground">
          {badgeText(store.unread)}
        </span>
      )}
    </button>
  );

  return (
    <div className="flex h-screen flex-col overflow-hidden md:flex-row">
      <div className="hidden md:flex">{renderSidebar({ navSlot: navItem })}</div>
      <main className="flex-1 overflow-y-auto pb-16 md:pb-0">{children}</main>

      {/* mobile bottom tab bar */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex h-14 border-t bg-sidebar md:hidden">
        <Link to="/courses" className="flex flex-1 flex-col items-center justify-center text-[11px]">
          <BookOpen className="size-5" />
          Courses
        </Link>
        <button onClick={() => setOpen(true)} className="relative flex flex-1 flex-col items-center justify-center text-[11px]">
          <Bell className="size-5" />
          Notifications
          {store.unread > 0 && (
            <span className="absolute left-1/2 top-1 ml-2 rounded-full bg-red-500 px-1.5 text-[10px] leading-4 text-white">
              {badgeText(store.unread)}
            </span>
          )}
        </button>
      </nav>

      {open && (
        <>
          <div className="fixed inset-0 z-40 bg-black/40" onClick={() => setOpen(false)} />
          <aside className="fixed inset-y-0 right-0 z-50 flex w-full flex-col bg-background shadow-2xl md:w-[28rem]">
            <div className="flex items-center justify-between border-b px-5 py-4">
              <h2 className="text-lg font-semibold">Notifications</h2>
              <div className="flex items-center gap-2">
                <button
                  onClick={store.markAllRead}
                  disabled={store.unread === 0}
                  className="rounded-md border px-2 py-1 text-xs disabled:opacity-40"
                >
                  Mark all as read
                </button>
                <button onClick={() => setOpen(false)} className="p-1">
                  <X className="size-5" />
                </button>
              </div>
            </div>
            <div className="flex-1 space-y-6 overflow-y-auto p-5">
              {groups
                .filter((g) => g.items.length > 0)
                .map((g) => (
                  <section key={g.label}>
                    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      {g.label}
                    </h3>
                    <div className="space-y-2">
                      {g.items.map((n) => (
                        <button
                          key={n.id}
                          onClick={() => openItem(n)}
                          className={cn(
                            "block w-full rounded-lg border p-4 text-left hover:border-primary",
                            !n.readAt && "border-l-4 border-l-primary"
                          )}
                        >
                          <div className="flex items-center gap-2">
                            <TypeIcon type={n.type} />
                            <span className="text-sm font-semibold">{headline(n)}</span>
                          </div>
                          <p className="mt-1 text-sm text-muted-foreground">{detail(n)}</p>
                          <div className="mt-2 text-xs text-muted-foreground">{ago(n.createdAt)}</div>
                        </button>
                      ))}
                    </div>
                  </section>
                ))}
              {store.items.length === 0 && (
                <div className="py-20 text-center text-sm text-muted-foreground">
                  Nothing here yet. We'll let you know when a new course lands or a
                  Refund Request is decided.
                </div>
              )}
            </div>
          </aside>
        </>
      )}
      {devControls(store, true)}
    </div>
  );
}

// ─── Switch ───

export const BELL_VARIANTS = [
  { key: "A", name: "Sidebar bell + popover, no toast" },
  { key: "B", name: "Top bar + dropdown / bottom sheet, toast" },
  { key: "C", name: "Nav item + slide-over / tab bar, toast" },
];

export function NotificationBellPrototype({
  variant,
  ...props
}: Omit<ShellProps, "devControls"> & {
  variant: string;
  switcher: (extra: React.ReactNode) => React.ReactNode;
}) {
  const { switcher, ...shell } = props;
  const devControls = (store: Store, toastOnNew: boolean) =>
    switcher(
      <span className="ml-2 flex items-center gap-1 border-l border-white/30 pl-2">
        <span className="font-mono">unread={store.unread}</span>
        <button
          className="rounded bg-white/15 px-1.5 py-0.5 hover:bg-white/30"
          onClick={() => {
            const n = store.addNew(1);
            if (toastOnNew)
              toast(headline(n), {
                description: "Simulated poll found a new Notification",
                action: { label: "View", onClick: () => {} },
              });
          }}
        >
          +1 poll
        </button>
        <button className="rounded bg-white/15 px-1.5 py-0.5 hover:bg-white/30" onClick={() => store.addNew(120)}>
          +120
        </button>
        <button className="rounded bg-white/15 px-1.5 py-0.5 hover:bg-white/30" onClick={store.clear}>
          empty
        </button>
      </span>
    );
  const V = variant === "B" ? VariantB : variant === "C" ? VariantC : VariantA;
  return <V key={variant} {...shell} devControls={devControls} />;
}
