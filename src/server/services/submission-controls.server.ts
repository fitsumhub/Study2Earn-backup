/**
 * Who may send work in. Articles: pause switch and blocked list (Blog & Articles).
 * Past papers: the same, plus publish mode and the waiting limit (Past Papers).
 */
import { ApiError, roleCan, type SessionUser } from "../../lib/platform/constants";
import type { Ctx } from "../auth/ctx.server";
import { q } from "../db/client.server";
import { updateSettings } from "./seo-admin.server";
import { getSetting } from "./settings.server";

const isUuid = (s: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

export type Writer = { id: string; name: string; email: string };
export type SubmissionControls = {
  enabled: boolean;
  blocked: Writer[];
  /** The writer asked about, when they are someone the block actually applies to. */
  writer: (Writer & { blocked: boolean }) | null;
};

const writersById = (ids: string[]) =>
  ids.length
    ? q<Writer & { role: SessionUser["role"] }>(
        `select id, name, email, role from users where id = any($1::uuid[]) order by name`,
        [ids],
      )
    : Promise.resolve([]);

/** Blocking and pausing only affect people whose articles need review. */
const submitsForReview = (role: SessionUser["role"]) =>
  !roleCan(role, "article.manage") && !roleCan(role, "article.write");

function requireAdmin(user: SessionUser) {
  if (!roleCan(user.role, "academics.manage"))
    throw new ApiError(403, "forbidden", "Only an admin can manage article submissions.");
}

export async function getSubmissionControls(
  user: SessionUser,
  writerId?: string | null,
): Promise<SubmissionControls> {
  requireAdmin(user);
  const settings = await getSetting("blog.submissions");
  const blocked = await writersById(settings.blockedUserIds.filter(isUuid));
  const [found] = writerId && isUuid(writerId) ? await writersById([writerId]) : [];
  const plain = (w: Writer) => ({ id: w.id, name: w.name, email: w.email });
  return {
    enabled: settings.enabled,
    blocked: blocked.map(plain),
    writer:
      found && submitsForReview(found.role)
        ? { ...plain(found), blocked: settings.blockedUserIds.includes(found.id) }
        : null,
  };
}

export async function saveSubmissionControls(
  ctx: Ctx,
  user: SessionUser,
  input: { enabled?: boolean; writerId?: string; blocked?: boolean },
) {
  requireAdmin(user);
  const patch: Record<string, unknown> = {};
  if (typeof input.enabled === "boolean") patch.enabled = input.enabled;
  if (input.writerId) {
    if (!isUuid(input.writerId)) throw new ApiError(400, "bad_user", "Unknown writer.");
    const ids = new Set((await getSetting("blog.submissions")).blockedUserIds);
    if (input.blocked) ids.add(input.writerId);
    else ids.delete(input.writerId);
    patch.blockedUserIds = [...ids];
  }
  await updateSettings(ctx, user, "blog.submissions", patch);
}

export type ExamControls = {
  enabled: boolean;
  approvalMode: "manual" | "auto";
  maxPendingPerUser: number;
  blocked: Writer[];
  /** The submitter asked about, when they are someone the block actually applies to. */
  writer: (Writer & { blocked: boolean }) | null;
};

export async function getExamControls(
  user: SessionUser,
  writerId?: string | null,
): Promise<ExamControls> {
  requireAdmin(user);
  const settings = await getSetting("exams.submissions");
  const blocked = await writersById(settings.blockedUserIds.filter(isUuid));
  const [found] = writerId && isUuid(writerId) ? await writersById([writerId]) : [];
  const plain = (w: Writer) => ({ id: w.id, name: w.name, email: w.email });
  return {
    enabled: settings.enabled,
    approvalMode: settings.approvalMode,
    maxPendingPerUser: settings.maxPendingPerUser,
    blocked: blocked.map(plain),
    writer:
      found && !roleCan(found.role, "exam.manage")
        ? { ...plain(found), blocked: settings.blockedUserIds.includes(found.id) }
        : null,
  };
}

export async function saveExamControls(
  ctx: Ctx,
  user: SessionUser,
  input: {
    enabled?: boolean;
    approvalMode?: "manual" | "auto";
    maxPendingPerUser?: number;
    writerId?: string;
    blocked?: boolean;
  },
) {
  requireAdmin(user);
  const patch: Record<string, unknown> = {};
  if (typeof input.enabled === "boolean") patch.enabled = input.enabled;
  if (input.approvalMode) patch.approvalMode = input.approvalMode;
  if (input.maxPendingPerUser !== undefined) patch.maxPendingPerUser = input.maxPendingPerUser;
  if (input.writerId) {
    if (!isUuid(input.writerId)) throw new ApiError(400, "bad_user", "Unknown submitter.");
    const ids = new Set((await getSetting("exams.submissions")).blockedUserIds);
    if (input.blocked) ids.add(input.writerId);
    else ids.delete(input.writerId);
    patch.blockedUserIds = [...ids];
  }
  await updateSettings(ctx, user, "exams.submissions", patch);
}

/** For the submit page: why this person can't send a paper in, or null when they can. */
export async function examSubmitClosed(user: SessionUser): Promise<"paused" | "blocked" | null> {
  if (roleCan(user.role, "exam.manage")) return null;
  const settings = await getSetting("exams.submissions");
  if (!settings.enabled) return "paused";
  return settings.blockedUserIds.includes(user.id) ? "blocked" : null;
}

/** For the writing page: can this person send an article in right now? */
export async function canSubmitNow(user: SessionUser): Promise<boolean> {
  if (!submitsForReview(user.role)) return true;
  const settings = await getSetting("blog.submissions");
  return settings.enabled && !settings.blockedUserIds.includes(user.id);
}
