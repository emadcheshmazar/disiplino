"use client";

import { HabitSection } from "@/features/workspace/components/today-companion-sections";

export function HabitsPage({ day, onError }: Readonly<{ day: string; onError: () => void }>) {
  return <HabitSection day={day} onError={onError} />;
}
