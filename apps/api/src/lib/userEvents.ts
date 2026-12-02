import { query } from "../db.js";

/**
 * The events the apps may report (POST /api/track), for Admin → Activation: where new accounts stop
 * between signing up and their first book. Kept short on purpose; anything else is refused.
 * - `library_empty_seen`: the library loaded with no books (at most once a day per account)
 * - `upload_opened`: the file picker opened
 * - `upload_cancelled`: the file picker closed without a file
 * - `upload_picked`: files were picked or dropped (`count`)
 * - `upload_failed`: a file was refused or failed (`reason`, `ext`), before sending or by the server
 */
export const USER_EVENTS = ["library_empty_seen", "upload_opened", "upload_cancelled", "upload_picked", "upload_failed"] as const;
export type UserEventName = (typeof USER_EVENTS)[number];
export const PLATFORMS = ["web", "android"] as const;
export type Platform = (typeof PLATFORMS)[number];
export type UserEventProps = { reason?: string; ext?: string; count?: number };

/** Events noted at most once a day per account (they fire on every app start). */
const DAILY: ReadonlySet<UserEventName> = new Set(["library_empty_seen"]);

export async function recordUserEvent(userId: string, name: UserEventName, platform: Platform, props: UserEventProps = {}) {
  if (DAILY.has(name)) {
    await query(
      `INSERT INTO user_event (user_id, name, platform, props)
       SELECT $1, $2, $3, $4
        WHERE NOT EXISTS (SELECT 1 FROM user_event WHERE user_id = $1 AND name = $2 AND created_at > now() - interval '1 day')`,
      [userId, name, platform, props],
    );
  } else {
    await query(`INSERT INTO user_event (user_id, name, platform, props) VALUES ($1, $2, $3, $4)`, [userId, name, platform, props]);
  }
}

/** Events older than this are deleted (the privacy policy says so). */
export const USER_EVENT_KEEP_DAYS = 180;

export async function pruneUserEvents() {
  const { rowCount } = await query(`DELETE FROM user_event WHERE created_at < now() - make_interval(days => $1)`, [USER_EVENT_KEEP_DAYS]);
  return rowCount ?? 0;
}

/** The platform an account first reported events from ("all": no filter). */
export type PlatformFilter = Platform | "all";
const PLATFORM_SQL = `($2 = 'all' OR (SELECT e.platform FROM user_event e WHERE e.user_id = u.id ORDER BY e.created_at LIMIT 1) = $2)`;

type CohortRow = Record<string, string | Date>;

/**
 * Admin → Activation. `cohorts`: the accounts that signed up each week (UTC, Monday first, newest
 * first) and how many of them reached each step; `platforms`: the last 30 days' events by platform
 * (distinct accounts); `failures`: why uploads failed in the last 30 days; `stuck`: recent accounts
 * that tried to upload and still have no book of their own; `trackingSince`: the first event kept
 * (older cohorts have no event steps).
 */
export async function activationReport(weeks: number, platform: PlatformFilter) {
  const [cohorts, platforms, failures, stuck, since] = await Promise.all([
    query<CohortRow>(
      `WITH cohort AS (
         SELECT u.id, u."createdAt" AS created FROM "user" u
          WHERE u."createdAt" >= date_trunc('week', now()) - make_interval(weeks => $1 - 1) AND ${PLATFORM_SQL}
       )
       SELECT date_trunc('week', c.created) AS week,
              count(*) AS accounts,
              count(*) FILTER (WHERE ua.last_seen_at > c.created + interval '1 day') AS returned,
              count(*) FILTER (WHERE ev.empty) AS saw_empty,
              count(*) FILTER (WHERE ev.opened) AS opened_picker,
              count(*) FILTER (WHERE ev.picked) AS picked_file,
              count(*) FILTER (WHERE ev.failed) AS upload_failed,
              count(*) FILTER (WHERE bk.uploads > 0) AS uploaded,
              count(*) FILTER (WHERE bk.uploads = 0 AND bk.added > 0) AS added_only,
              count(*) FILTER (WHERE rp.opened) AS opened_book,
              count(*) FILTER (WHERE ra.secs >= 600) AS read_10_min
         FROM cohort c
         LEFT JOIN user_activity ua ON ua.user_id = c.id
         CROSS JOIN LATERAL (
           SELECT COALESCE(bool_or(name = 'library_empty_seen'), false) AS empty, COALESCE(bool_or(name = 'upload_opened'), false) AS opened,
                  COALESCE(bool_or(name = 'upload_picked'), false) AS picked, COALESCE(bool_or(name = 'upload_failed'), false) AS failed
             FROM user_event WHERE user_id = c.id
         ) ev
         CROSS JOIN LATERAL (
           SELECT count(*) FILTER (WHERE shared_at IS NULL) AS uploads, count(*) FILTER (WHERE shared_at IS NOT NULL) AS added FROM book WHERE user_id = c.id
         ) bk
         CROSS JOIN LATERAL (SELECT EXISTS (SELECT 1 FROM reading_progress WHERE user_id = c.id) AS opened) rp
         CROSS JOIN LATERAL (SELECT COALESCE(SUM(seconds), 0) AS secs FROM reading_activity WHERE user_id = c.id) ra
        GROUP BY 1 ORDER BY 1 DESC`,
      [weeks, platform],
    ),
    query<Record<string, string>>(
      `SELECT platform,
              count(DISTINCT user_id) FILTER (WHERE name = 'library_empty_seen') AS saw_empty,
              count(DISTINCT user_id) FILTER (WHERE name = 'upload_opened') AS opened_picker,
              count(DISTINCT user_id) FILTER (WHERE name = 'upload_cancelled') AS cancelled_picker,
              count(DISTINCT user_id) FILTER (WHERE name = 'upload_picked') AS picked_file,
              count(DISTINCT user_id) FILTER (WHERE name = 'upload_failed') AS upload_failed
         FROM user_event WHERE created_at > now() - interval '30 days'
        GROUP BY platform ORDER BY platform`,
    ),
    query<Record<string, string>>(
      `SELECT platform, COALESCE(props->>'reason', 'unknown') AS reason, count(*) AS events, count(DISTINCT user_id) AS accounts
         FROM user_event WHERE name = 'upload_failed' AND created_at > now() - interval '30 days'
        GROUP BY 1, 2 ORDER BY accounts DESC, events DESC LIMIT 50`,
    ),
    query<{ id: string; name: string; email: string; createdAt: Date; last_event: string; last_reason: string | null; last_at: Date; platform: string }>(
      `SELECT u.id, u.name, u.email, u."createdAt", l.name AS last_event, l.props->>'reason' AS last_reason, l.created_at AS last_at, l.platform
         FROM "user" u
         CROSS JOIN LATERAL (
           SELECT name, props, created_at, platform FROM user_event
            WHERE user_id = u.id AND name IN ('upload_opened', 'upload_cancelled', 'upload_picked', 'upload_failed')
            ORDER BY created_at DESC LIMIT 1
         ) l
        WHERE u."createdAt" > now() - interval '30 days'
          AND NOT EXISTS (SELECT 1 FROM book WHERE user_id = u.id AND shared_at IS NULL)
        ORDER BY l.created_at DESC LIMIT 50`,
    ),
    query<{ since: Date | null }>(`SELECT min(created_at) AS since FROM user_event`),
  ]);
  const num = (row: Record<string, unknown>, skip: string[]) =>
    Object.fromEntries(Object.entries(row).filter(([k]) => !skip.includes(k)).map(([k, v]) => [k.replace(/_(\w)/g, (_, c: string) => c.toUpperCase()), Number(v)]));
  return {
    trackingSince: since.rows[0]?.since?.toISOString() ?? null,
    cohorts: cohorts.rows.map((r) => ({ week: new Date(r.week!).toISOString(), ...num(r, ["week"]) })),
    platforms: platforms.rows.map((r) => ({ platform: r.platform, ...num(r, ["platform"]) })),
    failures: failures.rows.map((r) => ({ platform: r.platform, reason: r.reason, events: Number(r.events), accounts: Number(r.accounts) })),
    stuck: stuck.rows.map((r) => ({
      id: r.id,
      name: r.name,
      email: r.email,
      createdAt: new Date(r.createdAt).toISOString(),
      lastEvent: r.last_event,
      lastReason: r.last_reason,
      lastAt: new Date(r.last_at).toISOString(),
      platform: r.platform,
    })),
  };
}
