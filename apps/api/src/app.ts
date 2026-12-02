import cors from "@fastify/cors";
import multipart from "@fastify/multipart";
import rateLimit from "@fastify/rate-limit";
import Fastify from "fastify";
import { allowedOrigins, config, googleEnabled, turnstileEnabled } from "./config.js";
import { pool } from "./db.js";
import { mailEnabled } from "./lib/mailer.js";
import { connectionCount } from "./lib/events.js";
import { noteActivity } from "./lib/activity.js";
import { jsonEtag } from "./lib/http.js";
import { learnSecretRoute, log, RequestLogController } from "./lib/log.js";
import { authRoutes } from "./routes/auth.js";
import { billingRoutes } from "./routes/billing.js";
import { bookmarkRoutes } from "./routes/bookmarks.js";
import { billingEnabled } from "./lib/billing.js";
import { bookRoutes } from "./routes/books.js";
import { eventRoutes } from "./routes/events.js";
import { progressRoutes } from "./routes/progress.js";
import { statsRoutes } from "./routes/stats.js";
import { settingsRoutes } from "./routes/settings.js";
import { adminRoutes } from "./routes/admin.js";
import { campaignAdminRoutes, unsubscribeRoutes } from "./routes/campaigns.js";
import { classicsRoutes } from "./routes/classics.js";
import { clubRoutes } from "./routes/clubs.js";
import { deliveryRoutes } from "./routes/deliveries.js";
import { deviceRoutes } from "./routes/devices.js";
import { folderRoutes } from "./routes/folders.js";
import { koreaderRoutes } from "./routes/koreader.js";
import { kosyncRoutes } from "./routes/kosync.js";
import { highlightRoutes } from "./routes/highlights.js";
import { inkRoutes } from "./routes/ink.js";
import { meRoutes } from "./routes/me.js";
import { publicRoutes } from "./routes/public.js";
import { lookupRoutes } from "./routes/lookup.js";
import { opdsRoutes } from "./routes/opds.js";
import { requestRoutes } from "./routes/requests.js";
import { collectionShareRoutes } from "./routes/collectionShares.js";
import { shareRoutes } from "./routes/shares.js";
import { trackRoutes } from "./routes/track.js";

/** The Fastify app with every route registered (no listening, no migrations): used by index.ts and the tests. */
export async function buildServer() {
  const app = Fastify({
    loggerInstance: log,
    logController: new RequestLogController(),
    // Caddy reaches the API from a private address (the API has no public port) and sends the
    // client's address as the whole X-Forwarded-For (infra/Caddyfile), so addresses a client
    // writes into that header itself never become request.ip.
    trustProxy: "loopback,linklocal,uniquelocal",
  });
  app.addHook("onRoute", learnSecretRoute);
  app.addHook("onSend", jsonEtag);
  // "Last active" in Admin: any signed-in request (session, bearer token or app password), noted
  // after it was answered so it never waits for the write.
  app.addHook("onResponse", async (request) => {
    if (request.user) void noteActivity(request.user.id);
  });

  await app.register(cors, {
    origin: allowedOrigins,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "Range", "If-None-Match"],
    exposedHeaders: ["set-auth-token", "Content-Range", "Accept-Ranges", "Content-Length", "ETag"],
    // The Android app (another origin) reads books with many range requests: let it reuse the
    // preflight for 2 hours (Chromium's cap) instead of sending one before nearly every request.
    maxAge: 7200,
  });
  await app.register(rateLimit, { max: 600, timeWindow: "1 minute" });
  await app.register(multipart, {
    // fieldSize fits a book description (4000 characters, up to 4 bytes each in UTF-8).
    // A file must be smaller than MAX_UPLOAD_MB: one of exactly that size is cut short too, and refused.
    limits: { fileSize: config.maxUploadBytes - 1, files: 2, fields: 10, fieldSize: 16 * 1024 },
    // A file over the limit is only marked as cut short, so the upload route answers with its own
    // error ("file_too_large", which the app shows) instead of the plugin's generic 413.
    throwFileSizeLimit: false,
  });

  app.get("/api/health", async () => {
    await pool.query("SELECT 1");
    return { ok: true, sse: connectionCount() };
  });

  // Public, non-secret settings the login screen needs. They only change when the server
  // restarts with other settings: browsers may reuse them for 5 minutes.
  app.get("/api/config", async (_request, reply) => {
    reply.header("Cache-Control", "public, max-age=300");
    return {
      googleEnabled,
      allowSignup: config.allowSignup,
      requireEmailVerification: config.requireEmailVerification,
      // The public key of the Cloudflare Turnstile widget on sign-up and password reset (null: off).
      turnstileSiteKey: turnstileEnabled ? config.turnstile.siteKey : null,
      maxUploadMb: Math.round(config.maxUploadBytes / 1024 / 1024),
      // Without SMTP in production nobody would receive the link, so the option is hidden.
      passwordResetEnabled: mailEnabled || !config.isProd,
      dictionaryEnabled: config.dictionaryProvider !== "none",
      translateEnabled: config.translateProvider !== "none",
      // Paid storage plans (Stripe) on sale.
      billingEnabled,
    };
  });

  await app.register(authRoutes);
  await app.register(bookRoutes);
  await app.register(progressRoutes);
  await app.register(statsRoutes);
  await app.register(settingsRoutes);
  await app.register(shareRoutes);
  await app.register(collectionShareRoutes);
  await app.register(folderRoutes);
  await app.register(highlightRoutes);
  await app.register(bookmarkRoutes);
  await app.register(inkRoutes);
  await app.register(publicRoutes);
  await app.register(classicsRoutes);
  await app.register(meRoutes);
  await app.register(trackRoutes);
  await app.register(billingRoutes);
  await app.register(adminRoutes);
  await app.register(campaignAdminRoutes);
  await app.register(unsubscribeRoutes);
  await app.register(requestRoutes);
  await app.register(lookupRoutes);
  await app.register(deviceRoutes);
  await app.register(deliveryRoutes);
  await app.register(clubRoutes);
  // Other reading apps: OPDS catalog, KOReader progress sync and the KOReader plugin (app-password auth).
  await app.register(opdsRoutes);
  await app.register(kosyncRoutes);
  await app.register(koreaderRoutes);
  await app.register(eventRoutes);

  return app;
}
