import { apiJson, apiOk } from "./api";

export type AdminStats = {
  users: number;
  books: number;
  files: number;
  storedBytes: number;
  publicBooks: number;
  openReports: number;
  openRequests: number;
  blockedUsers: number;
};

export type AdminUser = {
  id: string;
  name: string;
  email: string;
  createdAt: string;
  /** When the account last used the app (null = not since this was tracked). */
  lastSeenAt: string | null;
  books: number;
  usedBytes: number;
  isAdmin: boolean;
  /** Effective limit (null = unlimited). */
  quotaBytes: number | null;
  /** The paid plan, while its subscription gives storage. */
  plan: string | null;
  /** Set when an administrator changed this account's limit. */
  quotaOverride: number | null;
  blocked: boolean;
  blockedReason: string | null;
  /** Unsubscribed from promotional emails (campaigns and automations skip the account). */
  optedOut: boolean;
  emailVerified: boolean;
  /** Other accounts of the same inbox (dots, +tag) or signed up from the same network. */
  linkedAccounts: number;
};

/** One account's page in Admin → Accounts (GET /api/admin/users/:id/overview). Hours are UTC instants. */
export type AccountOverview = {
  account: AdminUser;
  /** Each hour (start) in which the account used the app, last 90 days. */
  activityHours: string[];
  /** Seconds read in each hour, last 90 days. */
  readingHours: { hour: string; seconds: number }[];
  totals: { readingSeconds: number; finished: number; readingDays: number };
  reading: { id: string; title: string; author: string | null; percentage: number; updatedAt: string; device: string | null }[];
  books: {
    uploads: number;
    added: number;
    public: number;
    recent: { id: string; title: string; author: string | null; format: string; sizeBytes: number; createdAt: string; added: boolean; isPublic: boolean }[];
  };
  devices: {
    sessions: { userAgent: string | null; createdAt: string; lastUsedAt: string }[];
    appPasswords: { name: string; createdAt: string; lastUsedAt: string | null }[];
    readers: { name: string; lastUsedAt: string }[];
  };
  emails: { kind: string; name: string; sentAt: string }[];
  /** Accounts that may be the same person: the same inbox, or the same network (sign-up or sign-in). */
  linkedAccounts: { id: string; name: string; email: string; createdAt: string; sameInbox: boolean; sameNetwork: boolean }[];
};

export type ReportReason = "copyright" | "illegal" | "offensive" | "spam" | "other";

export type ContentReport = {
  id: string;
  bookId: string | null;
  sha256: string;
  title: string;
  reason: ReportReason;
  details: string | null;
  status: "open" | "dismissed" | "actioned";
  resolution: string | null;
  reporter: string | null;
  publisher: string | null;
  stillPublic: boolean;
  blocked: boolean;
  createdAt: string;
  resolvedAt: string | null;
};

export type BlockedFile = { sha256: string; title: string; reason: string; blockedBy: string | null; createdAt: string };

export type ReportAction = "dismiss" | "unpublish" | "block" | "purge";

export const getStats = () => apiJson<AdminStats>("/api/admin/stats");
/** Filters of Admin → Accounts (see GET /api/admin/users). */
export type UserFilters = {
  q?: string;
  minBooks?: number;
  maxBooks?: number;
  activity?: "active" | "never";
  activeWithin?: number;
  inactiveFor?: number;
  sort?: "newest" | "oldest" | "lastActive" | "books";
};
export const listUsers = (filters: UserFilters | string = {}) => {
  const f = typeof filters === "string" ? { q: filters } : filters;
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) if (v !== undefined && v !== "") params.set(k, String(v));
  return apiJson<AdminUser[]>(`/api/admin/users?${params}`);
};
export const getAccountOverview = (id: string) => apiJson<AccountOverview>(`/api/admin/users/${encodeURIComponent(id)}/overview`);
export const updateUser = (id: string, patch: { quotaMb?: number | null; blocked?: boolean; blockedReason?: string | null }) =>
  apiOk(`/api/admin/users/${id}`, { method: "PATCH", body: JSON.stringify(patch) });
export const resetUserPassword = (id: string) => apiJson<{ password: string }>(`/api/admin/users/${id}/reset-password`, { method: "POST" });
export const deleteUser = (id: string) => apiOk(`/api/admin/users/${id}`, { method: "DELETE" });
export const listReports = (all = false) => apiJson<ContentReport[]>(`/api/admin/reports${all ? "?status=all" : ""}`);
export const resolveReport = (id: string, action: ReportAction, note?: string) =>
  apiJson<{ action: ReportAction; removedCopies: number }>(`/api/admin/reports/${id}/resolve`, {
    method: "POST",
    body: JSON.stringify(note ? { action, note } : { action }),
  });
export const listBlockedFiles = () => apiJson<BlockedFile[]>("/api/admin/blocked-files");
export const unblockFile = (sha: string) => apiOk(`/api/admin/blocked-files/${sha}`, { method: "DELETE" });

/** Anyone: report a public book. */
export const reportPublicBook = (id: string, reason: ReportReason, details?: string) =>
  apiOk(`/api/public/${id}/report`, { method: "POST", body: JSON.stringify(details ? { reason, details } : { reason }) });

/** Admin → Activation (GET /api/admin/activation): where new accounts stop before their first book. */
export type ActivationPlatform = "all" | "web" | "android";
export type ActivationCohort = {
  /** Monday (UTC) of the week the accounts signed up. */
  week: string;
  accounts: number;
  /** Used the app again more than a day after signing up. */
  returned: number;
  sawEmpty: number;
  openedPicker: number;
  pickedFile: number;
  uploadFailed: number;
  /** Uploaded at least one book of their own (still in the library). */
  uploaded: number;
  /** No upload, but books added from share links or the Public Library. */
  addedOnly: number;
  openedBook: number;
  read10Min: number;
};
export type ActivationReport = {
  /** The first event kept; event steps of older cohorts are empty. */
  trackingSince: string | null;
  cohorts: ActivationCohort[];
  /** Last 30 days, distinct accounts per step. */
  platforms: { platform: string; sawEmpty: number; openedPicker: number; cancelledPicker: number; pickedFile: number; uploadFailed: number }[];
  failures: { platform: string; reason: string; events: number; accounts: number }[];
  /** Accounts of the last 30 days that tried to upload and have no book of their own. */
  stuck: { id: string; name: string; email: string; createdAt: string; lastEvent: string; lastReason: string | null; lastAt: string; platform: string }[];
};
export const getActivation = (platform: ActivationPlatform = "all", weeks = 12) =>
  apiJson<ActivationReport>(`/api/admin/activation?weeks=${weeks}&platform=${platform}`);
