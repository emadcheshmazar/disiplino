import { describe, expect, it } from "vitest";

import { isScheduledForDay } from "@/features/tasks/domain/task-domain";

describe("isScheduledForDay", () => {
  it("treats daily schedules as every day", () => {
    expect(isScheduledForDay("daily", [], "2026-07-20")).toBe(true);
    expect(isScheduledForDay("daily", [1, 2], "2026-07-21")).toBe(true);
  });

  it("matches weekly schedules with Monday=0 weekdays", () => {
    // 2026-07-20 is Monday
    expect(isScheduledForDay("weekly", [0, 2], "2026-07-20")).toBe(true);
    expect(isScheduledForDay("weekly", [0, 2], "2026-07-21")).toBe(false);
    expect(isScheduledForDay("weekly", [0, 2], "2026-07-22")).toBe(true);
  });

  it("returns false without a schedule", () => {
    expect(isScheduledForDay(null, [0], "2026-07-20")).toBe(false);
    expect(isScheduledForDay(undefined, [], "2026-07-20")).toBe(false);
  });
});
