"use client";

import type { ReactNode } from "react";

import type { Task } from "@/features/identity/types";
import { useAppPreferences } from "@/features/preferences/preferences-provider";
import { JournalCard } from "@/features/workspace/components/journal-card";
import { HabitChecklist, useTodayHabits } from "@/features/workspace/components/today-companion-sections";
import { TodayProgress } from "@/features/workspace/components/today-progress";

interface TodayPageProps {
  day: string;
  isLoading: boolean;
  tasks: Task[];
  children: ReactNode;
  onError: () => void;
  onJournalError: (message?: string) => void;
  onNotice: (message: string) => void;
}

export function TodayPage({
  day,
  isLoading,
  tasks,
  children,
  onError,
  onJournalError,
  onNotice,
}: Readonly<TodayPageProps>) {
  const { t } = useAppPreferences();
  const { habits, values, setValues, toggle, saveValue } = useTodayHabits(day, onError);
  /* A refresh after ticking a task must not swap the layout, or the page jumps
     under the finger. So the list keeps what it already shows and only a first,
     empty load says "loading". */
  const isFirstLoad = isLoading && tasks.length === 0;

  return (
    <div className="today-page">
      {tasks.length ? <TodayProgress tasks={tasks} /> : null}
      <section className="workspace-section" aria-labelledby="today-tasks-title">
        <div className="workspace-section__heading">
          <h2 id="today-tasks-title">{t("tasks")}</h2>
        </div>
        {isFirstLoad ? <p className="workspace-loading">{t("loadingTasks")}</p> : null}
        {!isLoading && tasks.length === 0 ? <p className="workspace-empty">{t("emptyToday")}</p> : children}
      </section>
      <section className="workspace-section" aria-labelledby="today-habits-title">
        <div className="workspace-section__heading">
          <h2 id="today-habits-title">{t("todayHabitsTitle")}</h2>
        </div>
        {habits.length ? (
          <HabitChecklist
            habits={habits}
            values={values}
            onValueChange={(habitId, value) => setValues((current) => ({ ...current, [habitId]: value }))}
            onToggle={(habit) => void toggle(habit)}
            onSaveValue={(habit) => void saveValue(habit)}
          />
        ) : (
          <p className="workspace-empty">{t("noHabitsToday")}</p>
        )}
      </section>
      <section className="workspace-section" aria-labelledby="today-journal-title">
        <div className="workspace-section__heading">
          <h2 id="today-journal-title">{t("journal")}</h2>
        </div>
        <JournalCard day={day} onError={onJournalError} onNotice={onNotice} />
      </section>
    </div>
  );
}
