import { randomBytes } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { forgetSessions, requireUser } from "../auth.js";
import { config, isAdmin } from "../config.js";
import { query } from "../db.js";
import { forgetAppPasswords } from "../lib/devices.js";
import { publish } from "../lib/events.js";
import { findOr404, obj, UUID_RE } from "../lib/http.js";
import { audit, log } from "../lib/log.js";
import { quotaOf } from "../lib/quota.js";
import { unpublishFile } from "../lib/publicCatalog.js";
import { deleteAccount, deleteBooks } from "../lib/accounts.js";
import { subscriptionBytes } from "../lib/billing.js";
import { AUTOMATIONS, type AutomationId } from "../lib/automations.js";
import { activationReport, PLATFORMS, type PlatformFilter } from "../lib/userEvents.js";

export async function requireAdmin(request: FastifyRequest, reply: FastifyReply) {
  if (!isAdmin(request.user)) return reply.code(403).send({ error: "forbidden" });
}

/** User ids of the administrator accounts (to notify them). */
export async function adminUserIds() {
  if (!config.adminEmails.length) return [];
  const { rows } = await query<{ id: string }>(`SELECT id FROM "user" WHERE lower(email) = ANY($1)`, [config.adminEmails]);
  return rows.map((r) => r.id);
}

/**
 * Runs an administrator's destructive action and audits it: `event` once it is done (it may fill
 * counts into `fields` meanwhile), `<event>_failed` (warn, with the error) if it stops halfway,
 * since part of it (books, files) may already be gone.
 */
async function audited(event: string, fields: Record<string, unknown>, action: () => Promise<void>) {
  try {
    await action();
  } catch (err) {
    audit(`${event}_failed`, { ...fields, err }, "warn");
    throw err;
  }
  audit(event, fields);
}

type UserRow = {
  id: string;
  name: string;
  email: string;
  createdAt: Date;
  books: string;
  used: string;
  quota_bytes: string | null;
  last_seen_at: Date | null;
  linked: string;
  plan: string | null;
  status: string | null;
  blocked: boolean | null;
  blocked_reason: string | null;
  opted_out: boolean;
  emailVerified: boolean;
};

/** One account row (list and account page): the columns, from "user" u, with what they join. */
const USER_SQL = `SELECT u.id, u.name, u.email, u."createdAt", u."emailVerified", x.books, x.used,
              a.quota_bytes, a.blocked, a.blocked_reason, b.plan, b.status, ua.last_seen_at,
              EXISTS (SELECT 1 FROM email_opt_out o WHERE o.user_id = u.id) AS opted_out, l.linked
       FROM "user" u
            CROSS JOIN LATERAL (SELECT count(*) AS books, COALESCE(SUM(size_bytes), 0) AS used FROM book bk WHERE bk.user_id = u.id) x
            -- Other accounts of the same inbox (dots, +tag) or signed up from the same network (migration 029).
            CROSS JOIN LATERAL (
              SELECT count(*) AS linked FROM (
                SELECT u2.id FROM "user" u2 WHERE email_key(u2.email) = email_key(u.email) AND u2.id <> u.id
                UNION
                SELECT s2.user_id FROM signup_ip s1 JOIN signup_ip s2 ON s2.net = s1.net WHERE s1.user_id = u.id AND s2.user_id <> u.id
              ) z
            ) l
            LEFT JOIN account_admin a ON a.user_id = u.id LEFT JOIN billing b ON b.user_id = u.id
            LEFT JOIN user_activity ua ON ua.user_id = u.id`;

function userDto(r: UserRow) {
  return {
    id: r.id,
    name: r.name,
    email: r.email,
    createdAt: new Date(r.createdAt).toISOString(),
    // When the account last used the app (web, Android, KOReader, OPDS); null if never seen.
    lastSeenAt: r.last_seen_at?.toISOString() ?? null,
    books: Number(r.books),
    usedBytes: Number(r.used),
    isAdmin: isAdmin(r),
    quotaBytes: quotaOf(r, r.quota_bytes, r),
    // The paid plan, while its subscription gives storage.
    plan: subscriptionBytes(r) ? r.plan : null,
    quotaOverride: r.quota_bytes != null ? Number(r.quota_bytes) : null,
    blocked: r.blocked === true,
    blockedReason: r.blocked_reason,
    // Said no to promotional emails: campaigns and automations skip them.
    optedOut: r.opted_out,
    emailVerified: r.emailVerified,
    // Other accounts of the same inbox or signed up from the same network: maybe one person.
    linkedAccounts: Number(r.linked),
  };
}

type UsersQuery = {
  q?: string;
  minBooks?: number;
  maxBooks?: number;
  activity?: "active" | "never";
  activeWithin?: number;
  inactiveFor?: number;
  sort?: "newest" | "oldest" | "lastActive" | "books";
};
const days = { type: "integer", minimum: 1, maximum: 36500 };
const usersQuerySchema = obj({
  q: { type: "string", maxLength: 200 },
  minBooks: { type: "integer", minimum: 0 },
  maxBooks: { type: "integer", minimum: 0 },
  activity: { enum: ["active", "never"] },
  activeWithin: days,
  inactiveFor: days,
  sort: { enum: ["newest", "oldest", "lastActive", "books"] },
});

export async function adminRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requireAdmin);

  app.get("/api/admin/stats", async () => {
    const { rows } = await query<Record<string, string>>(`
      SELECT (SELECT count(*) FROM "user") AS users,
             (SELECT count(*) FROM book) AS books,
             (SELECT count(DISTINCT sha256) FROM book) AS files,
             (SELECT COALESCE(SUM(size_bytes), 0) FROM (SELECT DISTINCT ON (sha256) size_bytes FROM book) f) AS stored_bytes,
             (SELECT count(DISTINCT sha256) FROM book WHERE is_public) AS public_books,
             (SELECT count(*) FROM content_report WHERE status = 'open') AS open_reports,
             (SELECT count(*) FROM book_request WHERE status = 'open') AS open_requests,
             (SELECT count(*) FROM account_admin WHERE blocked) AS blocked_users`);
    const r = rows[0]!;
    return Object.fromEntries(Object.entries(r).map(([k, v]) => [k.replace(/_(\w)/g, (_, c: string) => c.toUpperCase()), Number(v)]));
  });

  /**
   * Admin → Activation: where new accounts stop between signing up and their first book (weekly
   * sign-up cohorts, the last 30 days by platform, why uploads failed, accounts stuck uploading).
   * `weeks` (1-52, default 12), `platform` ("all", "web", "android": the first platform an account
   * reported events from).
   */
  app.get<{ Querystring: { weeks?: number; platform?: PlatformFilter } }>(
    "/api/admin/activation",
    { schema: { querystring: obj({ weeks: { type: "integer", minimum: 1, maximum: 52 }, platform: { enum: ["all", ...PLATFORMS] } }) } },
    async (request) => activationReport(request.query.weeks ?? 12, request.query.platform ?? "all"),
  );

  /**
   * The accounts, newest first (at most 500). Filters: `q` (name or email), `minBooks`/`maxBooks`,
   * `activity` ("active": used the app at least once, "never"), `activeWithin` (used it in the last
   * N days), `inactiveFor` (not in the last N days, never-seen accounts included); `sort` "newest"
   * (default), "oldest", "lastActive" or "books".
   */
  app.get<{ Querystring: UsersQuery }>("/api/admin/users", { schema: { querystring: usersQuerySchema } }, async (request) => {
    const f = request.query;
    const where = ["(lower(u.email) LIKE $1 OR lower(u.name) LIKE $1)"];
    const params: unknown[] = [`%${(f.q ?? "").trim().toLowerCase()}%`];
    const add = (sql: string, value: unknown) => {
      params.push(value);
      where.push(sql.replace("?", `$${params.length}`));
    };
    if (f.minBooks != null) add("x.books >= ?", f.minBooks);
    if (f.maxBooks != null) add("x.books <= ?", f.maxBooks);
    if (f.activity === "active") where.push("ua.last_seen_at IS NOT NULL");
    if (f.activity === "never") where.push("ua.last_seen_at IS NULL");
    if (f.activeWithin != null) add("ua.last_seen_at > now() - make_interval(days => ?)", f.activeWithin);
    if (f.inactiveFor != null) add("(ua.last_seen_at IS NULL OR ua.last_seen_at < now() - make_interval(days => ?))", f.inactiveFor);
    const order = {
      newest: `u."createdAt" DESC`,
      oldest: `u."createdAt" ASC`,
      lastActive: `ua.last_seen_at DESC NULLS LAST, u."createdAt" DESC`,
      books: `x.books DESC, u."createdAt" DESC`,
    }[f.sort ?? "newest"];
    const { rows } = await query<UserRow>(`${USER_SQL} WHERE ${where.join(" AND ")} ORDER BY ${order} LIMIT 500`, params);
    return rows.map(userDto);
  });

  /**
   * One account's page: the account, when in the day and the week it uses the app (hours of use
   * and of reading in the last 90 days, UTC), what it reads and uploaded, its devices and the
   * promotional emails it got.
   */
  app.get<{ Params: { id: string } }>("/api/admin/users/:id/overview", async (request, reply) => {
    const id = request.params.id;
    const { rows } = await query<UserRow>(`${USER_SQL} WHERE u.id = $1`, [id]);
    if (!rows[0]) return reply.code(404).send({ error: "not_found" });
    const [hours, reading, totals, progress, books, counts, sessions, appPasswords, readers, emails, linked] = await Promise.all([
      query<{ hour: Date }>(`SELECT hour FROM user_activity_hour WHERE user_id = $1 AND hour > now() - interval '90 days' ORDER BY hour`, [id]),
      query<{ hour: Date; seconds: number }>(
        `SELECT hour, sum(seconds)::int AS seconds FROM reading_activity
          WHERE user_id = $1 AND hour > now() - interval '90 days' GROUP BY hour ORDER BY hour`,
        [id],
      ),
      query<{ seconds: string; finished: string; days: string }>(
        `SELECT COALESCE(sum(seconds), 0) AS seconds,
                count(DISTINCT book_id) FILTER (WHERE finished) AS finished,
                count(DISTINCT date_trunc('day', hour)) AS days
           FROM reading_activity WHERE user_id = $1`,
        [id],
      ),
      query<{ id: string; title: string; author: string | null; percentage: number; updated_at: Date; device_name: string | null }>(
        `SELECT b.id, b.title, b.author, p.percentage, p.updated_at, p.device_name
           FROM reading_progress p JOIN book b ON b.id = p.book_id
          WHERE p.user_id = $1 ORDER BY p.updated_at DESC LIMIT 6`,
        [id],
      ),
      query<{ id: string; title: string; author: string | null; format: string; size_bytes: string; created_at: Date; added: boolean; is_public: boolean }>(
        `SELECT id, title, author, format, size_bytes, created_at, shared_at IS NOT NULL AS added, is_public
           FROM book WHERE user_id = $1 ORDER BY created_at DESC LIMIT 8`,
        [id],
      ),
      query<{ uploads: string; added: string; public: string }>(
        `SELECT count(*) FILTER (WHERE shared_at IS NULL) AS uploads, count(*) FILTER (WHERE shared_at IS NOT NULL) AS added,
                count(*) FILTER (WHERE is_public) AS public
           FROM book WHERE user_id = $1`,
        [id],
      ),
      query<{ user_agent: string | null; created_at: Date; updated_at: Date }>(
        `SELECT "userAgent" AS user_agent, "createdAt" AS created_at, "updatedAt" AS updated_at
           FROM session WHERE "userId" = $1 AND "expiresAt" > now() ORDER BY "updatedAt" DESC LIMIT 10`,
        [id],
      ),
      query<{ name: string; created_at: Date; last_used_at: Date | null }>(
        `SELECT name, created_at, last_used_at FROM app_password WHERE user_id = $1 ORDER BY last_used_at DESC NULLS LAST`,
        [id],
      ),
      query<{ device_name: string; last: Date }>(
        `SELECT device_name, max(updated_at) AS last FROM reading_progress
          WHERE user_id = $1 AND device_name IS NOT NULL AND device_name <> '' GROUP BY device_name ORDER BY last DESC LIMIT 8`,
        [id],
      ),
      query<{ kind: string; sent_at: Date; subject: string | null }>(
        `SELECT l.kind, l.sent_at, c.subject FROM email_send_log l
           LEFT JOIN email_campaign c ON l.kind = 'campaign' AND c.id::text = l.ref
          WHERE l.user_id = $1 ORDER BY l.sent_at DESC LIMIT 20`,
        [id],
      ),
      // Accounts that may be the same person: the same inbox (fulano+2@gmail.com), or signed up
      // or signed in from a network this account signed up or signed in from.
      query<{ id: string; name: string; email: string; createdAt: Date; why: string[] }>(
        `WITH nets AS (
           SELECT net FROM signup_ip WHERE user_id = $1
           UNION SELECT signup_net("ipAddress") FROM session WHERE "userId" = $1
         ), hits AS (
           SELECT u2.id, 'inbox' AS why FROM "user" u2
            WHERE email_key(u2.email) = (SELECT email_key(email) FROM "user" WHERE id = $1) AND u2.id <> $1
           UNION
           SELECT si.user_id, 'network' FROM signup_ip si WHERE si.net IN (SELECT net FROM nets WHERE net IS NOT NULL) AND si.user_id <> $1
           UNION
           SELECT s."userId", 'network' FROM session s
            WHERE signup_net(s."ipAddress") IN (SELECT net FROM nets WHERE net IS NOT NULL) AND s."userId" <> $1
         )
         SELECT u.id, u.name, u.email, u."createdAt", array_agg(DISTINCT h.why ORDER BY h.why) AS why
           FROM hits h JOIN "user" u ON u.id = h.id
          GROUP BY u.id ORDER BY u."createdAt" DESC LIMIT 20`,
        [id],
      ),
    ]);
    const t = totals.rows[0]!;
    const c = counts.rows[0]!;
    return {
      account: userDto(rows[0]),
      activityHours: hours.rows.map((r) => r.hour.toISOString()),
      readingHours: reading.rows.map((r) => ({ hour: r.hour.toISOString(), seconds: r.seconds })),
      totals: { readingSeconds: Number(t.seconds), finished: Number(t.finished), readingDays: Number(t.days) },
      reading: progress.rows.map((r) => ({
        id: r.id,
        title: r.title,
        author: r.author,
        percentage: r.percentage,
        updatedAt: r.updated_at.toISOString(),
        device: r.device_name,
      })),
      books: {
        uploads: Number(c.uploads),
        added: Number(c.added),
        public: Number(c.public),
        recent: books.rows.map((b) => ({
          id: b.id,
          title: b.title,
          author: b.author,
          format: b.format,
          sizeBytes: Number(b.size_bytes),
          createdAt: b.created_at.toISOString(),
          added: b.added,
          isPublic: b.is_public,
        })),
      },
      devices: {
        sessions: sessions.rows.map((s) => ({ userAgent: s.user_agent, createdAt: s.created_at.toISOString(), lastUsedAt: s.updated_at.toISOString() })),
        appPasswords: appPasswords.rows.map((p) => ({ name: p.name, createdAt: p.created_at.toISOString(), lastUsedAt: p.last_used_at?.toISOString() ?? null })),
        readers: readers.rows.map((r) => ({ name: r.device_name, lastUsedAt: r.last.toISOString() })),
      },
      emails: emails.rows.map((e) => ({
        kind: e.kind,
        name: e.kind === "campaign" ? (e.subject ?? "Promotional email") : (AUTOMATIONS[e.kind as AutomationId]?.name ?? e.kind),
        sentAt: e.sent_at.toISOString(),
      })),
      linkedAccounts: linked.rows.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        createdAt: new Date(u.createdAt).toISOString(),
        sameInbox: u.why.includes("inbox"),
        sameNetwork: u.why.includes("network"),
      })),
    };
  });

  const loadTarget = (request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) =>
    findOr404<{ id: string; email: string }>(reply, true, `SELECT id, email FROM "user" WHERE id = $1`, [request.params.id]);

  /** Per-account storage limit (MB, null = default) and blocking. */
  app.patch<{ Params: { id: string }; Body: { quotaMb?: number | null; blocked?: boolean; blockedReason?: string | null } }>(
    "/api/admin/users/:id",
    {
      schema: {
        body: obj({
          quotaMb: { type: ["number", "null"], minimum: 0, maximum: 10_000_000 },
          blocked: { type: "boolean" },
          blockedReason: { type: ["string", "null"], maxLength: 500 },
        }),
      },
    },
    async (request, reply) => {
      const target = await loadTarget(request, reply);
      if (!target) return;
      const { quotaMb, blocked, blockedReason } = request.body;
      if (blocked && (isAdmin(target) || target.id === request.user.id)) {
        return reply.code(400).send({ error: "cannot_block_admin" });
      }
      await query(
        `INSERT INTO account_admin (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
        [target.id],
      );
      if (quotaMb !== undefined) {
        await query("UPDATE account_admin SET quota_bytes = $2 WHERE user_id = $1", [
          target.id,
          quotaMb === null ? null : Math.round(quotaMb * 1024 * 1024),
        ]);
      }
      if (blocked !== undefined) {
        await query(
          `UPDATE account_admin SET blocked = $2, blocked_reason = CASE WHEN $2 THEN $3 ELSE NULL END,
                                    blocked_at = CASE WHEN $2 THEN now() ELSE NULL END
           WHERE user_id = $1`,
          [target.id, blocked, blockedReason ?? null],
        );
        // Signing them out everywhere makes the block immediate.
        if (blocked) await query(`DELETE FROM session WHERE "userId" = $1`, [target.id]);
        forgetSessions(target.id);
        forgetAppPasswords(target.id);
      }
      audit("admin.user_updated", { adminId: request.user.id, userId: target.id, quotaMb, blocked, ip: request.ip });
      return reply.code(204).send();
    },
  );

  /** Sets a random temporary password (for when the person cannot use email reset). */
  app.post<{ Params: { id: string } }>("/api/admin/users/:id/reset-password", async (request, reply) => {
    const target = await loadTarget(request, reply);
    if (!target) return;
    const password = randomBytes(9).toString("base64url");
    const res = await query(`UPDATE account SET password = $2, "updatedAt" = now() WHERE "userId" = $1 AND "providerId" = 'credential'`, [
      target.id,
      await hashPassword(password),
    ]);
    if (!res.rowCount) return reply.code(400).send({ error: "no_password_account" });
    await query(`DELETE FROM session WHERE "userId" = $1`, [target.id]);
    forgetSessions(target.id);
    audit("admin.password_reset", { adminId: request.user.id, userId: target.id, ip: request.ip });
    return { password };
  });

  /** Deletes an account, its books and every file nobody else has. */
  app.delete<{ Params: { id: string } }>("/api/admin/users/:id", async (request, reply) => {
    const target = await loadTarget(request, reply);
    if (!target) return;
    if (isAdmin(target) || target.id === request.user.id) return reply.code(400).send({ error: "cannot_delete_admin" });
    // With the email: once the account is gone, its id leads nowhere.
    const fields = { adminId: request.user.id, userId: target.id, email: target.email, books: 0, ip: request.ip };
    await audited("admin.user_deleted", fields, async () => {
      fields.books = await deleteAccount(target.id);
    });
    return reply.code(204).send();
  });

  // ---- Reports ----

  app.get<{ Querystring: { status?: string } }>("/api/admin/reports", async (request) => {
    const all = request.query.status === "all";
    const { rows } = await query<{
      id: string;
      book_id: string | null;
      sha256: string;
      title: string;
      reason: string;
      details: string | null;
      status: string;
      resolution: string | null;
      created_at: Date;
      resolved_at: Date | null;
      reporter: string | null;
      publisher: string | null;
      still_public: boolean;
      blocked: boolean;
    }>(
      `SELECT r.*, ru.email AS reporter,
              (SELECT pu.email FROM book b JOIN "user" pu ON pu.id = b.user_id WHERE b.id = r.book_id) AS publisher,
              EXISTS (SELECT 1 FROM book b WHERE b.sha256 = r.sha256 AND b.is_public) AS still_public,
              EXISTS (SELECT 1 FROM blocked_file f WHERE f.sha256 = r.sha256) AS blocked
       FROM content_report r LEFT JOIN "user" ru ON ru.id = r.reporter_id
       ${all ? "" : "WHERE r.status = 'open'"}
       ORDER BY r.created_at DESC LIMIT 500`,
    );
    return rows.map((r) => ({
      id: r.id,
      bookId: r.book_id,
      sha256: r.sha256,
      title: r.title,
      reason: r.reason,
      details: r.details,
      status: r.status,
      resolution: r.resolution,
      reporter: r.reporter,
      publisher: r.publisher,
      stillPublic: r.still_public,
      blocked: r.blocked,
      createdAt: r.created_at.toISOString(),
      resolvedAt: r.resolved_at?.toISOString() ?? null,
    }));
  });

  /**
   * dismiss: nothing wrong. unpublish: out of the public library.
   * block: unpublish + the file can never be uploaded or published again.
   * purge: block + delete it from every library on the server.
   */
  app.post<{ Params: { id: string }; Body: { action: "dismiss" | "unpublish" | "block" | "purge"; note?: string } }>(
    "/api/admin/reports/:id/resolve",
    {
      schema: {
        body: obj({ action: { type: "string", enum: ["dismiss", "unpublish", "block", "purge"] }, note: { type: "string", maxLength: 1000 } }, ["action"]),
      },
    },
    async (request, reply) => {
      const report = await findOr404<{ sha256: string; title: string; reason: string }>(
        reply,
        UUID_RE.test(request.params.id),
        "SELECT sha256, title, reason FROM content_report WHERE id = $1",
        [request.params.id],
      );
      if (!report) return;
      const { action, note } = request.body;

      const fields = { adminId: request.user.id, reportId: request.params.id, sha256: report.sha256, action, removedCopies: 0, ip: request.ip };
      await audited("admin.report_resolved", fields, async () => {
        if (action !== "dismiss") await unpublishFile(report.sha256);
        if (action === "block" || action === "purge") {
          await query(
            `INSERT INTO blocked_file (sha256, title, reason, blocked_by) VALUES ($1, $2, $3, $4) ON CONFLICT (sha256) DO NOTHING`,
            [report.sha256, report.title, note?.trim() || report.reason, request.user.id],
          );
        }
        if (action === "purge") {
          const { rows: books } = await query<{ id: string; user_id: string; sha256: string }>("SELECT id, user_id, sha256 FROM book WHERE sha256 = $1", [
            report.sha256,
          ]);
          await deleteBooks(books);
          fields.removedCopies = books.length;
        }

        // Every open report about the same file is settled by the same decision.
        await query(
          `UPDATE content_report SET status = $2, resolution = $3, resolved_by = $4, resolved_at = now()
           WHERE sha256 = $1 AND status = 'open'`,
          [report.sha256, action === "dismiss" ? "dismissed" : "actioned", note?.trim() || action, request.user.id],
        );
      });
      return { action, removedCopies: fields.removedCopies };
    },
  );

  app.get("/api/admin/blocked-files", async () => {
    const { rows } = await query<{ sha256: string; title: string; reason: string; created_at: Date; blocked_by: string | null }>(
      `SELECT f.*, u.email AS blocked_by FROM blocked_file f LEFT JOIN "user" u ON u.id = f.blocked_by ORDER BY f.created_at DESC`,
    );
    return rows.map((r) => ({ sha256: r.sha256, title: r.title, reason: r.reason, blockedBy: r.blocked_by, createdAt: r.created_at.toISOString() }));
  });

  app.delete<{ Params: { sha: string } }>("/api/admin/blocked-files/:sha", async (request, reply) => {
    const { rowCount } = await query("DELETE FROM blocked_file WHERE sha256 = $1", [request.params.sha]);
    if (rowCount) audit("admin.file_unblocked", { adminId: request.user.id, sha256: request.params.sha, ip: request.ip });
    return reply.code(204).send();
  });
}

