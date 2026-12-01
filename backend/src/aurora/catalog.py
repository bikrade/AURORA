from importlib.resources import files
from typing import Literal

from pydantic import BaseModel

ScenarioId = Literal["supplier-disruption", "demand-surge", "stock-discrepancy"]
LOCAL_REHEARSAL_INDUSTRY_ID: Literal["retail"] = "retail"
LOCAL_REHEARSAL_SCENARIO_ID: Literal["supplier-disruption"] = "supplier-disruption"


class ScenarioMetadata(BaseModel):
    name: str
    event_type: str
    time_unit: Literal["hour", "day"]


class IndustryMetadata(BaseModel):
    name: str
    scenarios: dict[ScenarioId, ScenarioMetadata]


class ScenarioCatalog(BaseModel):
    schema_version: Literal[1]
    industries: dict[str, IndustryMetadata]


scenario_catalog = ScenarioCatalog.model_validate_json(
    files("aurora_contracts").joinpath("scenarios.v1.json").read_bytes()
)
local_rehearsal_scenario = scenario_catalog.industries[LOCAL_REHEARSAL_INDUSTRY_ID].scenarios[
    LOCAL_REHEARSAL_SCENARIO_ID
]
