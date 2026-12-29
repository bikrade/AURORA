"""Eighteen governed scenarios generated from the Simulation by connected/generate_catalog.mjs."""

from importlib.resources import files
from typing import Any, Literal

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)


class Product(_Strict):
    id: int
    sku: str
    name: str
    category: str
    price_cents: int
    cost_cents: int


class Market(_Strict):
    country_id: int
    code: str
    site: str
    stock: int
    daily_demand: int
    recent_daily_quantity: int


class Quote(_Strict):
    id: int
    supplier_id: int
    supplier: str
    country_id: int
    reliability_bps: int
    restricted: bool
    lead_periods: int
    total_cents: int
    response: str | None


class Scenario(_Strict):
    name: str
    event_type: str
    time_unit: Literal["hour", "day"]
    title: str
    description: str
    source: str
    window_label: str
    periods: int
    plan: str
    unit_label: str
    product: Product
    exposure_per_unit_cents: int
    markets: list[Market]
    quotes: list[Quote]
    expected: dict[str, Any]


class Specialist(_Strict):
    name: str
    shortName: str
    responsibility: str
    tools: list[str]


class Terms(_Strict):
    buffer: Literal["stock", "capacity"]
    locations: Literal["markets", "sites"]
    activity: Literal["sales", "usage"]
    impact: Literal["sales", "delay cost"]
    action: Literal["purchase", "mitigation"]


class Industry(_Strict):
    name: str
    description: str
    scope: str
    boundary: str
    terms: Terms
    specialists: dict[str, Specialist]
    budget_id: int
    scenarios: dict[str, Scenario]


class Catalog(_Strict):
    schema_version: Literal[1]
    sha256: dict[str, str]
    industries: dict[str, Industry]


catalog = Catalog.model_validate_json(files("aurora").joinpath("industries.json").read_bytes())


def industry(industry_id: str) -> Industry:
    if industry_id not in catalog.industries:
        raise HTTPException(404, "Unknown industry.")
    return catalog.industries[industry_id]


def scenario(industry_id: str, scenario_id: str) -> Scenario:
    scenarios = industry(industry_id).scenarios
    if scenario_id not in scenarios:
        raise HTTPException(404, "Unknown scenario.")
    return scenarios[scenario_id]
