import { describe, expect, it } from "vitest";

import { isScheduledForDay } from "@/features/habits/domain/habit-domain";
import { calculateStreak } from "@/features/habits/domain/habit-queries";

describe("habit streaks and schedule", () => {
  it("counts consecutive completed scheduled days", () => {
    const completed = new Set(["2026-07-20", "2026-07-21"]);
    expect(calculateStreak(completed, "daily", [], "2026-07-21")).toBe(2);
    expect(calculateStreak(new Set(["2026-07-20"]), "daily", [], "2026-07-21")).toBe(0);
  });

  it("skips unscheduled weekdays for weekly habits", () => {
    // Monday + Wednesday
    expect(isScheduledForDay("weekly", [0, 2], "2026-07-20")).toBe(true);
    expect(isScheduledForDay("weekly", [0, 2], "2026-07-21")).toBe(false);

    const completed = new Set(["2026-07-20", "2026-07-22"]);
    expect(calculateStreak(completed, "weekly", [0, 2], "2026-07-22")).toBe(2);
    // Tuesday is unscheduled; streak anchors to Monday and still counts consecutive scheduled days.
    expect(calculateStreak(completed, "weekly", [0, 2], "2026-07-21")).toBe(1);
  });
});
