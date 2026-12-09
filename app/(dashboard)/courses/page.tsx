import { CoursesView } from "@/components/courses/courses-view";
import { serverGet } from "@/lib/api/server";
import type { CourseDto } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Courses · ye" };

export default async function CoursesPage() {
  const { courses } = await serverGet<{ courses: CourseDto[] }>("/api/courses");
  return <CoursesView initial={courses} />;
}
