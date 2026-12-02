import { describe, expect, it } from "vitest";
import { query } from "../src/db.js";
import { pruneUserEvents } from "../src/lib/userEvents.js";
import { adminSession, api, fakePdf, signUp, upload, type TestUser } from "./helpers.js";

let adminUser: TestUser | null = null;
const admin = async () => (adminUser ??= await adminSession());

type Report = {
  trackingSince: string | null;
  cohorts: Record<string, number | string>[];
  platforms: Record<string, number | string>[];
  failures: { platform: string; reason: string; events: number; accounts: number }[];
  stuck: { id: string; lastEvent: string; lastReason: string | null; platform: string }[];
};

describe("onboarding events and Admin → Activation", () => {
  it("accepts only the known events, from signed-in accounts", async () => {
    const u = await signUp();
    expect((await api(null, "POST", "/api/track", { name: "upload_opened", platform: "web" })).statusCode).toBe(401);
    expect((await api(u, "POST", "/api/track", { name: "upload_opened", platform: "web" })).statusCode).toBe(204);
    expect((await api(u, "POST", "/api/track", { name: "clicked_ad", platform: "web" })).statusCode).toBe(400);
    expect((await api(u, "POST", "/api/track", { name: "upload_opened", platform: "ios" })).statusCode).toBe(400);
    // Unknown properties are dropped, never stored.
    expect((await api(u, "POST", "/api/track", { name: "upload_failed", platform: "web", props: { reason: "network", email: "x" } })).statusCode).toBe(204);
    const { rows } = await query<{ props: object }>(`SELECT props FROM user_event WHERE user_id = $1 AND name = 'upload_failed'`, [u.id]);
    expect(rows.map((r) => r.props)).toEqual([{ reason: "network" }]);
    expect((await api(u, "POST", "/api/track", { name: "upload_failed", platform: "web", props: { reason: "Bad Reason!" } })).statusCode).toBe(400);
    expect((await api(u, "POST", "/api/track", { name: "upload_failed", platform: "web", props: { reason: "network", ext: "/pdf" } })).statusCode).toBe(400);
  });

  it("notes an empty library at most once a day", async () => {
    const u = await signUp();
    for (let i = 0; i < 3; i++) await api(u, "POST", "/api/track", { name: "library_empty_seen", platform: "android" });
    const { rows } = await query(`SELECT 1 FROM user_event WHERE user_id = $1 AND name = 'library_empty_seen'`, [u.id]);
    expect(rows).toHaveLength(1);
  });

  it("shows the sign-up funnel, failures and stuck accounts to administrators only", async () => {
    const stuck = await signUp();
    await api(stuck, "POST", "/api/track", { name: "library_empty_seen", platform: "android" });
    await api(stuck, "POST", "/api/track", { name: "upload_opened", platform: "android" });
    await api(stuck, "POST", "/api/track", { name: "upload_picked", platform: "android", props: { count: 1 } });
    await api(stuck, "POST", "/api/track", { name: "upload_failed", platform: "android", props: { reason: "unsupported_type", ext: ".docx" } });

    const reader = await signUp();
    await api(reader, "POST", "/api/track", { name: "upload_opened", platform: "web" });
    await api(reader, "POST", "/api/track", { name: "upload_picked", platform: "web", props: { count: 1 } });
    await upload(reader, "a.pdf", fakePdf());

    expect((await api(stuck, "GET", "/api/admin/activation")).statusCode).toBe(403);
    expect((await api(await admin(), "GET", "/api/admin/activation?platform=ios")).statusCode).toBe(400);

    const all = (await api(await admin(), "GET", "/api/admin/activation")).json() as Report;
    expect(all.trackingSince).not.toBeNull();
    const week = all.cohorts[0]!;
    expect(week.accounts as number).toBeGreaterThanOrEqual(2);
    expect(week.openedPicker as number).toBeGreaterThanOrEqual(2);
    expect(week.uploaded as number).toBeGreaterThanOrEqual(1);
    expect(all.failures.find((f) => f.platform === "android" && f.reason === "unsupported_type")?.accounts).toBeGreaterThanOrEqual(1);
    const mine = all.stuck.find((s) => s.id === stuck.id);
    expect(mine).toMatchObject({ lastEvent: "upload_failed", lastReason: "unsupported_type", platform: "android" });
    expect(all.stuck.some((s) => s.id === reader.id)).toBe(false);

    // By platform: the cohort counts only accounts whose first event came from Android.
    const before = (await api(await admin(), "GET", "/api/admin/activation?platform=android")).json() as Report;
    await api(await signUp(), "POST", "/api/track", { name: "upload_opened", platform: "web" });
    const after = (await api(await admin(), "GET", "/api/admin/activation?platform=android")).json() as Report;
    expect(after.cohorts[0]!.accounts).toBe(before.cohorts[0]!.accounts);
  });

  it("deletes events older than 180 days", async () => {
    const u = await signUp();
    await query(`INSERT INTO user_event (user_id, name, platform, created_at) VALUES ($1, 'upload_opened', 'web', now() - interval '181 days')`, [u.id]);
    await pruneUserEvents();
    expect((await query(`SELECT 1 FROM user_event WHERE user_id = $1`, [u.id])).rowCount).toBe(0);
  });
});
