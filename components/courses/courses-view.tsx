"use client";

import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { WEEKDAYS } from "@/lib/constants";
import { useCourses } from "@/lib/hooks";
import { formatLocal, relativeDue } from "@/lib/time";
import type { AssessmentDto, CourseDto } from "@/lib/types";
import { titleCase } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/card";
import { Stagger, StaggerItem } from "@/components/motion/fade-up";
import { ProgressRing } from "@/components/motion/progress";
import { useUI } from "@/components/layout/ui-context";
import { AssessmentDialog, CourseDialog } from "./course-forms";

export function CoursesView({ initial }: { initial: CourseDto[] }) {
  const ui = useUI();
  const { data } = useCourses(initial);
  const courses = data ?? initial;
  const [course, setCourse] = useState<{ course?: CourseDto } | null>(null);
  const [assessment, setAssessment] = useState<{ courseId: string; assessment?: AssessmentDto } | null>(null);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="t-caption">Courses</p>
          <h1 className="t-large mt-2">Your modules.</h1>
        </div>
        <Button onClick={() => setCourse({})}><Plus className="size-4" /> New module</Button>
      </div>

      {courses.length === 0 ? (
        <Card><EmptyState text="No modules yet. Add one with its weekly timetable." action={<Button variant="soft" size="sm" onClick={() => setCourse({})}>New module</Button>} /></Card>
      ) : (
        <Stagger className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {courses.map((c) => {
            const weight = c.assessments.reduce((n, a) => n + a.weight, 0);
            return (
              <StaggerItem key={c.id}>
                <Card className="h-full">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="t-caption">{c.code || "Module"}</p>
                      <h2 className="t-title mt-1">{c.name}</h2>
                      <p className="t-callout mt-1">{c.lecturer || "No lecturer set"}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <ProgressRing value={weight} size={48} stroke={5} track="var(--muted)" arc="var(--ink)" title={`Assessment weights add up to ${weight}%`}>
                        <span className="text-[11px] font-medium tnum">{weight}%</span>
                      </ProgressRing>
                      <Button variant="soft" size="icon" aria-label={`Edit ${c.name}`} onClick={() => setCourse({ course: c })}><Pencil className="size-4" strokeWidth={1.5} /></Button>
                    </div>
                  </div>

                  <div className="mt-5 flex flex-wrap gap-2">
                    {c.slots.length === 0 && <span className="t-callout">No timetable slots.</span>}
                    {c.slots.map((s) => (
                      <Badge key={s.eventId} className="h-7 font-mono text-[11px] tnum">{WEEKDAYS[s.weekday]} {s.start}-{s.end} · {s.kind}{s.room ? ` · ${s.room}` : ""}</Badge>
                    ))}
                  </div>

                  <div className="divider my-5" />
                  <div className="mb-1 flex items-center justify-between">
                    <h3 className="t-headline">Assessments</h3>
                    <Button variant="ghost" size="sm" onClick={() => setAssessment({ courseId: c.id })}><Plus className="size-3.5" /> Add</Button>
                  </div>
                  <ul className="divide-y divide-line">
                    {c.assessments.map((a) => {
                      const due = relativeDue(a.dueAt);
                      return (
                        <li key={a.id} className="flex items-center gap-3 py-3">
                          <button className="min-w-0 flex-1 text-left" onClick={() => setAssessment({ courseId: c.id, assessment: a })}>
                            <span className="block truncate text-[14px] font-medium">{a.title}</span>
                            <span className="t-callout">{titleCase(a.kind)} · {formatLocal(a.dueAt, "EEE d MMM, HH:mm")}</span>
                          </button>
                          <span className="flex w-[7.5rem] shrink-0 justify-end">
                            {a.done ? <Badge tone="optimal">Submitted</Badge> : <Badge tone={due.level === "overdue" ? "low" : due.level === "later" ? "neutral" : "watch"}>{due.level === "overdue" ? "Overdue" : due.label}</Badge>}
                          </span>
                          <span className="w-10 text-right text-[14px] font-medium tnum">{a.weight}%</span>
                          <span className="flex w-14 shrink-0 justify-end">
                          {!a.done && (
                            <Button variant="ghost" size="sm" aria-label={`Create a task for ${a.title}`} onClick={() => ui.openTask({ defaults: { title: a.title, courseId: c.id, type: a.kind === "exam" ? "exam_prep" : "assignment", dueAt: a.dueAt } })}>
                              Plan
                            </Button>
                          )}
                          </span>
                        </li>
                      );
                    })}
                    {c.assessments.length === 0 && <li className="t-callout py-4">No assessments yet.</li>}
                  </ul>
                </Card>
              </StaggerItem>
            );
          })}
        </Stagger>
      )}

      <CourseDialog open={!!course} course={course?.course} onClose={() => setCourse(null)} />
      <AssessmentDialog state={assessment} onClose={() => setAssessment(null)} />
    </div>
  );
}
