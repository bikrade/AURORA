from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import uuid4

import pytest
from aurora.agents.contracts import ROLES
from aurora.connected.workflow import scenario_workflow
from durabletask import task


class RecordedContext:
    current_utc_datetime = datetime(2026, 12, 2, tzinfo=UTC)

    def __init__(self) -> None:
        self.activities: list[str] = []
        self.events: dict[str, task.CancellableTask[Any]] = {}
        self.timers: list[task.TimerTask] = []

    def call_activity(self, name: str, **kwargs: object) -> task.CompletableTask[Any]:
        self.activities.append(name)
        return task.CompletableTask()

    def create_timer(self, deadline: datetime) -> task.TimerTask:
        timer = task.TimerTask(deadline, timedelta(days=3))
        self.timers.append(timer)
        return timer

    def wait_for_external_event(self, name: str) -> task.CancellableTask[Any]:
        self.events[name] = task.CancellableTask()
        return self.events[name]


def paused_context(incident_id: str):
    context = RecordedContext()
    workflow = scenario_workflow(context, incident_id)
    next(workflow)
    workflow.send({"state": "READY"})
    for role in ROLES:
        workflow.send({"role": role, "execution_id": str(uuid4())})
    proposal = str(uuid4())
    waiting = workflow.send({"state": "AWAITING_APPROVAL", "proposal_id": proposal})
    return context, workflow, waiting


def test_replaying_approval_checkpoint_cannot_schedule_purchase_before_decision() -> None:
    incident_id = str(uuid4())
    original, paused, _ = paused_context(incident_id)
    paused.close()
    restarted, replayed, _ = paused_context(incident_id)
    assert (
        restarted.activities
        == original.activities
        == ["start_case"] + ["assess_role"] * 4 + ["plan_action"]
    )
    assert "approval" in restarted.events
    replayed.send(restarted.events["approval"])
    assert restarted.activities[-1] == "commit_action"
    with pytest.raises(StopIteration) as done:
        replayed.send({"state": "REJECTED"})
    assert done.value.value == {"state": "REJECTED"}
    assert "receipt" not in restarted.events


def test_approval_timeout_schedules_failure_not_purchase() -> None:
    context, workflow, _ = paused_context(str(uuid4()))
    workflow.send(context.timers[0])
    assert context.activities[-1] == "fail_workflow" and "commit_action" not in context.activities
    with pytest.raises(StopIteration) as done:
        workflow.send({"state": "FAILED", "code": "HumanApprovalTimeout"})
    assert done.value.value == {"state": "FAILED", "code": "HumanApprovalTimeout"}
