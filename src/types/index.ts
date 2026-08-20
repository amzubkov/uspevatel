export type Category = 'IN' | 'DAY' | 'LATER' | 'CONTROL' | 'MAYBE';

export interface Task {
  id: string;
  subject: string;
  action: string;
  category: Category;
  contextCategory?: string;
  project?: string;
  notes: string;
  startDate?: string; // ISO string
  priority: 'super' | 'high' | 'normal' | 'low';
  isRecurring: boolean;
  recurDays?: number[]; // [1,3,5] = Mon,Wed,Fri
  completed: boolean;
  completedAt?: string;
  deadline?: string; // ISO string
  createdAt: string;
  updatedAt: string;
  reminderAt?: string; // ISO string for scheduled notification
  imageBase64?: string; // base64 data URI from DB BLOB
  goalType?: 'day' | 'week' | 'month' | 'quarter' | 'year';
}

export interface Project {
  id: string;
  name: string; // UPPERCASE
  isCurrent: boolean;
  notes: string;
}

export interface WeekStats {
  weekStart: string;
  totalCompleted: number;
  projectCompleted: number;
  ratio: number;
  diaryEntry: string;
}

export interface Settings {
  contextCategories: string[];
  dailyReminderTime: string; // "HH:mm"
  weeklyReminderTime: string;
  weeklyReminderDay: number; // 0=Sun
  theme: 'light' | 'dark';
  fontSize: number; // 12-20, default 15
  navBarPadding: boolean; // extra bottom padding for devices with on-screen nav buttons
  city: string; // prodoctorov slug, e.g. "moskva", "spb"
  // Training points: charge per set (default, matches how volume research
  // counts) or per rep. See utils/points.ts.
  pointsUnit: 'set' | 'rep';
}

export const CATEGORY_LABELS: Record<Category, string> = {
  IN: 'In',
  DAY: 'Day',
  LATER: 'Later',
  CONTROL: 'Control',
  MAYBE: 'MAYBE',
};

export const CATEGORY_SHORT: Record<Category, string> = {
  IN: 'IN',
  DAY: 'DAY',
  LATER: 'LATER',
  CONTROL: 'CTRL',
  MAYBE: 'MAYBE',
};
