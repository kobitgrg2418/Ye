from django.contrib import admin

from .models import AiPlan, Assessment, Course, Event, Settings, Subtask, Task, WorkLog


class SubtaskInline(admin.TabularInline):
    model = Subtask
    extra = 0


class AssessmentInline(admin.TabularInline):
    model = Assessment
    extra = 0


@admin.register(Course)
class CourseAdmin(admin.ModelAdmin):
    list_display = ("name", "code", "lecturer")
    search_fields = ("name", "code", "lecturer")
    inlines = [AssessmentInline]


@admin.register(Task)
class TaskAdmin(admin.ModelAdmin):
    list_display = ("title", "type", "status", "priority", "due_at", "estimated_hours", "course")
    list_filter = ("status", "type", "priority", "course")
    search_fields = ("title", "description", "project")
    date_hierarchy = "due_at"
    inlines = [SubtaskInline]


@admin.register(Event)
class EventAdmin(admin.ModelAdmin):
    list_display = ("title", "type", "starts_at", "ends_at", "recurrence_type", "source", "course")
    list_filter = ("type", "recurrence_type", "source", "course")
    search_fields = ("title", "location", "notes")
    date_hierarchy = "starts_at"


@admin.register(Assessment)
class AssessmentAdmin(admin.ModelAdmin):
    list_display = ("title", "course", "kind", "weight", "due_at", "done", "score")
    list_filter = ("kind", "done", "course")


@admin.register(WorkLog)
class WorkLogAdmin(admin.ModelAdmin):
    list_display = ("date", "hours", "summary")
    search_fields = ("summary", "blockers")


@admin.register(AiPlan)
class AiPlanAdmin(admin.ModelAdmin):
    list_display = ("kind", "summary", "created_at")
    list_filter = ("kind",)


@admin.register(Settings)
class SettingsAdmin(admin.ModelAdmin):
    list_display = ("user_name", "model", "work_start", "work_end", "timezone")
