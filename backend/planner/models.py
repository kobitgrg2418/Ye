import uuid

from django.db import models


def new_id() -> str:
    return str(uuid.uuid4())


class Base(models.Model):
    id = models.CharField(primary_key=True, max_length=36, default=new_id, editable=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class Course(Base):
    name = models.CharField(max_length=120)
    code = models.CharField(max_length=20, blank=True, default="")
    lecturer = models.CharField(max_length=80, blank=True, default="")

    class Meta:
        db_table = "courses"
        ordering = ["name"]


class Assessment(Base):
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name="assessments")
    title = models.CharField(max_length=120)
    kind = models.CharField(max_length=20, default="assignment")
    weight = models.FloatField(default=0)
    due_at = models.DateTimeField()
    score = models.FloatField(null=True, blank=True)
    done = models.BooleanField(default=False)

    class Meta:
        db_table = "assessments"
        ordering = ["due_at"]


class Event(Base):
    title = models.CharField(max_length=120)
    type = models.CharField(max_length=24)
    starts_at = models.DateTimeField(db_index=True)
    ends_at = models.DateTimeField()
    location = models.CharField(max_length=120, blank=True, default="")
    notes = models.TextField(blank=True, default="")
    course = models.ForeignKey(Course, null=True, blank=True, on_delete=models.SET_NULL, related_name="events")
    task_id = models.CharField(max_length=36, null=True, blank=True)
    recurrence_type = models.CharField(max_length=10, default="none")
    recurrence_days = models.JSONField(default=list)
    recurrence_until = models.DateTimeField(null=True, blank=True)
    source = models.CharField(max_length=10, default="manual")
    plan_id = models.CharField(max_length=36, null=True, blank=True)

    class Meta:
        db_table = "events"


class Task(Base):
    title = models.CharField(max_length=160)
    description = models.TextField(blank=True, default="")
    type = models.CharField(max_length=24, default="assignment")
    course = models.ForeignKey(Course, null=True, blank=True, on_delete=models.SET_NULL, related_name="tasks")
    project = models.CharField(max_length=80, blank=True, default="")
    start_at = models.DateTimeField(null=True, blank=True)
    due_at = models.DateTimeField(null=True, blank=True, db_index=True)
    estimated_hours = models.FloatField(default=1)
    focused_hours = models.FloatField(default=0)
    priority = models.IntegerField(default=3)
    status = models.CharField(max_length=16, default="todo", db_index=True)
    tags = models.JSONField(default=list)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "tasks"


class Subtask(Base):
    task = models.ForeignKey(Task, on_delete=models.CASCADE, related_name="subtasks")
    title = models.CharField(max_length=160)
    done = models.BooleanField(default=False)
    estimated_hours = models.FloatField(default=0)
    position = models.IntegerField(default=0)

    class Meta:
        db_table = "subtasks"
        ordering = ["position"]


class WorkLog(Base):
    """One internship log per local calendar day (yyyy-MM-dd)."""

    date = models.CharField(max_length=10, unique=True)
    summary = models.TextField(blank=True, default="")
    blockers = models.TextField(blank=True, default="")
    hours = models.FloatField(default=0)

    class Meta:
        db_table = "work_logs"


class AiPlan(Base):
    kind = models.CharField(max_length=10)
    summary = models.TextField(blank=True, default="")
    payload = models.JSONField(default=list)

    class Meta:
        db_table = "ai_plans"


class Settings(Base):
    """Single-row table (id is always '1')."""

    user_name = models.CharField(max_length=40, default="Kobit")
    work_start = models.CharField(max_length=5, default="07:00")
    work_end = models.CharField(max_length=5, default="22:00")
    break_minutes = models.IntegerField(default=10)
    break_every_minutes = models.IntegerField(default=90)
    model = models.CharField(max_length=80, blank=True, default="")
    timezone = models.CharField(max_length=60, default="Asia/Kathmandu")
    company = models.CharField(max_length=80, blank=True, default="")
    weekly_learning_goal = models.TextField(blank=True, default="")

    class Meta:
        db_table = "settings"
