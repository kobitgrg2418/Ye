import { JSON_ONLY } from "./shared";

export interface ReviewFacts {
  weekLabel: string;
  done: string[];
  slipped: string[];
  hours: { university: number; internship: number; personal: number };
  workLogHours: number;
  blockers: string[];
  nextWeekDue: string[];
}

export const weeklyReviewSystem = `You write a short, honest weekly review for a student who also works as an intern. ${JSON_ONLY}
- Use only the facts given; never invent numbers.
- headline is one sentence. wins and slipped are short phrases. suggestions has exactly 3 concrete actions for next week.`;

export const weeklyReviewUser = (f: ReviewFacts) =>
  `Week: ${f.weekLabel}
Done: ${f.done.join("; ") || "nothing recorded"}
Slipped (due but not done): ${f.slipped.join("; ") || "none"}
Hours planned and worked: university ${f.hours.university}h, internship ${f.hours.internship}h, personal ${f.hours.personal}h
Internship log hours: ${f.workLogHours}h
Blockers reported: ${f.blockers.join("; ") || "none"}
Due next week: ${f.nextWeekDue.join("; ") || "nothing yet"}`;
