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
    <div className="min-h-screen bg-bg">
      {/* Desktop sidebar */}
      <aside className="hidden md:flex fixed inset-y-0 left-0 w-60 flex-col border-r border-border bg-surface">
        <div className="flex items-center gap-3 px-5 h-16 border-b border-border">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-card bg-primary text-white font-semibold">D</span>
          <div className="leading-tight">
            <div className="font-semibold">{S.appName}</div>
            <div className="text-[13px] text-secondary">{S.studio}</div>
          </div>
        </div>
        <nav className="flex-1 px-3 py-4 space-y-1" aria-label="Main">
          {items.map((item) => {
            const active = pathname.startsWith(item.href);
            return (
              <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} className={cn("flex items-center gap-3 rounded-card px-3 h-11 text-sm font-medium", active ? "bg-primary-soft text-primary" : "text-secondary hover:bg-bg hover:text-ink")}>
                <item.icon size={20} strokeWidth={1.8} />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="px-3 pb-4 space-y-1 border-t border-border pt-3">
          <Link href="/people" className="flex items-center gap-3 rounded-card px-3 h-11 text-sm font-medium text-secondary hover:bg-bg hover:text-ink">
            <UserRound size={20} strokeWidth={1.8} /> {S.nav.people}
          </Link>
          <Link href="/settings" className="flex items-center gap-3 rounded-card px-3 h-11 text-sm font-medium text-secondary hover:bg-bg hover:text-ink">
            <Settings size={20} strokeWidth={1.8} /> {S.nav.settings}
          </Link>
        </div>
        <div className="px-3 pb-4">
          <div className="flex items-center gap-3 rounded-card px-3 py-2">
            <Avatar name={meName || "?"} color={meColor} size={32} />
            <div className="leading-tight min-w-0 flex-1">
              <div className="text-sm font-medium">{meName}</div>
              <button className="text-[13px] text-secondary underline" onClick={() => signOut()}>{S.auth.signOut}</button>
            </div>
            <NotificationsBell placement="up" />
          </div>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="md:hidden sticky top-0 z-20 flex items-center justify-between border-b border-border bg-surface px-4 h-14">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-card bg-primary text-white text-sm font-semibold">D</span>
          <span className="font-semibold">{S.appName}</span>
        </div>
        <div className="flex items-center gap-1">
          <NotificationsBell placement="down" />
          <Button variant="ghost" size="sm" onClick={() => setProfileOpen((v) => !v)} aria-expanded={profileOpen}>
            <span aria-hidden="true"><Avatar name={meName || "?"} color={meColor} size={28} /></span>
            <span className="sr-only">{meName ? `${S.common.profileMenu}, ${meName}` : S.common.profileMenu}</span>
          </Button>
        </div>
      </header>
      {profileOpen && (
        <div className="md:hidden fixed inset-0 z-30" role="dialog" aria-modal="true" aria-label="Profile menu">
          <div className="absolute inset-0 bg-black/20" onClick={() => setProfileOpen(false)} />
          <div className="absolute right-3 top-16 w-56 card p-2">
            <div className="px-3 py-2 text-sm">
              <div className="font-medium">{meName}</div>
              <div className="text-[13px] text-secondary">{meRoleLabel}</div>
            </div>
            <button onClick={() => { setProfileOpen(false); signOut(); }} className="flex w-full items-center gap-2 rounded-card px-3 h-11 text-sm text-ink hover:bg-bg">{S.auth.signOut}</button>
            <Link href="/people" onClick={() => setProfileOpen(false)} className="flex items-center gap-2 rounded-card px-3 h-11 text-sm text-ink hover:bg-bg"><UserRound size={18} /> {S.nav.people}</Link>
            <Link href="/settings" onClick={() => setProfileOpen(false)} className="flex items-center gap-2 rounded-card px-3 h-11 text-sm text-ink hover:bg-bg"><Settings size={18} /> {S.nav.settings}</Link>
            <Link href="/reminders" onClick={() => setProfileOpen(false)} className="flex items-center gap-2 rounded-card px-3 h-11 text-sm text-ink hover:bg-bg">{S.reminders.title}</Link>
          </div>
        </div>
      )}

      {/* Content */}
      <main className="md:pl-60 pb-20 md:pb-8">
        <div className="mx-auto max-w-6xl px-4 py-6 md:px-8 md:py-8">{blocked ? <p className="hint">{S.flows.adminOnlyRedirect}</p> : children}</div>
      </main>

      {/* Mobile bottom bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-20 border-t border-border bg-surface" aria-label="Main">
        <div className="grid grid-cols-3 h-16">
          {items.map((item) => {
            const active = pathname.startsWith(item.href);
            return (
              <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} className={cn("flex flex-col items-center justify-center gap-1 text-[13px]", active ? "text-primary" : "text-secondary")}>
                <item.icon size={22} strokeWidth={1.8} />
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
