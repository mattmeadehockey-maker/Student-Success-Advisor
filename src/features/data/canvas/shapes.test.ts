/**
 * Shapes seen in a real Canvas instance (values invented): extra fields,
 * `rules: {}`, `excused: null`, no `score` key on unposted submissions,
 * null due dates, term-prefixed course codes, courses with hidden grades.
 */
import { describe, expect, it } from "vitest";
import { courseCodeKey, displayCourse, suggestLink } from "./links";
import { remoteFromApi } from "./reconcile";
import { CanvasAssignmentGroupSchema, CanvasCourseSchema } from "./types";

const course = CanvasCourseSchema.parse({
  id: 4000001,
  name: "2026F-01:PRINCIPLES OF MARKETING",
  course_code: "2026Fall-MKT2000-01",
  start_at: "2026-08-11T05:00:00Z",
  default_view: "wiki",
  term: { id: 9, name: "2026Fall", start_at: "2026-08-11T05:00:00Z", end_at: "2027-01-09T03:59:59Z" },
  apply_assignment_group_weights: true,
  calendar: { ics: "https://example.instructure.com/feeds/calendars/course_x.ics" },
  enrollments: [
    {
      type: "student",
      role: "StudentEnrollment",
      enrollment_state: "active",
      computed_current_grade: null,
      computed_current_score: 87.31,
      computed_final_score: 56.75,
    },
  ],
  hide_final_grades: false,
});

const lti = {
  submission_types: ["external_tool"],
  external_tool_tag_attributes: { url: "https://lti.example" },
  settings: { lockdown_browser: {} },
  muted: true,
  post_manually: true,
  workflow_state: "published",
};

const groups = [
  {
    id: 70001,
    name: "Exam",
    position: 1,
    group_weight: 25.0,
    sis_source_id: null,
    integration_data: {},
    rules: {},
    any_assignment_in_closed_grading_period: false,
    assignments: [
      {
        ...lti,
        id: 80001,
        name: "Exam: Lockdown Required",
        points_possible: 100.0,
        grading_type: "percent",
        due_at: null,
        lock_at: "2026-10-24T00:00:00Z",
        assignment_group_id: 70001,
        omit_from_final_grade: false,
        published: true,
        submission: {
          score: 79.0,
          grade: "79%",
          excused: null,
          workflow_state: "graded",
          submitted_at: "2026-10-05T13:38:04Z",
          graded_at: "2026-10-09T22:36:46Z",
          late: false,
          missing: false,
          posted_at: "2026-10-12T17:17:38Z",
        },
      },
    ],
  },
  {
    id: 70002,
    name: "Homework",
    position: 2,
    group_weight: 0.0,
    rules: {},
    assignments: [
      {
        ...lti,
        id: 80002,
        name: "Homework: Clustering",
        points_possible: 20.0,
        grading_type: "points",
        due_at: "2026-12-07T04:59:59Z",
        assignment_group_id: 70002,
        published: true,
        // Unposted: Canvas omits `score` entirely.
        submission: {
          excused: null,
          workflow_state: "pending_review",
          submitted_at: "2026-12-02T20:32:08Z",
          graded_at: "2026-12-02T20:32:09Z",
          missing: false,
          posted_at: null,
        },
      },
    ],
  },
].map((g) => CanvasAssignmentGroupSchema.parse(g));

describe("real Canvas shapes", () => {
  it("parse and map without losing grades or inventing them", () => {
    const remote = remoteFromApi({ course, groups });
    expect(remote.weighted).toBe(true);
    expect(remote.currentScore).toBe(87.31);
    expect(remote.groups?.map((g) => [g.name, g.weight, g.dropLowest, g.dropHighest])).toEqual([
      ["Exam", 25, 0, 0],
      ["Homework", 0, 0, 0],
    ]);
    const [exam, hw] = remote.assignments;
    expect(exam).toMatchObject({ dueAt: null, pointsPossible: 100, grade: { score: 79, status: "graded" } });
    expect(hw.grade).toEqual({ score: null, status: "submitted", gradedAt: null });
  });

  it("handles a course whose grades are hidden", () => {
    const hidden = CanvasCourseSchema.parse({
      id: 4000002,
      name: "Bystander Intervention",
      course_code: "Fall2026BystanderIntervention",
      term: { name: "Default Term", start_at: null },
      enrollments: [{ type: "student", enrollment_state: "active" }],
      hide_final_grades: true,
    });
    expect(remoteFromApi({ course: hidden, groups: [] }).currentScore).toBeNull();
  });

  it("reads subject + number out of semester-prefixed codes", () => {
    expect(courseCodeKey("2026Fall-MKT2000-01")).toBe("mkt2000");
    expect(courseCodeKey("MKT 2000")).toBe("mkt2000");
    expect(courseCodeKey("CHEM-201-01")).toBe("chem201");
    expect(
      suggestLink({ courseCode: "2026Fall-FIN3520-01", name: "x" }, [
        { id: "f", code: "FIN 3520", canvasCourseId: null },
      ]),
    ).toBe("f");

    expect(displayCourse("2026Fall-MKT2000-01", "2026F-01:PRINCIPLES OF MARKETING")).toEqual({
      code: "MKT 2000",
      name: "PRINCIPLES OF MARKETING",
    });
    expect(displayCourse("BIO 110", "Intro Biology")).toEqual({ code: "BIO 110", name: "Intro Biology" });
    // No subject + number: keep Canvas's text.
    expect(displayCourse("Fall2026BystanderIntervention", "Fall2026 Bystander Intervention")).toEqual({
      code: "Fall2026BystanderIntervention",
      name: "Fall2026 Bystander Intervention",
    });
    expect(displayCourse("GRP-EduAbroad-2026-Sp", "Group: Education Abroad - Spring 2026").name).toBe(
      "Group: Education Abroad - Spring 2026",
    );
  });
});
