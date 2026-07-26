import { describe, expect, it } from "vitest";

import {
  complete,
  createLifecycleState,
  createOneOffPlannedToday,
  listReviewPairs,
  listTodayPairs,
  resolveReview,
  rollover,
} from "@/features/tasks/domain/task-lifecycle";
import { TaskDayStatus, TaskStatus } from "@/features/tasks/domain/task-domain";

describe("task lifecycle", () => {
  it("creates a one-off planned for today, completes it, rolls over, and resolves review", () => {
    const profileId = crypto.randomUUID();
    const state = createLifecycleState([], [], []);
    const { task, occurrence } = createOneOffPlannedToday(state, {
      profileId,
      title: "Write tests",
      day: "2026-07-20",
    });

    expect(task.status).toBe(TaskStatus.TODAY_OPEN);
    expect(listTodayPairs(state, profileId, "2026-07-20")).toHaveLength(1);

    complete(state, profileId, task.id, "2026-07-20", occurrence.id);
    expect(state.tasks.get(task.id)?.status).toBe(TaskStatus.COMPLETED);
    expect(state.occurrences.get(occurrence.id)?.status).toBe(TaskDayStatus.COMPLETED);

    // Reopen path for rollover coverage: create another open task and leave it past.
    const second = createOneOffPlannedToday(state, {
      profileId,
      title: "Carry me",
      day: "2026-07-20",
    });
    expect(rollover(state, profileId, "2026-07-21")).toBe(1);
    expect(state.tasks.get(second.task.id)?.status).toBe(TaskStatus.REVIEW_PENDING);
    expect(state.occurrences.get(second.occurrence.id)?.status).toBe(
      TaskDayStatus.CLOSED_PENDING_REVIEW,
    );
    expect(listReviewPairs(state, profileId)).toHaveLength(1);

    resolveReview(state, profileId, second.task.id, "not_needed", second.occurrence.id);
    expect(state.tasks.get(second.task.id)?.status).toBe(TaskStatus.NOT_NEEDED);
    expect(state.occurrences.get(second.occurrence.id)?.status).toBe(TaskDayStatus.NOT_NEEDED);
  });
});
