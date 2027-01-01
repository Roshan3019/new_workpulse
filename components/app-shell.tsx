"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CalendarDays, CheckSquare, List, Settings, UserRound } from "lucide-react";
import { cn } from "@/lib/cn";
import { S } from "@/lib/strings";
import { Avatar } from "./ui/avatar";
import { Button } from "./ui/button";
import { useWorkspaceContext } from "@/lib/data/workspace-context";
import { NotificationsBell } from "@/features/notifications/notifications-bell";

const navItems = [
  { href: "/today", label: S.nav.today, icon: CheckSquare },
  { href: "/calendar", label: S.nav.calendar, icon: CalendarDays },
  { href: "/tasks", label: S.nav.tasks, icon: List },
];
const memberItems = [
  { href: "/my-day", label: S.nav.myDay, icon: CheckSquare },
  { href: "/calendar", label: S.nav.myCalendar, icon: CalendarDays },
];

/**
 * Nav row: 40px, caption-size label, 8px gaps, 16px side padding. Active state carries an
 * icon + weight change, not colour alone.
 */
function NavRow({ href, label, icon: Icon, active }: { href: string; label: string; icon: typeof CheckSquare; active: boolean }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex items-center gap-4 rounded-card px-4 h-control text-body transition-colors duration-150",
        active ? "bg-primary-soft text-primary font-semibold" : "text-secondary hover:bg-bg hover:text-ink"
      )}
    >
      <Icon size={20} strokeWidth={1.8} aria-hidden="true" />
      {label}
    </Link>
  );
}

export function AppShell({ role, adminOnly = false, children }: { role: "admin" | "member"; adminOnly?: boolean; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const items = role === "admin" ? navItems : memberItems;
  const [profileOpen, setProfileOpen] = useState(false);
  const { state, signOut } = useWorkspaceContext();
  const me = state.status === "ready" ? state.data.people.find((p) => p.id === state.data.me.userId) : undefined;
  const meName = me?.name ?? "";
  const meColor = me?.color ?? "#2F5BEA";
  const meRoleLabel = state.status === "ready" && state.data.isAdmin ? S.common.admin : S.common.member;
  // Members can open admin-only screens by URL, but the screen is blocked here (RLS also limits the data).
  const blocked = adminOnly && state.status === "ready" && !state.data.isAdmin;
  useEffect(() => {
    if (blocked) router.replace("/my-day");
  }, [blocked, router]);

  return (
    <div className="relative z-10 min-h-screen">
      {/* Desktop sidebar — a floating layer: glass, 1px border, one soft shadow. */}
      <aside className="hidden md:flex fixed inset-y-0 left-0 z-20 w-60 flex-col border-r glass">
        <div className="flex items-center gap-4 px-4 h-16 border-b border-border">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-card bg-primary text-body font-semibold text-white">D</span>
          <div className="leading-tight">
            <div className="text-body font-semibold">{S.appName}</div>
            <div className="text-caption text-secondary">{S.studio}</div>
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto px-4 py-4 space-y-2" aria-label="Main">
          {items.map((item) => (
            <NavRow key={item.href} href={item.href} label={item.label} icon={item.icon} active={pathname.startsWith(item.href)} />
          ))}
        </nav>
        <div className="px-4 pb-4 pt-4 space-y-2 border-t border-border">
          <NavRow href="/people" label={S.nav.people} icon={UserRound} active={pathname.startsWith("/people")} />
          <NavRow href="/settings" label={S.nav.settings} icon={Settings} active={pathname.startsWith("/settings")} />
        </div>
        <div className="px-4 pb-4 border-t border-border pt-4">
          {/* Name column: min-w-0 + truncate so a long name never wraps to two lines (audit, shell High). */}
          <div className="flex items-center gap-4">
            <Avatar name={meName || "?"} color={meColor} size={32} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-caption font-medium text-ink">{meName}</div>
              <button className="min-h-10 text-caption text-secondary underline underline-offset-2 hover:text-ink max-md:min-h-12" onClick={() => signOut()}>{S.auth.signOut}</button>
            </div>
            <NotificationsBell placement="up" />
          </div>
        </div>
      </aside>

      {/* Mobile top bar — floating layer: glass, bottom border, soft shadow. */}
      <header className="md:hidden sticky top-0 z-20 flex items-center justify-between border-b glass px-4 h-16">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-card bg-primary text-body font-semibold text-white">D</span>
          <span className="text-body font-semibold">{S.appName}</span>
        </div>
        <div className="flex items-center gap-2">
          <NotificationsBell placement="down" />
          <Button variant="ghost" size="sm" onClick={() => setProfileOpen((v) => !v)} aria-expanded={profileOpen} className="h-control w-control px-2 max-md:min-h-12 max-md:w-12">
            <span aria-hidden="true"><Avatar name={meName || "?"} color={meColor} size={28} /></span>
            <span className="sr-only">{meName ? `${S.common.profileMenu}, ${meName}` : S.common.profileMenu}</span>
          </Button>
        </div>
      </header>
      {profileOpen && (
        <div className="md:hidden fixed inset-0 z-30" role="dialog" aria-modal="true" aria-label="Profile menu">
          <div className="absolute inset-0 bg-black/20" onClick={() => setProfileOpen(false)} />
          {/* Menu — floating layer: glass with the strong text area so rows stay readable. */}
          <div className="absolute right-4 top-16 w-64 rounded-panel border glass glass-text p-2">
            <div className="px-4 py-4">
              <div className="truncate text-body font-medium">{meName}</div>
              <div className="text-caption text-secondary">{meRoleLabel}</div>
            </div>
            <button onClick={() => { setProfileOpen(false); signOut(); }} className="flex w-full items-center gap-2 rounded-card px-4 h-control text-body text-ink hover:bg-bg">{S.auth.signOut}</button>
            <Link href="/people" onClick={() => setProfileOpen(false)} className="flex items-center gap-2 rounded-card px-4 h-control text-body text-ink hover:bg-bg"><UserRound size={18} aria-hidden="true" /> {S.nav.people}</Link>
            <Link href="/settings" onClick={() => setProfileOpen(false)} className="flex items-center gap-2 rounded-card px-4 h-control text-body text-ink hover:bg-bg"><Settings size={18} aria-hidden="true" /> {S.nav.settings}</Link>
            <Link href="/reminders" onClick={() => setProfileOpen(false)} className="flex items-center gap-2 rounded-card px-4 h-control text-body text-ink hover:bg-bg">{S.reminders.title}</Link>
          </div>
        </div>
      )}

      {/* Content — above the ambient light layer. */}
      <main className="md:pl-60 pb-24 md:pb-12">
        <div className="mx-auto max-w-6xl px-4 py-6 md:px-8 md:py-8">{blocked ? <p className="hint">{S.flows.adminOnlyRedirect}</p> : children}</div>
      </main>

      {/* Mobile bottom bar — floating layer: glass, top border, soft shadow. */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-20 border-t glass" aria-label="Main">
        <div className="grid grid-cols-3 h-16">
          {items.map((item) => {
            const active = pathname.startsWith(item.href);
            return (
              <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} className={cn("flex flex-col items-center justify-center gap-1 text-caption transition-colors duration-150", active ? "text-primary font-semibold" : "text-secondary")}>
                <item.icon size={22} strokeWidth={1.8} aria-hidden="true" />
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
