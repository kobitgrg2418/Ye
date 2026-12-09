import { TasksView } from "@/components/tasks/tasks-view";
import { serverGet } from "@/lib/api/server";
import type { CourseDto, TaskDto } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tasks · ye" };

export default async function TasksPage() {
  const [tasks, courses] = await Promise.all([
    serverGet<{ tasks: TaskDto[] }>("/api/tasks"),
    serverGet<{ courses: CourseDto[] }>("/api/courses"),
  ]);
  return <TasksView initialTasks={tasks.tasks} initialCourses={courses.courses} />;
}
