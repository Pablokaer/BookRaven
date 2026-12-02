import { apiFetch } from "./api";
import { isNative } from "./platform";

/**
 * Onboarding events for Admin → Activation (the server's list: apps/api/src/lib/userEvents.ts):
 * where new readers stop between signing up and their first book. Fire and forget: a lost event
 * never bothers the reader.
 */
export type TrackEvent = "library_empty_seen" | "upload_opened" | "upload_cancelled" | "upload_picked" | "upload_failed";
export type TrackProps = { reason?: string; ext?: string; count?: number };

export function track(name: TrackEvent, props?: TrackProps) {
  const body = JSON.stringify({ name, platform: isNative ? "android" : "web", ...(props ? { props } : {}) });
  try {
    void apiFetch("/api/track", { method: "POST", body, keepalive: true }).catch(() => {});
  } catch {
    /* never in the reader's way */
  }
}

/**
 * A failure reason the server accepts (lowercase letters, digits and `_`, at most 40): the server's
 * error codes as they are, anything else (`HTTP 413` from a proxy, `Too Many Requests`) folded.
 */
export function reasonOf(error: string) {
  const folded = error
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
  return folded || "other";
}

/** A file's extension for `upload_failed` (lowercase, at most 10 characters; "" without one). */
export function extensionOf(name: string) {
  const dot = name.lastIndexOf(".");
  const ext = dot < 0 ? "" : name.slice(dot).toLowerCase();
  return /^\.[a-z0-9]{1,9}$/.test(ext) ? ext : "";
}
