import type { FastifyInstance } from "fastify";
import { requireUser } from "../auth.js";
import { obj } from "../lib/http.js";
import { PLATFORMS, recordUserEvent, USER_EVENTS, type Platform, type UserEventName, type UserEventProps } from "../lib/userEvents.js";

type TrackBody = { name: UserEventName; platform: Platform; props?: UserEventProps };

/** Onboarding events from the web and Android apps (lib/userEvents.ts), for Admin → Activation. */
export async function trackRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);

  app.post<{ Body: TrackBody }>(
    "/api/track",
    {
      schema: {
        body: obj(
          {
            name: { enum: [...USER_EVENTS] },
            platform: { enum: [...PLATFORMS] },
            props: obj({
              reason: { type: "string", maxLength: 40, pattern: "^[a-z0-9_]+$" },
              ext: { type: "string", maxLength: 10, pattern: String.raw`^\.?[a-z0-9]*$` },
              count: { type: "integer", minimum: 0, maximum: 10000 },
            }),
          },
          ["name", "platform"],
        ),
      },
      config: { rateLimit: { max: 60, timeWindow: "1 minute" } },
    },
    async (request, reply) => {
      const { name, platform, props } = request.body;
      await recordUserEvent(request.user.id, name, platform, props ?? {});
      return reply.code(204).send();
    },
  );
}
