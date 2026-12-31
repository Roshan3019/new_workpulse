"use client";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Onboarding } from "@/features/onboarding/onboarding";
import { S } from "@/lib/strings";
import { useWorkspaceContext } from "@/lib/data/workspace-context";

const PUBLIC_PATHS = ["/login"];

/** Renders the app only for a signed-in user with an active studio membership. */
export function WorkspaceGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { state, refresh } = useWorkspaceContext();
  const isPublic = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  // Anyone signed in (including users who still need onboarding) leaves /login.
  // Onboarding is not a public page, so it renders at /today.
  const signedIn = state.status === "ready" || state.status === "needs_onboarding" || state.status === "error";

  useEffect(() => {
    if (state.status === "signed_out" && !isPublic) router.replace("/login");
    if (signedIn && isPublic) router.replace("/today");
  }, [state.status, signedIn, isPublic, router]);

  if (isPublic && !signedIn) return <>{children}</>;

  if (state.status === "config_missing") return <Message text={S.auth.configMissing} />;
  if (state.status === "loading" || state.status === "signed_out") return <Message text={S.auth.loading} />;
  if (state.status === "needs_onboarding") return <Onboarding session={state.session} />;
  if (state.status === "error") {
    return (
      <Message title={S.auth.errorTitle} text={state.message}>
        <Button className="mt-4" variant="secondary" onClick={() => refresh()}>{S.auth.retry}</Button>
      </Message>
    );
  }
  return <>{children}</>;
}

/** Full-page status: loading (polite live region) or error (assertive alert). */
function Message({ text, title, children }: { text: string; title?: string; children?: React.ReactNode }) {
  const isError = Boolean(title);
  return (
    <main className="flex min-h-screen items-center justify-center bg-bg px-4">
      <div role={isError ? "alert" : "status"} className="card max-w-md p-6 text-center">
        {title && <h1 className="font-semibold text-overdue-fg">{title}</h1>}
        <p className={title ? "mt-2 text-sm text-secondary" : "text-sm text-secondary"}>{text}</p>
        {children}
      </div>
    </main>
  );
}
