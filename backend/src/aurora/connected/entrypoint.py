import argparse
import os


def configure_telemetry(component: str) -> None:
    from azure.identity import ManagedIdentityCredential
    from azure.monitor.opentelemetry import configure_azure_monitor
    from opentelemetry.sdk.resources import Resource

    if os.environ.get("AURORA_ENVIRONMENT", "local") != "azure":
        return
    connection = os.environ.get("APPLICATIONINSIGHTS_CONNECTION_STRING")
    if not connection:
        raise RuntimeError("Connected Azure telemetry must be explicitly configured.")
    for key in (
        "OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT",
        "AZURE_TRACING_GEN_AI_CONTENT_RECORDING_ENABLED",
    ):
        if os.environ.get(key, "false").lower() != "false":
            raise RuntimeError("Private model content capture is not permitted.")
    identity = os.environ.get("AURORA_MANAGED_IDENTITY_CLIENT_ID")
    configure_azure_monitor(
        connection_string=connection,
        credential=ManagedIdentityCredential(client_id=identity),
        resource=Resource.create(
            {
                "service.name": f"aurora-connected-{component}",
                "service.version": os.environ.get("AURORA_CONNECTED_RELEASE_COMMIT", "unverified"),
            }
        ),
        logger_name="aurora",
        enable_live_metrics=False,
        sampling_ratio=1.0,
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="Start an isolated Connected process.")
    parser.add_argument("component", choices=("api", "worker", "role"))
    args = parser.parse_args()
    configure_telemetry(args.component)
    if args.component == "worker":
        from aurora.connected.worker import main as worker_main

        worker_main()
    else:
        import uvicorn

        uvicorn.run(
            f"aurora.connected.{'api' if args.component == 'api' else 'role_server'}:app",
            host="0.0.0.0",
            port=8000 if args.component == "api" else 8088,
            access_log=False,
        )


if __name__ == "__main__":
    main()
