import argparse
import json
from datetime import date
from decimal import Decimal
from pathlib import Path


def estimate(demos: int) -> Decimal:
    profile = json.loads(Path(__file__).with_name("cost-profile.json").read_text())
    r = {key: Decimal(value) for key, value in profile["rates"].items()}
    a = {key: Decimal(value) for key, value in profile["assumptions"].items()}
    seconds = a["days"] * 24 * 3600
    fixed = (
        (r["acr_basic_day"] + r["sql_s0_day"]) * a["days"]
        + r["service_bus_standard_hour"] * seconds / 3600
        + seconds
        * (a["worker_vcpu"] * r["aca_vcpu_second"] + a["worker_gib"] * r["aca_gib_second"])
        + a["monthly_log_gb"] * r["analytics_log_gb"]
        + a["private_link_dns_allowance"]
        + a["network_storage_allowance"]
    )
    per_demo = (
        a["app_seconds_per_demo"]
        * (
            (a["frontend_vcpu"] + a["api_vcpu"]) * r["aca_vcpu_second"]
            + (a["frontend_gib"] + a["api_gib"]) * r["aca_gib_second"]
        )
        + a["requests_per_demo"] / 1000000 * r["aca_million_requests"]
        + a["durable_actions_per_demo"] * r["durable_action"]
        + a["roles"]
        * a["attempts_per_role"]
        * a["model_calls_per_attempt"]
        * (
            a["input_tokens_per_call"] * r["model_input_thousand_tokens"]
            + a["output_tokens_per_call"] * r["model_output_thousand_tokens"]
        )
        / 1000
        * a["inference_contingency"]
        + a["roles"]
        * (
            a["attempts_per_role"] * a["role_seconds_per_attempt"]
            + a["hosted_idle_seconds_per_role"]
        )
        / 3600
        * (a["hosted_vcpu"] * r["hosted_vcpu_hour"] + a["hosted_gib"] * r["hosted_gib_hour"])
    )
    return (fixed + demos * per_demo).quantize(Decimal("0.01"))


def main() -> None:
    parser = argparse.ArgumentParser(description="Price the explicit Connected Core assumptions.")
    parser.add_argument("--assert-ceiling", action="store_true")
    parser.add_argument("--require-fresh", action="store_true")
    args = parser.parse_args()
    profile = json.loads(Path(__file__).with_name("cost-profile.json").read_text())
    values = {count: str(estimate(count)) for count in (0, 10, 100, 1000)}
    if args.require_fresh:
        age = (date.today() - date.fromisoformat(profile["checked_date"])).days
        if age < 0 or age > 7:
            raise RuntimeError("Regional pricing evidence must be rechecked before provisioning.")
    if args.assert_ceiling and estimate(1000) > Decimal(profile["monthly_ceiling"]):
        raise RuntimeError("The proposed Core estimate exceeds the USD 500 ceiling.")
    print(
        json.dumps(
            {"currency": "USD", "monthly_demos": values, "limitations": profile["limitations"]},
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
