from django.urls import path

from . import views as v

urlpatterns = [
    path("settings", v.settings_view),
    path("dashboard", v.dashboard_view),
    path("tasks", v.tasks_view),
    path("tasks/<str:task_id>", v.task_view),
    path("subtasks/<str:subtask_id>", v.subtask_view),
    path("events", v.events_view),
    path("events/<str:event_id>", v.event_view),
    path("courses", v.courses_view),
    path("courses/<str:course_id>", v.course_view),
    path("assessments", v.assessments_view),
    path("assessments/<str:assessment_id>", v.assessment_view),
    path("worklogs", v.worklogs_view),
    path("worklogs/<str:log_id>", v.worklog_view),
    path("import/template/<str:kind>", v.import_template_view),
    path("import/<str:kind>", v.import_view),
    path("ai/health", v.ai_health_view),
    path("ai/plan-day", v.plan_day_view),
    path("ai/plan-week", v.plan_week_view),
    path("ai/replan", v.replan_view),
    path("ai/parse-task", v.parse_task_view),
    path("ai/breakdown", v.breakdown_view),
    path("ai/briefing", v.briefing_view),
    path("ai/weekly-review", v.weekly_review_view),
    path("ai/chat", v.chat_view),
    path("ai/accept-plan", v.accept_plan_view),
]
