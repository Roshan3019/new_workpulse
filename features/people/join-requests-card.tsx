"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { S } from "@/lib/strings";
import { useWorkspace } from "@/lib/data/workspace-context";
import { decideJoinRequest, loadJoinRequests, type JoinRequestRow } from "@/lib/data/mutations";

/** Admin review of people who asked to join with the studio code. Reloads when realtime reports a change. */
export function JoinRequestsCard() {
  const { supabase, studioId, teams, revision, refresh } = useWorkspace();
  const [rows, setRows] = useState<JoinRequestRow[]>([]);
  const [roles, setRoles] = useState<Record<string, "member" | "admin">>({});
  const [teamPick, setTeamPick] = useState<Record<string, string[]>>({});
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    loadJoinRequests(supabase, studioId)
      .then((data) => active && setRows(data))
      .catch((err) => active && setError(err instanceof Error ? err.message : "Could not load join requests."));
    return () => { active = false; };
  }, [supabase, studioId, revision]);

  async function decide(row: JoinRequestRow, decision: "approve" | "reject") {
    setError(null);
    setBusyId(row.id);
    try {
      await decideJoinRequest(supabase, row.id, decision, roles[row.id] ?? "member", teamPick[row.id] ?? []);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the decision.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="card p-5 mt-4" aria-labelledby="join-requests-title">
      <h2 id="join-requests-title" className="font-semibold">{S.flows.joinRequests}</h2>
      {error && <p role="alert" className="mt-2 text-sm text-overdue-fg">{error}</p>}
      {rows.length === 0 && <p className="hint mt-2">{S.flows.noJoinRequests}</p>}
      <ul className="mt-3 space-y-3">
        {rows.map((r) => (
          <li key={r.id} className="rounded-card border border-border p-3 space-y-3">
            <div>
              <div className="text-sm font-medium">{r.display_name || r.email}</div>
              <div className="hint truncate">{r.email}</div>
              {r.message && <div className="mt-1 text-sm">{S.flows.joinMessage}: {r.message}</div>}
            </div>
            <div className="flex flex-wrap gap-2" role="group" aria-label={S.flows.joinRoleLabel}>
              {(["member", "admin"] as const).map((role) => (
                <button
                  key={role}
                  type="button"
                  aria-pressed={(roles[r.id] ?? "member") === role}
                  onClick={() => setRoles({ ...roles, [r.id]: role })}
                  className={`h-9 px-3 rounded-card border text-sm ${(roles[r.id] ?? "member") === role ? "border-primary bg-primary-soft text-primary" : "border-border text-secondary"}`}
                >
                  {role === "member" ? S.people.member : S.people.admin}
                </button>
              ))}
            </div>
            {teams.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {teams.map((t) => {
                  const picked = (teamPick[r.id] ?? []).includes(t.id);
                  return (
                    <label key={t.id} className="inline-flex items-center gap-2 rounded-card border border-border px-3 h-9 text-sm">
                      <input
                        type="checkbox"
                        checked={picked}
                        onChange={(e) => {
                          const cur = teamPick[r.id] ?? [];
                          setTeamPick({ ...teamPick, [r.id]: e.target.checked ? [...cur, t.id] : cur.filter((x) => x !== t.id) });
                        }}
                      />
                      {t.name}
                    </label>
                  );
                })}
              </div>
            )}
            <div className="flex gap-2">
              <Button size="sm" disabled={busyId === r.id} onClick={() => decide(r, "approve")}>{S.flows.joinApprove}</Button>
              <Button size="sm" variant="secondary" disabled={busyId === r.id} onClick={() => decide(r, "reject")}>{S.flows.joinReject}</Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
