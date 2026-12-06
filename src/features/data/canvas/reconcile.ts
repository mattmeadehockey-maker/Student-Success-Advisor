/**
 * Reconciliation: compares one local course with what Canvas reports and
 * returns a plan (inserts, updates, review items). Pure: no DB, no network.
 *
 * Each synced field is merged three ways against the snapshot of what Canvas
 * said last time:
 *   - local == Canvas            → nothing to do
 *   - only Canvas changed        → take Canvas's value
 *   - only local changed         → keep local (the student's edit wins)
 *   - both changed               → "Needs review" item; nothing is overwritten
 * The first time an item is linked there is no snapshot; then empty local
 * values are filled from Canvas, same-day due-time differences take Canvas's
 * time, and real disagreements go to review.
 *
 * Canvas is the source for posted scores and new assignments. Structure the
 * student entered (syllabus weights, due dates) is never overwritten silently.
 */

import { formatDay, ymdInTz } from "@/shared/lib/dates";
import type { AssignmentCanvasSnapshot, CategoryCanvasSnapshot } from "@/shared/db/schema";
import { suggestCategory } from "@/features/courses/syllabus/filing";
import { normalizeTitle } from "@/shared/lib/text";
import type { CanvasAssignment, CanvasCourseData } from "./types";
import { studentCurrentScore } from "./types";
import type { IcsEvent } from "./ics";

export type AssignmentStatus = "upcoming" | "submitted" | "graded" | "missing" | "excused";
export type GradingMode = "weighted" | "points";

// ---------------------------------------------------------------------------
// Inputs
// ---------------------------------------------------------------------------

export interface LocalCategory {
  id: string;
  name: string;
  weight: number;
  dropLowest: number;
  canvasGroupId: string | null;
  canvasSnapshot: CategoryCanvasSnapshot | null;
}

/**
 * What Canvas says about the submission and the class, as the assignment columns store it. Canvas owns these
 * fields: they are overwritten every sync, with no snapshot and no review.
 */
export interface SubmissionDetail {
  submittedAt: Date | null;
  secondsLate: number | null;
  pointsDeducted: number | null;
  classMin: number | null;
  classQ1: number | null;
  classMedian: number | null;
  classQ3: number | null;
  classMax: number | null;
  classMean: number | null;
}

const DETAIL_KEYS = [
  "submittedAt",
  "secondsLate",
  "pointsDeducted",
  "classMin",
  "classQ1",
  "classMedian",
  "classQ3",
  "classMax",
  "classMean",
] as const satisfies readonly (keyof SubmissionDetail)[];

const EMPTY_DETAIL: SubmissionDetail = {
  submittedAt: null,
  secondsLate: null,
  pointsDeducted: null,
  classMin: null,
  classQ1: null,
  classMedian: null,
  classQ3: null,
  classMax: null,
  classMean: null,
};

const sameDetail = (a: SubmissionDetail, b: SubmissionDetail) =>
  DETAIL_KEYS.every((k) => {
    const x = a[k] instanceof Date ? (a[k] as Date).getTime() : a[k];
    const y = b[k] instanceof Date ? (b[k] as Date).getTime() : b[k];
    return x === y;
  });

export interface LocalAssignment {
  id: string;
  title: string;
  categoryId: string | null;
  dueAt: Date | null;
  pointsPossible: number;
  score: number | null;
  status: AssignmentStatus;
  neverDrop: boolean;
  canvasAssignmentId: string | null;
  canvasSnapshot: AssignmentCanvasSnapshot | null;
  /** What is stored now; missing means none (older callers and tests). */
  detail?: SubmissionDetail;
}

export interface LocalCourse {
  id: string;
  gradingMode: GradingMode;
  categories: LocalCategory[];
  assignments: LocalAssignment[];
  ruleDescriptions: string[];
  /**
   * A confirmed syllabus decides this course's categories, weights and drop
   * rules. Canvas then supplies scores, dates and points only: its groups
   * don't create or change categories, and new Canvas work is filed into the
   * syllabus's categories by name.
   */
  syllabusGoverned?: boolean;
}

/** Canvas's side, normalized from the API or the calendar feed. */
export interface RemoteGroup {
  canvasId: string;
  name: string;
  position: number;
  weight: number;
  dropLowest: number;
  dropHighest: number;
}

export interface RemoteAssignment {
  canvasId: string;
  title: string;
  groupCanvasId: string | null;
  dueAt: Date | null;
  /** Unknown (null) from the calendar feed. */
  pointsPossible: number | null;
  /** Grade fields are absent from the calendar feed. */
  grade: { score: number | null; status: AssignmentStatus; gradedAt: Date | null } | null;
  /** API only: submission time, lateness and class statistics. Absent from the calendar feed. */
  detail?: SubmissionDetail;
  neverDrop: boolean;
}

export interface RemoteCourse {
  source: "api" | "ics";
  /** API only: does Canvas weight assignment groups? */
  weighted: boolean | null;
  /** API only; null for the calendar feed. */
  groups: RemoteGroup[] | null;
  assignments: RemoteAssignment[];
  currentScore: number | null;
  /** Assignments not imported (ungraded or excluded from the final grade). */
  skipped: number;
}

// ---------------------------------------------------------------------------
// Normalizing Canvas data
// ---------------------------------------------------------------------------

export function submissionDetail(a: CanvasAssignment): SubmissionDetail {
  const s = a.submission;
  const c = a.score_statistics;
  return {
    submittedAt: s?.submitted_at ? new Date(s.submitted_at) : null,
    // Without a submission Canvas counts the seconds since the deadline (or sends nonsense for instructor-entered
    // grades), so lateness only means something for work that was handed in.
    secondsLate: s?.submitted_at && s.seconds_late != null ? Math.max(0, Math.round(s.seconds_late)) : null,
    pointsDeducted: s?.points_deducted ?? null,
    classMin: c?.min ?? null,
    classQ1: c?.lower_q ?? null,
    classMedian: c?.median ?? null,
    classQ3: c?.upper_q ?? null,
    classMax: c?.max ?? null,
    classMean: c?.mean ?? null,
  };
}

export function submissionStatus(a: CanvasAssignment): RemoteAssignment["grade"] {
  const s = a.submission;
  if (!s) return { score: null, status: "upcoming", gradedAt: null };
  const gradedAt = s.graded_at ? new Date(s.graded_at) : null;
  if (s.excused) return { score: null, status: "excused", gradedAt };
  if (s.score != null && s.workflow_state === "graded") return { score: s.score, status: "graded", gradedAt };
  if (s.missing) return { score: s.score ?? null, status: s.score != null ? "graded" : "missing", gradedAt };
  if (s.submitted_at || s.workflow_state === "submitted" || s.workflow_state === "pending_review")
    return { score: null, status: "submitted", gradedAt: null };
  return { score: null, status: "upcoming", gradedAt: null };
}

export function remoteFromApi(data: CanvasCourseData): RemoteCourse {
  const weighted = data.course.apply_assignment_group_weights;
  const neverDrop = new Set(data.groups.flatMap((g) => g.rules.never_drop));
  let skipped = 0;
  const assignments: RemoteAssignment[] = [];
  for (const g of data.groups) {
    for (const a of g.assignments) {
      if (!a.published || a.grading_type === "not_graded" || a.omit_from_final_grade) {
        skipped++;
        continue;
      }
      assignments.push({
        canvasId: a.id,
        title: a.name,
        groupCanvasId: a.assignment_group_id ?? g.id,
        dueAt: a.due_at ? new Date(a.due_at) : null,
        pointsPossible: a.points_possible ?? 0,
        grade: submissionStatus(a),
        detail: submissionDetail(a),
        neverDrop: neverDrop.has(a.id),
      });
    }
  }
  return {
    source: "api",
    weighted,
    groups: data.groups.map((g, i) => ({
      canvasId: g.id,
      name: g.name,
      position: g.position ?? i,
      weight: weighted ? (g.group_weight ?? 0) : 0,
      dropLowest: Math.max(0, Math.round(g.rules.drop_lowest)),
      dropHighest: Math.max(0, Math.round(g.rules.drop_highest)),
    })),
    assignments,
    currentScore: studentCurrentScore(data.course),
    skipped,
  };
}

/** Calendar-feed assignments for one Canvas course. All-day dates are due at 23:59 local. */
export function remoteFromIcs(events: IcsEvent[], canvasCourseId: string, dayEnd: (ymd: string) => Date): RemoteCourse {
  const seen = new Set<string>();
  const assignments: RemoteAssignment[] = [];
  for (const e of events) {
    if (e.kind !== "assignment" || e.canvasCourseId !== canvasCourseId || !e.canvasAssignmentId) continue;
    if (seen.has(e.canvasAssignmentId)) continue;
    seen.add(e.canvasAssignmentId);
    assignments.push({
      canvasId: e.canvasAssignmentId,
      title: e.title,
      groupCanvasId: null,
      dueAt: e.start.kind === "instant" ? e.start.at : dayEnd(e.start.ymd),
      pointsPossible: null,
      grade: null,
      neverDrop: false,
    });
  }
  return { source: "ics", weighted: null, groups: null, assignments, currentScore: null, skipped: 0 };
}

// ---------------------------------------------------------------------------
// Plan
// ---------------------------------------------------------------------------

export type ReviewKind = "due" | "points" | "score" | "category" | "removed";

export interface ReviewDraft {
  targetKey: string;
  kind: ReviewKind;
  message: string;
  payload: ReviewPayload;
}

export type ReviewPayload =
  | { kind: "due"; assignmentId: string; local: number | null; canvas: number | null }
  | { kind: "points"; assignmentId: string; local: number; canvas: number }
  | {
      kind: "score";
      assignmentId: string;
      local: { score: number | null; status: AssignmentStatus };
      canvas: { score: number | null; status: AssignmentStatus; gradedAt: number | null };
    }
  | { kind: "category"; categoryId: string; local: CategoryCanvasSnapshot; canvas: CategoryCanvasSnapshot }
  | { kind: "removed"; assignmentId: string };

export type AssignmentPatch = Partial<SubmissionDetail> & {
  categoryId?: string | null;
  /** Category inserted in this sync, by Canvas group id. */
  categoryCanvasGroupId?: string;
  dueAt?: Date | null;
  pointsPossible?: number;
  score?: number | null;
  status?: AssignmentStatus;
  gradedAt?: Date | null;
  neverDrop?: boolean;
  canvasAssignmentId?: string;
  canvasSnapshot?: AssignmentCanvasSnapshot;
};

export type AssignmentInsert = Partial<SubmissionDetail> & {
  canvasAssignmentId: string;
  title: string;
  categoryId: string | null;
  categoryCanvasGroupId: string | null;
  dueAt: Date | null;
  pointsPossible: number;
  score: number | null;
  status: AssignmentStatus;
  gradedAt: Date | null;
  neverDrop: boolean;
  source: "canvas" | "ics";
  canvasSnapshot: AssignmentCanvasSnapshot;
};

export interface CategoryInsert {
  canvasGroupId: string;
  name: string;
  weight: number;
  dropLowest: number;
  position: number;
  canvasSnapshot: CategoryCanvasSnapshot;
}

export interface SyncPlan {
  categoryInserts: CategoryInsert[];
  categoryUpdates: {
    id: string;
    set: Partial<Pick<LocalCategory, "weight" | "dropLowest" | "canvasGroupId" | "canvasSnapshot">>;
  }[];
  assignmentInserts: AssignmentInsert[];
  assignmentUpdates: { id: string; set: AssignmentPatch }[];
  rulesToAdd: string[];
  reviews: ReviewDraft[];
  /** Review targets checked this sync and found in agreement; open items for them can close. */
  clearedTargets: string[];
  course: { canvasCurrentScore?: number | null; gradingMode?: GradingMode };
  stats: { added: number; updated: number; conflicts: number; skipped: number };
}

const sameNumber = (a: number | null, b: number | null, eps = 1e-6) =>
  a === b || (a != null && b != null && Math.abs(a - b) < eps);
const ms = (d: Date | null) => (d ? d.getTime() : null);
const pts = (n: number) => `${Math.round(n * 100) / 100}`;

type Merge = "same" | "take" | "keep" | "conflict";

/**
 * Three-way merge of one field.
 * `base` undefined means never synced; `fillable` says the local value is
 * empty enough to take Canvas's without asking on first link.
 */
function merge<T>(local: T, remote: T, base: T | undefined, eq: (a: T, b: T) => boolean, fillable: boolean): Merge {
  if (eq(local, remote)) return "same";
  if (base === undefined) return fillable ? "take" : "conflict";
  if (eq(local, base)) return "take";
  if (eq(remote, base)) return "keep";
  return "conflict";
}

export interface ReconcileOptions {
  timezone: string;
  now: Date;
}

export function reconcileCourse(local: LocalCourse, remote: RemoteCourse, opts: ReconcileOptions): SyncPlan {
  const plan: SyncPlan = {
    categoryInserts: [],
    categoryUpdates: [],
    assignmentInserts: [],
    assignmentUpdates: [],
    rulesToAdd: [],
    reviews: [],
    clearedTargets: [],
    course: {},
    stats: { added: 0, updated: 0, conflicts: 0, skipped: remote.skipped },
  };
  const tz = opts.timezone;
  const day = (d: Date | null) =>
    d ? formatDay(ymdInTz(d, tz), { weekday: "short", month: "short", day: "numeric" }) : "no due date";

  // --- Categories (API only) ----------------------------------------------
  const categoryForGroup = new Map<string, { id: string } | { newGroup: string }>();
  if (remote.groups) {
    if (remote.source === "api") plan.course.canvasCurrentScore = remote.currentScore;
    if (local.categories.length === 0 && remote.weighted != null) {
      const mode: GradingMode = remote.weighted ? "weighted" : "points";
      if (mode !== local.gradingMode) plan.course.gradingMode = mode;
    }
    const weightsMatter = remote.weighted === true && (plan.course.gradingMode ?? local.gradingMode) === "weighted";
    const byGroupId = new Map(local.categories.filter((c) => c.canvasGroupId).map((c) => [c.canvasGroupId!, c]));
    const byName = new Map(local.categories.filter((c) => !c.canvasGroupId).map((c) => [normalizeTitle(c.name), c]));
    let position = local.categories.length;

    // A syllabus decides the structure; Canvas's groups don't create or change categories.
    const groupsToSync = local.syllabusGoverned ? [] : [...remote.groups].sort((a, b) => a.position - b.position);
    for (const g of groupsToSync) {
      const c = byGroupId.get(g.canvasId) ?? byName.get(normalizeTitle(g.name));
      const remoteSnap: CategoryCanvasSnapshot = { weight: g.weight, dropLowest: g.dropLowest };

      if (g.dropHighest > 0) {
        const rule = `Canvas drops the highest ${g.dropHighest === 1 ? "score" : `${g.dropHighest} scores`} in “${g.name}”. The grades here don't.`;
        if (!local.ruleDescriptions.includes(rule)) plan.rulesToAdd.push(rule);
      }

      if (!c) {
        plan.categoryInserts.push({
          canvasGroupId: g.canvasId,
          name: g.name,
          weight: g.weight,
          dropLowest: g.dropLowest,
          position: position++,
          canvasSnapshot: remoteSnap,
        });
        categoryForGroup.set(g.canvasId, { newGroup: g.canvasId });
        plan.stats.added++;
        continue;
      }
      byName.delete(normalizeTitle(c.name));
      categoryForGroup.set(g.canvasId, { id: c.id });
      const set: SyncPlan["categoryUpdates"][number]["set"] = {};
      if (c.canvasGroupId !== g.canvasId) set.canvasGroupId = g.canvasId;

      const targetKey = `category:${c.id}`;
      const localSnap: CategoryCanvasSnapshot = { weight: c.weight, dropLowest: c.dropLowest };
      const eq = (a: CategoryCanvasSnapshot, b: CategoryCanvasSnapshot) =>
        (!weightsMatter || sameNumber(a.weight, b.weight, 0.01)) && a.dropLowest === b.dropLowest;
      const m = merge(localSnap, remoteSnap, c.canvasSnapshot ?? undefined, eq, false);
      if (m === "take") {
        if (weightsMatter) set.weight = g.weight;
        set.dropLowest = g.dropLowest;
      }
      if (m === "conflict") {
        const parts: string[] = [];
        if (weightsMatter && !sameNumber(c.weight, g.weight, 0.01))
          parts.push(`weight ${pts(g.weight)}% on Canvas, ${pts(c.weight)}% here`);
        if (c.dropLowest !== g.dropLowest) parts.push(`drops lowest ${g.dropLowest} on Canvas, ${c.dropLowest} here`);
        plan.reviews.push({
          targetKey,
          kind: "category",
          message: `“${c.name}”: ${parts.join("; ")}.`,
          payload: { kind: "category", categoryId: c.id, local: localSnap, canvas: remoteSnap },
        });
      } else {
        plan.clearedTargets.push(targetKey);
        const prev = c.canvasSnapshot;
        if (!prev || prev.weight !== remoteSnap.weight || prev.dropLowest !== remoteSnap.dropLowest)
          set.canvasSnapshot = remoteSnap;
      }
      if (Object.keys(set).length) plan.categoryUpdates.push({ id: c.id, set });
      if (m === "take") plan.stats.updated++;
    }
  }

  // --- Assignments -----------------------------------------------------------
  const byCanvasId = new Map(
    local.assignments.filter((a) => a.canvasAssignmentId).map((a) => [a.canvasAssignmentId!, a]),
  );
  const unlinkedByTitle = new Map<string, LocalAssignment>();
  for (const a of local.assignments) {
    if (!a.canvasAssignmentId && !unlinkedByTitle.has(normalizeTitle(a.title)))
      unlinkedByTitle.set(normalizeTitle(a.title), a);
  }
  const remoteIds = new Set(remote.assignments.map((r) => r.canvasId));

  const categoryRef = (groupId: string | null): { categoryId: string | null; categoryCanvasGroupId: string | null } => {
    const ref = groupId ? categoryForGroup.get(groupId) : undefined;
    if (!ref) return { categoryId: null, categoryCanvasGroupId: null };
    return "id" in ref
      ? { categoryId: ref.id, categoryCanvasGroupId: null }
      : { categoryId: null, categoryCanvasGroupId: ref.newGroup };
  };

  // Where work from Canvas goes. Usually the category for its Canvas group; when a syllabus
  // governs the course, the syllabus category that fits by name (weighted courses: only
  // categories that carry weight, since work in a 0% one would count for nothing).
  const groupName = new Map((remote.groups ?? []).map((g) => [g.canvasId, g.name]));
  const fileTargets = local.categories.filter((c) => local.gradingMode !== "weighted" || c.weight > 0);
  const refFor = (title: string, groupId: string | null) =>
    local.syllabusGoverned
      ? {
          categoryId: suggestCategory(title, groupId ? (groupName.get(groupId) ?? null) : null, fileTargets),
          categoryCanvasGroupId: null,
        }
      : categoryRef(groupId);

  for (const r of remote.assignments) {
    const snapOf = (): AssignmentCanvasSnapshot => ({
      dueAt: ms(r.dueAt),
      pointsPossible: r.pointsPossible,
      score: r.grade?.score ?? null,
      status: r.grade?.status ?? null,
    });
    const a = byCanvasId.get(r.canvasId) ?? unlinkedByTitle.get(normalizeTitle(r.title));

    if (!a) {
      const ref = refFor(r.title, r.groupCanvasId);
      plan.assignmentInserts.push({
        canvasAssignmentId: r.canvasId,
        title: r.title,
        ...ref,
        dueAt: r.dueAt,
        pointsPossible: r.pointsPossible ?? 0,
        score: r.grade?.score ?? null,
        status: r.grade?.status ?? "upcoming",
        gradedAt: r.grade?.score != null ? (r.grade.gradedAt ?? opts.now) : null,
        neverDrop: r.neverDrop,
        source: remote.source === "api" ? "canvas" : "ics",
        canvasSnapshot: snapOf(),
        ...r.detail,
      });
      plan.stats.added++;
      continue;
    }
    unlinkedByTitle.delete(normalizeTitle(a.title));

    const set: AssignmentPatch = {};
    const base = a.canvasSnapshot;
    const snap: AssignmentCanvasSnapshot = {
      dueAt: base?.dueAt ?? null,
      pointsPossible: base?.pointsPossible ?? null,
      score: base?.score ?? null,
      status: base?.status ?? null,
    };
    if (a.canvasAssignmentId !== r.canvasId) set.canvasAssignmentId = r.canvasId;
    let changed = false;

    // Due date
    {
      const key = `assignment:${a.id}:due`;
      const sameDay = !!a.dueAt && !!r.dueAt && ymdInTz(a.dueAt, tz) === ymdInTz(r.dueAt, tz);
      const m = merge(
        ms(a.dueAt),
        ms(r.dueAt),
        base ? base.dueAt : undefined,
        (x, y) => x === y,
        a.dueAt == null || sameDay,
      );
      if (m === "conflict") {
        plan.reviews.push({
          targetKey: key,
          kind: "due",
          message: `“${a.title}”: Canvas says due ${day(r.dueAt)}, you have ${day(a.dueAt)}.`,
          payload: { kind: "due", assignmentId: a.id, local: ms(a.dueAt), canvas: ms(r.dueAt) },
        });
      } else {
        plan.clearedTargets.push(key);
        snap.dueAt = ms(r.dueAt);
        if (m === "take") {
          set.dueAt = r.dueAt;
          changed = true;
        }
      }
    }

    // Points possible (API only)
    if (r.pointsPossible != null) {
      const key = `assignment:${a.id}:points`;
      const baseP = base && base.pointsPossible != null ? base.pointsPossible : undefined;
      const m = merge<number>(a.pointsPossible, r.pointsPossible, baseP, (x, y) => sameNumber(x, y), a.score == null);
      if (m === "conflict") {
        plan.reviews.push({
          targetKey: key,
          kind: "points",
          message: `“${a.title}”: Canvas says out of ${pts(r.pointsPossible)} points, you have ${pts(a.pointsPossible)}.`,
          payload: { kind: "points", assignmentId: a.id, local: a.pointsPossible, canvas: r.pointsPossible },
        });
      } else {
        plan.clearedTargets.push(key);
        snap.pointsPossible = r.pointsPossible;
        if (m === "take") {
          set.pointsPossible = r.pointsPossible;
          changed = true;
        }
      }
    }

    // Score and status (API only)
    if (r.grade) {
      const g = r.grade;
      const key = `assignment:${a.id}:score`;
      type Grade = { score: number | null; status: AssignmentStatus | null };
      const eq = (x: Grade, y: Grade) => sameNumber(x.score, y.score) && x.status === y.status;
      const baseG = base && base.status != null ? { score: base.score, status: base.status } : undefined;
      const m = merge<Grade>(
        { score: a.score, status: a.status },
        { score: g.score, status: g.status },
        baseG,
        eq,
        a.score == null && a.status !== "excused",
      );
      if (m === "conflict") {
        const outOf = r.pointsPossible ?? a.pointsPossible;
        const show = (x: Grade) =>
          x.score != null ? `a score of ${pts(x.score)}/${pts(outOf)}` : `it as ${x.status ?? "ungraded"}`;
        plan.reviews.push({
          targetKey: key,
          kind: "score",
          message: `“${a.title}”: Canvas has ${show(g)}, you have ${show({ score: a.score, status: a.status })}.`,
          payload: {
            kind: "score",
            assignmentId: a.id,
            local: { score: a.score, status: a.status },
            canvas: { score: g.score, status: g.status, gradedAt: ms(g.gradedAt) },
          },
        });
      } else {
        plan.clearedTargets.push(key);
        snap.score = g.score;
        snap.status = g.status;
        if (m === "take") {
          set.score = g.score;
          set.status = g.status;
          set.gradedAt = g.score != null ? (g.gradedAt ?? opts.now) : null;
          changed = true;
        }
      }
    }

    // Category: fill in when missing locally; never move an assigned one.
    if (a.categoryId == null && r.groupCanvasId) {
      const ref = refFor(a.title, r.groupCanvasId);
      if (ref.categoryId) set.categoryId = ref.categoryId;
      else if (ref.categoryCanvasGroupId) set.categoryCanvasGroupId = ref.categoryCanvasGroupId;
      if (ref.categoryId || ref.categoryCanvasGroupId) changed = true;
    }
    if (remote.source === "api" && a.neverDrop !== r.neverDrop) {
      set.neverDrop = r.neverDrop;
      changed = true;
    }

    // Submission and class details: Canvas's word, copied whenever it differs. Not a "change" for the sync summary.
    if (r.detail && !sameDetail(a.detail ?? EMPTY_DETAIL, r.detail)) Object.assign(set, r.detail);

    const snapChanged = JSON.stringify(snap) !== JSON.stringify(base ?? null);
    if (snapChanged) set.canvasSnapshot = snap;
    if (Object.keys(set).length) plan.assignmentUpdates.push({ id: a.id, set });
    if (changed) plan.stats.updated++;
  }

  // Linked assignments Canvas no longer lists (API only, and only when Canvas returned something).
  if (remote.source === "api" && remote.assignments.length > 0) {
    for (const a of local.assignments) {
      if (a.canvasAssignmentId && !remoteIds.has(a.canvasAssignmentId)) {
        plan.reviews.push({
          targetKey: `assignment:${a.id}:removed`,
          kind: "removed",
          message: `“${a.title}” is no longer on Canvas (deleted, unpublished or excluded from grading).`,
          payload: { kind: "removed", assignmentId: a.id },
        });
      } else if (a.canvasAssignmentId) {
        plan.clearedTargets.push(`assignment:${a.id}:removed`);
      }
    }
  }

  plan.stats.conflicts = plan.reviews.length;
  return plan;
}
