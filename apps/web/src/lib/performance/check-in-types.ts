export const moods = ["Struggling", "Low", "Okay", "Good", "Great"] as const;
export const workloads = ["Light", "Balanced", "Heavy"] as const;
export type Schedule = {
  enabled: boolean;
  frequency: "weekly" | "fortnightly" | "monthly";
  reminderDays: null | 0 | 1 | 2;
  questions: string[];
};
export type CheckInPerson = { id: string; name: string };
export type CheckInTask = {
  id: string;
  text: string;
  owner: CheckInPerson;
  due: string;
  done: boolean;
};
export type CheckInEntry = {
  id: string;
  start: string;
  due: string;
  status: "draft" | "submitted" | "in_review" | "completed" | "legacy";
  questions: string[];
  answers: string[];
  mood: string;
  workload: string;
  support: boolean;
  feedback: string;
  tasks: CheckInTask[];
  author: string;
};
export type CheckInMember = CheckInPerson & {
  start: string;
  due: string;
  current: CheckInEntry | null;
  history: CheckInEntry[];
};
export type CheckInData = {
  portal: "employee" | "manager" | "hr";
  today: string;
  viewer: CheckInPerson | null;
  manager: CheckInPerson | null;
  settings: Schedule;
  members: CheckInMember[];
  tasks: CheckInTask[];
  goal: { name: string; progress: number; due: string | null } | null;
  departments: { name: string; total: number; completed: number }[];
};
export type CheckInCommand =
  | {
      type: "save";
      submit: boolean;
      start: string;
      due: string;
      questions: string[];
      answers: string[];
      mood: string;
      workload: string;
      support: boolean;
    }
  | { type: "review"; id: string; feedback: string; complete: boolean }
  | { type: "addTask"; id: string; text: string; ownerId: string; due: string }
  | { type: "toggleTask"; id: string; done: boolean }
  | { type: "remind"; employeeId: string }
  | { type: "settings"; settings: Schedule };
export type CheckInResult = { error?: string; success?: string };
