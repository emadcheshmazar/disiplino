import * as calendarRepository from "@/features/storage/repositories/calendar-repository";
import * as dailyJournalRepository from "@/features/storage/repositories/daily-journal-repository";
import * as goalRepository from "@/features/storage/repositories/goal-repository";
import * as habitRepository from "@/features/storage/repositories/habit-repository";
import * as notificationSettingsRepository from "@/features/storage/repositories/notification-settings-repository";
import * as profileRepository from "@/features/storage/repositories/profile-repository";
import * as reportRepository from "@/features/storage/repositories/report-repository";
import * as taskRepository from "@/features/storage/repositories/task-repository";

export const repositories = {
  tasks: taskRepository,
  habits: habitRepository,
  goals: goalRepository,
  calendar: calendarRepository,
  dailyJournal: dailyJournalRepository,
  reports: reportRepository,
  profile: profileRepository,
  notifications: notificationSettingsRepository,
};

export type Repositories = typeof repositories;
