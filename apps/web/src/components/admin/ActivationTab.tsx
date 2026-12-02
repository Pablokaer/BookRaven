import { TrendingUp } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { getActivation, type ActivationCohort, type ActivationPlatform } from "../../lib/admin";
import { shortDate } from "../../lib/bookStats";
import { timeAgo } from "../../lib/format";
import { useApi } from "../../lib/useApi";
import { EmptyState } from "../books/BookBrowser";

/** The funnel's steps, in order; `tracked` ones come from the apps' events (since tracking began). */
const STEPS: { key: keyof ActivationCohort; label: string; tracked?: boolean }[] = [
  { key: "returned", label: "Came back after day 1" },
  { key: "sawEmpty", label: "Saw the empty library", tracked: true },
  { key: "openedPicker", label: "Opened the file picker", tracked: true },
  { key: "pickedFile", label: "Chose files (picker, drop, import)", tracked: true },
  { key: "uploadFailed", label: "An upload failed", tracked: true },
  { key: "uploaded", label: "Uploaded a book" },
  { key: "addedOnly", label: "Only added (links, Public Library)" },
  { key: "openedBook", label: "Opened a book" },
  { key: "read10Min", label: "Read 10+ minutes" },
];

/** What each failure reason means, for administrators. */
export const FAILURE_REASONS: Record<string, string> = {
  unsupported_type: "File type not supported (refused before sending)",
  too_large: "File too large (refused before sending)",
  unsupported_format: "Server could not read it (or DRM)",
  file_too_large: "File too large (server)",
  quota_exceeded: "Storage limit reached",
  infected: "Virus check refused it",
  scanner_unavailable: "Virus check unavailable",
  blocked_content: "Blocked file",
  network: "Network error",
};

const LAST_STEP: Record<string, string> = {
  upload_opened: "Opened the picker",
  upload_cancelled: "Closed the picker without a file",
  upload_picked: "Chose files",
  upload_failed: "Upload failed",
};

const PLATFORMS: { id: ActivationPlatform; label: string }[] = [
  { id: "all", label: "All" },
  { id: "web", label: "Web" },
  { id: "android", label: "Android app" },
];

/** A cohort's week: its Monday in UTC (the browser's time zone would show the Sunday west of UTC). */
const weekDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

const pct = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}%` : "–");

/** Admin → Activation: where new accounts stop between signing up and their first book. */
export function ActivationTab() {
  const [platform, setPlatform] = useState<ActivationPlatform>("all");
  const { data, error, reload } = useApi(() => getActivation(platform), [platform]);

  if (error && !data) {
    return (
      <EmptyState icon={<TrendingUp />} title="Could not load activation">
        <button className="btn-ghost mt-2" onClick={reload}>
          Try again
        </button>
      </EmptyState>
    );
  }
  if (!data) return <div className="h-40 animate-pulse rounded-2xl bg-elevated/50" />;

  const since = data.trackingSince;
  return (
    <div className="space-y-8">
      <section>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="mr-auto text-lg font-semibold">New accounts by sign-up week</h2>
          {PLATFORMS.map((p) => (
            <button key={p.id} className={`pill ${platform === p.id ? "pill-on" : ""}`} aria-pressed={platform === p.id} onClick={() => setPlatform(p.id)}>
              {p.label}
            </button>
          ))}
        </div>
        <p className="mb-3 text-xs text-muted">
          Each column is the share of that week’s accounts that reached the step, at any time since. Steps marked * come from the apps’ events,{" "}
          {since ? `recorded since ${shortDate(since)}` : "not recorded yet"}; a platform filter counts the accounts whose first event came from it. Books
          deleted since, and deleted accounts, are not counted.
        </p>
        {data.cohorts.length === 0 ? (
          <p className="text-sm text-muted">No accounts signed up in these weeks.</p>
        ) : (
          <div className="surface overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line/70 text-left text-xs text-muted">
                  <th scope="col" className="px-3 py-2 font-normal">
                    Week
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-normal">
                    Accounts
                  </th>
                  {STEPS.map((s) => (
                    <th key={s.key} scope="col" className="px-3 py-2 text-right font-normal">
                      {s.label}
                      {s.tracked ? " *" : ""}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line/50">
                {data.cohorts.map((c) => (
                  <tr key={c.week}>
                    <th scope="row" className="whitespace-nowrap px-3 py-2 text-left font-medium">
                      {weekDate(c.week)}
                    </th>
                    <td className="px-3 py-2 text-right tabular-nums">{c.accounts}</td>
                    {STEPS.map((s) => {
                      const n = c[s.key] as number;
                      return (
                        <td key={s.key} className="whitespace-nowrap px-3 py-2 text-right tabular-nums" title={`${n} of ${c.accounts}`}>
                          {pct(n, c.accounts)} <span className="text-xs text-muted">({n})</span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Last 30 days by platform</h2>
        {data.platforms.length === 0 ? (
          <p className="text-sm text-muted">No events in the last 30 days.</p>
        ) : (
          <div className="surface overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line/70 text-left text-xs text-muted">
                  {["Platform", "Saw the empty library", "Opened the picker", "Closed it without a file", "Chose files", "An upload failed"].map((h, i) => (
                    <th key={h} scope="col" className={`px-3 py-2 font-normal ${i ? "text-right" : ""}`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line/50">
                {data.platforms.map((p) => (
                  <tr key={p.platform}>
                    <th scope="row" className="px-3 py-2 text-left font-medium">
                      {p.platform === "android" ? "Android app" : "Web"}
                    </th>
                    {[p.sawEmpty, p.openedPicker, p.cancelledPicker, p.pickedFile, p.uploadFailed].map((n, i) => (
                      <td key={i} className="px-3 py-2 text-right tabular-nums">
                        {n}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-2 text-xs text-muted">Accounts, not clicks. “Closed it without a file” is only reported by browsers that support it.</p>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Why uploads failed (last 30 days)</h2>
        {data.failures.length === 0 ? (
          <p className="text-sm text-muted">No failed uploads.</p>
        ) : (
          <div className="surface divide-y divide-line/70">
            {data.failures.map((f) => (
              <div key={`${f.platform}-${f.reason}`} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{FAILURE_REASONS[f.reason] ?? f.reason}</div>
                  <div className="text-xs text-muted">{f.platform === "android" ? "Android app" : "Web"}</div>
                </div>
                <div className="tabular-nums">
                  {f.accounts} {f.accounts === 1 ? "account" : "accounts"} <span className="text-xs text-muted">· {f.events} times</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-1 text-lg font-semibold">Stuck before their first upload</h2>
        <p className="mb-3 text-xs text-muted">Accounts of the last 30 days that tried to upload and have no book of their own yet, with the last thing they did.</p>
        {data.stuck.length === 0 ? (
          <p className="text-sm text-muted">Nobody is stuck.</p>
        ) : (
          <div className="surface divide-y divide-line/70">
            {data.stuck.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <Link to={`/admin/users/${encodeURIComponent(s.id)}`} className="font-medium hover:underline">
                    {s.name || s.email}
                  </Link>
                  <div className="truncate text-xs text-muted">
                    {s.email} · signed up {shortDate(s.createdAt)} · {s.platform === "android" ? "Android app" : "Web"}
                  </div>
                </div>
                <div className="text-right">
                  <div>
                    {LAST_STEP[s.lastEvent] ?? s.lastEvent}
                    {s.lastReason ? `: ${FAILURE_REASONS[s.lastReason] ?? s.lastReason}` : ""}
                  </div>
                  <div className="text-xs text-muted">{timeAgo(s.lastAt)}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
