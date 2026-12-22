export const categories = ["Compliance", "Safety", "Onboarding", "Skills", "General"] as const;
export type Category = (typeof categories)[number];
export type CourseStatus = "draft" | "published" | "archived";
export type LearningPortal = "employee" | "manager" | "hr";

export type Question = { id?: string; prompt: string; options: string[]; answer?: number };

export type Lesson = {
  id: string;
  title: string;
  body: string;
  resourceUrl: string | null;
  completed?: boolean;
  questions: Question[];
};

type CourseDetails = {
  id: string;
  title: string;
  description: string;
  category: Category;
  duration: string;
  mandatory: boolean;
};

export type EmployeeCourse = CourseDetails & {
  status: CourseStatus;
  dueOn: string | null;
  completedOn: string | null;
  lessons: Lesson[];
};

export type CatalogueCourse = CourseDetails & { lessonCount: number };

export type EmployeeLearningData = {
  portal: "employee";
  today: string;
  courses: EmployeeCourse[];
  catalogue: CatalogueCourse[];
};

export type TeamRow = {
  employeeId: string;
  name: string;
  courseId: string;
  title: string;
  mandatory: boolean;
  dueOn: string | null;
  lessonCount: number;
  completedCount: number;
  completedOn: string | null;
  remindedOn: string | null;
  canRemind: boolean;
};

export type ManagerLearningData = {
  portal: "manager";
  today: string;
  members: number;
  team: TeamRow[];
};

export type HrCourse = CourseDetails & {
  status: CourseStatus;
  enrolled: number;
  completed: number;
  overdue: number;
  lessons: Lesson[];
};

export type HrLearningData = {
  portal: "hr";
  today: string;
  courses: HrCourse[];
  departments: { id: string; name: string }[];
  employees: { id: string; name: string; number: string; departmentId: string | null }[];
  assignments: {
    id: string;
    course: string;
    audience: "all" | "department" | "people";
    department: string | null;
    count: number;
    dueOn: string | null;
  }[];
  completion: { name: string; total: number; completed: number; overdue: number }[];
};

export type LearningData = EmployeeLearningData | ManagerLearningData | HrLearningData;

export type DraftQuestion = { prompt: string; options: string[]; answer: number };
export type DraftLesson = {
  id?: string;
  title: string;
  body: string;
  resourceUrl: string;
  questions: DraftQuestion[];
};
export type CourseDraft = {
  id?: string;
  title: string;
  description: string;
  category: Category;
  duration: string;
  mandatory: boolean;
  status: CourseStatus;
  lessons: DraftLesson[];
};

export type LearningCommand =
  | { type: "enrol"; courseId: string }
  | { type: "check"; lessonId: string; answers: number[] }
  | { type: "complete"; lessonId: string; answers: number[] }
  | { type: "remind"; employeeId: string; courseId: string }
  | { type: "save"; course: CourseDraft }
  | {
      type: "assign";
      courseId: string;
      audience: "all" | "department" | "people";
      departmentId?: string;
      employeeIds?: string[];
      dueOn?: string;
      notify: boolean;
    };

export type LearningResult = {
  error?: string;
  success?: string;
  passed?: boolean;
  correct?: number;
  total?: number;
  courseComplete?: boolean;
  id?: string;
  count?: number;
};

export type LearningStatus = "Complete" | "Overdue" | "In progress" | "Not started";

export function learningStatus(
  done: number,
  total: number,
  dueOn: string | null,
  today: string,
): LearningStatus {
  if (total > 0 && done >= total) return "Complete";
  if (dueOn && dueOn < today) return "Overdue";
  return done > 0 ? "In progress" : "Not started";
}

export const isId = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
