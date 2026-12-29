import asyncio
import json
import logging
import signal
from contextlib import ExitStack
from threading import Event
from typing import Any
from uuid import UUID

import grpc
import httpx
from azure.core.exceptions import AzureError
from azure.identity import ManagedIdentityCredential
from azure.servicebus import ServiceBusClient, ServiceBusMessage
from durabletask import task
from durabletask.azuremanaged.client import DurableTaskSchedulerClient
from durabletask.azuremanaged.worker import DurableTaskSchedulerWorker
from durabletask.worker import ConcurrencyOptions
from pydantic import BaseModel, ConfigDict, ValidationError
from sqlalchemy.exc import SQLAlchemyError

from aurora.agents.contracts import HostedInvocation, HostedResult, RoleId
from aurora.agents.runtime import run_role
from aurora.config import settings
from aurora.connected.config import connected_settings
from aurora.connected.events import (
    TOPICS,
    BusyDelivery,
    Envelope,
    PoisonDelivery,
    claim_outbox,
    consume,
    settle_outbox,
)
from aurora.connected.workflow import (
    check_failure_injection,
    execute_action,
    guarded_activity,
    instance_id,
    mark_failure,
    open_scenario,
    prepare_action,
    scenario_workflow,
    verify_receipt,
)
from aurora.db import SessionFactory

logger = logging.getLogger("aurora.connected.worker")


class RoleTask(BaseModel):
    model_config = ConfigDict(extra="forbid")
    incident_id: UUID
    role: RoleId


def assess_role(_: task.ActivityContext, data: dict[str, str]) -> dict[str, Any]:
    invocation = RoleTask.model_validate(data)
    incident_id, role = str(invocation.incident_id), invocation.role
    check_failure_injection(incident_id, role)
    published = connected_settings().role_endpoints[role]
    client_id = settings().managed_identity_client_id

    async def invoke(request: HostedInvocation) -> HostedResult:
        with (
            ManagedIdentityCredential(
                client_id=str(client_id) if client_id else None
            ) as credential,
            httpx.Client(timeout=75, follow_redirects=False) as client,
        ):
            token = credential.get_token("https://ai.azure.com/.default")
            response = client.post(
                published.endpoint,
                params={"agent_session_id": incident_id, "api-version": "v1"},
                headers={"Authorization": f"Bearer {token.token}"},
                json=request.model_dump(mode="json"),
            )
            response.raise_for_status()
            return HostedResult.model_validate_json(response.content)

    recorded = asyncio.run(
        run_role(
            incident_id,
            role,
            hosted_call=invoke,
            role_release=(published.version, published.commit),
        )
    )
    return {"role": role, "execution_id": recorded["task_id"]}


def start_case(_: task.ActivityContext, incident_id: str) -> dict[str, Any]:
    return open_scenario(str(UUID(incident_id)))


def plan_action(_: task.ActivityContext, incident_id: str) -> dict[str, Any]:
    return prepare_action(str(UUID(incident_id)))


def commit_action(_: task.ActivityContext, incident_id: str) -> dict[str, Any]:
    return guarded_activity(lambda: execute_action(incident_id), incident_id)


def check_receipt(_: task.ActivityContext, incident_id: str) -> dict[str, Any]:
    return verify_receipt(str(UUID(incident_id)))


def fail_workflow(_: task.ActivityContext, data: dict[str, str]) -> dict[str, str]:
    return mark_failure(str(UUID(data["incident_id"])), data["code"][:100])


def deliver_to_scheduler(client: DurableTaskSchedulerClient, envelope: Envelope) -> None:
    incident_id = str(envelope.incident_id)
    instance = instance_id(incident_id)
    if envelope.type == "IncidentCreated":
        existing = client.get_orchestration_state(instance)
        if existing is None:
            try:
                client.schedule_new_orchestration(
                    scenario_workflow,
                    input=incident_id,
                    instance_id=instance,
                    tags={"application": "aurora-connected", "incident": incident_id},
                )
                return
            except grpc.RpcError as error:
                if (
                    not isinstance(error, grpc.Call)
                    or error.code() != grpc.StatusCode.ALREADY_EXISTS
                ):
                    raise
                existing = client.get_orchestration_state(instance)
        if (
            existing is None
            or existing.name != "scenario_workflow"
            or existing.serialized_input is None
            or json.loads(existing.serialized_input) != incident_id
        ):
            raise PoisonDelivery("A scheduler instance ID was reused for a different workflow.")
    elif envelope.type in {"ApprovalGranted", "ApprovalRejected", "GoodsReceived"}:
        client.raise_orchestration_event(
            instance,
            "receipt" if envelope.type == "GoodsReceived" else "approval",
            data={"event_id": str(envelope.id)},
        )


def main() -> None:
    logging.basicConfig(level=logging.INFO)
    config = connected_settings()
    config.require_worker()
    stopped = Event()
    signal.signal(signal.SIGTERM, lambda *_: stopped.set())
    signal.signal(signal.SIGINT, lambda *_: stopped.set())
    client_id = settings().managed_identity_client_id
    with ExitStack() as stack:
        credential = stack.enter_context(
            ManagedIdentityCredential(client_id=str(client_id) if client_id else None)
        )
        bus = stack.enter_context(
            ServiceBusClient(config.service_bus_namespace, credential=credential, retry_total=2)
        )
        scheduler = stack.enter_context(
            DurableTaskSchedulerClient(
                host_address=config.scheduler_endpoint,
                taskhub=config.taskhub,
                token_credential=credential,
            )
        )
        worker = DurableTaskSchedulerWorker(
            host_address=config.scheduler_endpoint,
            taskhub=config.taskhub,
            token_credential=credential,
            concurrency_options=ConcurrencyOptions(
                maximum_concurrent_activity_work_items=1,
                maximum_concurrent_orchestration_work_items=10,
                maximum_thread_pool_workers=4,
            ),
        )
        worker.add_orchestrator(scenario_workflow)
        for activity in (
            start_case,
            assess_role,
            plan_action,
            commit_action,
            check_receipt,
            fail_workflow,
        ):
            worker.add_activity(activity)
        senders = {
            topic: stack.enter_context(bus.get_topic_sender(topic))
            for topic in sorted(set(TOPICS.values()))
        }
        receivers = {
            topic: stack.enter_context(
                bus.get_subscription_receiver(
                    topic, "aurora-connected-worker", prefetch_count=0, max_wait_time=1
                )
            )
            for topic in senders
        }
        worker.start()
        try:
            while not stopped.is_set():
                claimed = claim_outbox(SessionFactory)
                if claimed is not None:
                    envelope, token = claimed
                    try:
                        senders[TOPICS[envelope.type]].send_messages(
                            ServiceBusMessage(
                                envelope.model_dump_json(),
                                message_id=str(envelope.id),
                                correlation_id=str(envelope.correlation_id),
                                subject=envelope.type,
                                content_type="application/json",
                            )
                        )
                    except AzureError as error:
                        logger.warning("Publication failed: %s", type(error).__name__)
                        settle_outbox(
                            SessionFactory, envelope, token, error_code=type(error).__name__
                        )
                    else:
                        settle_outbox(SessionFactory, envelope, token)
                for topic, receiver in receivers.items():
                    for message in receiver.receive_messages(max_message_count=5, max_wait_time=1):
                        try:
                            envelope = Envelope.model_validate_json(str(message))
                            if TOPICS[envelope.type] != topic:
                                raise PoisonDelivery("Event type does not match its allowed topic.")
                            consume(
                                SessionFactory,
                                envelope,
                                lambda item: deliver_to_scheduler(scheduler, item),
                            )
                        except (ValidationError, PoisonDelivery) as error:
                            logger.error(
                                "Dead-lettering invalid delivery: %s", type(error).__name__
                            )
                            receiver.dead_letter_message(
                                message,
                                reason="InvalidCommittedEvent",
                                error_description=type(error).__name__,
                            )
                        except BusyDelivery:
                            logger.info(
                                "A concurrent consumer owns the event; leaving it unsettled."
                            )
                        except (grpc.RpcError, AzureError, SQLAlchemyError) as error:
                            logger.warning("Delivery dependency failed: %s", type(error).__name__)
                            receiver.abandon_message(message)
                        else:
                            receiver.complete_message(message)
                stopped.wait(1)
        finally:
            worker.stop()


if __name__ == "__main__":
    main()
