"""Response models. They define the JSON and the OpenAPI docs (/docs, /openapi.json).

Money is integer VND. Rates are decimals serialised as strings ("5.900"), never
floats. Every value carries its provenance, and every response its methodology
version.
"""

import datetime as dt
from decimal import Decimal
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

from core.scoring import METHODOLOGY_VERSION


class Model(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class Envelope(Model):
    methodology_version: str = Field(
        default=METHODOLOGY_VERSION, description="Version of docs/methodology.md in force"
    )


class Provenance(Model):
    """Where a value comes from (CLAUDE.md principle 2)."""

    source_url: str | None = Field(description="The bank's own page or document")
    checked_at: dt.datetime | None = Field(
        description="Last time we read the source and found this value"
    )
    effective_from: dt.date | None = Field(description="Date the bank says the value applies")
    approved_at: dt.datetime | None = None
    extraction_method: str | None = None
    snapshot_sha256: str | None = Field(default=None, description="Hash of the stored copy")
    methodology_version: str = METHODOLOGY_VERSION
    evidence: dict[str, Any] | None = Field(
        default=None, description="For LLM-read values: page and exact quote per field"
    )


class Error(Envelope):
    error: Any
    details: list[dict[str, Any]] | None = None


# --------------------------------------------------------------------------- institutions


class InstitutionOut(Model):
    id: int
    short_name: str
    legal_name_vi: str
    type: str
    website: str | None
    deposit_insurance: bool
    verification: str = Field(description="verified | unverified | no_sources")
    unverified: bool
    provenance: Provenance


class InstitutionsOut(Envelope):
    institutions: list[InstitutionOut]


# --------------------------------------------------------------------------- savings


class InstitutionRef(Model):
    short_name: str
    legal_name_vi: str


class SavingsRateOut(Model):
    id: int = Field(description="Version id of this rate")
    institution: InstitutionRef
    product_name: str
    channel: str
    region: str
    term_months: int
    term_days: int
    min_amount_vnd: int
    interest_payment: str
    rate_pct: Decimal
    conditions_text: str | None
    is_cd: bool
    unverified: bool
    provenance: Provenance


class SavingsRatesOut(Envelope):
    rates: list[SavingsRateOut]


class SavingsRankItem(Model):
    rank: int
    rate: SavingsRateOut
    equivalent_interest_vnd: int = Field(description="Ranking basis: value at maturity")
    cash_interest_vnd: int = Field(description="Interest the bank pays in total")
    equivalent_rate_pct: Decimal
    maturity_value_vnd: int
    flags: dict[str, bool | None]


class SavingsRankOut(Envelope):
    query: dict[str, Any]
    results: list[SavingsRankItem]
    excluded_min_amount: int = Field(description="Offers left out: minimum above the amount")


class HistoryPoint(Model):
    version_id: int
    rate_pct: Decimal
    valid_from: dt.datetime | None = Field(description="Approved (published) at")
    valid_to: dt.datetime | None = Field(description="Replaced at; null while current")
    provenance: Provenance


class HistorySeries(Model):
    product_name: str
    channel: str
    region: str
    term_months: int
    term_days: int
    min_amount_vnd: int
    interest_payment: str
    points: list[HistoryPoint]


class HistoryOut(Envelope):
    institution: InstitutionRef
    series: list[HistorySeries]


# --------------------------------------------------------------------------- cards


class Valued(Model):
    """One versioned row's values, with provenance."""

    version_id: int
    values: dict[str, Any]
    provenance: Provenance


class CardImageRef(Model):
    """The card's picture, from its page at the bank, approved by a reviewer."""

    url: str  # this API's path for the bytes
    source_url: str  # the bank page it was found on
    sha256: str
    width: int | None
    height: int | None


class CardSummary(Model):
    id: int
    institution: InstitutionRef
    name: str
    network: str
    card_type: str
    tier: str | None
    unverified: bool
    terms: Valued | None
    rewards_count: int
    image: CardImageRef | None = None


class CardsOut(Envelope):
    cards: list[CardSummary]


class CardDetail(CardSummary):
    rewards: list[Valued]
    perks: Valued | None
    interest: Valued | None = Field(
        default=None,
        description="Yearly interest from the card's product page; used instead of terms'",
    )


class CardOut(Envelope):
    card: CardDetail


class CardRankItem(Model):
    rank: int
    card: CardSummary
    annual_value_vnd: int
    breakdown: dict[str, int | bool]
    flags: dict[str, bool]
    provenance: list[Provenance] = Field(description="Every approved row the score used")


class CardNotRanked(Model):
    card: CardSummary
    reasons: list[str]


class CardRankOut(Envelope):
    persona: str | None
    profile: dict[str, Any]
    results: list[CardRankItem]
    not_ranked: list[CardNotRanked]


class PersonaOut(Model):
    key: str
    name_vi: str
    name_en: str
    profile: dict[str, Any]


class PersonasOut(Envelope):
    personas: list[PersonaOut]


# --------------------------------------------------------------------------- changes


class FieldChange(Model):
    field: str
    old: Any
    new: Any


class ChangeOut(Model):
    table: str
    version_id: int
    kind: str = Field(description="new | changed")
    institution: InstitutionRef
    label: str
    approved_at: dt.datetime
    changes: list[FieldChange]
    provenance: Provenance


class ChangesOut(Envelope):
    since: dt.date
    changes: list[ChangeOut]


# --------------------------------------------------------------------------- reports


class ReportCreated(Envelope):
    id: int
    status: str
    message: str


class MethodologyOut(Envelope):
    document: str
    savings_channels: list[str]
    spend_categories: list[str]
    personas: list[str]


# --------------------------------------------------------------------------- VNCMA


class VncmaScenarios(Model):
    adverse: Decimal
    base: Decimal
    favourable: Decimal


class VncmaClass(Model):
    id: str
    name: str
    expected_return: Decimal = Field(description="Geometric, VND nominal, percent per year (final)")
    model_return: Decimal
    adjustment_pp: Decimal
    adjustment_reason: str | None = None
    arithmetic_return: Decimal | None = None
    volatility: Decimal | None = Field(default=None, description="Annual, percent")
    volatility_historical: Decimal | None = None
    band_80: list[Decimal] | None = Field(
        default=None, description="expected +- 1.28 vol / sqrt(10)"
    )
    range: list[Decimal] | None = Field(default=None, description="Low and high (real estate)")
    scenarios: VncmaScenarios
    grade: str = Field(description="Data quality: A, B or C")
    optimizer_default: bool
    formula: str


class VncmaCorrelation(Model):
    classes: list[str]
    matrix: list[list[float]]


class VncmaMacro(Model):
    value: Decimal
    name: str
    derivation: str


class VncmaProvenance(Model):
    run_id: int
    code_version: str
    config_sha256: str
    inputs_sha256: str
    payload_sha256: str | None = None


class VncmaOut(Model):
    """One approved VNCMA release. `methodology_version` is the VNCMA method's version."""

    version: str
    status: str
    methodology_version: str
    as_of: dt.date
    horizon_years: int
    currency: str
    return_basis: str
    approved_by: str | None
    approved_at: dt.datetime | None
    classes: list[VncmaClass]
    correlation: VncmaCorrelation
    macro: dict[str, VncmaMacro]
    checks: list[str]
    provenance: VncmaProvenance
    disclaimer: dict[str, str]
    methodology_url: str
    downloads: dict[str, str]


class VncmaReleaseRef(Model):
    version: str
    as_of: dt.date
    approved_at: dt.datetime
    methodology_version: str


class VncmaReleasesOut(Envelope):
    releases: list[VncmaReleaseRef]


class ModelWeight(Model):
    asset_class: str
    name: str
    percent: int


class ModelPortfolio(Model):
    id: str
    name: str
    name_en: str
    target_volatility: Decimal
    weights: list[ModelWeight]
    expected_return: Decimal = Field(description="Geometric, VND, percent per year")
    expected_return_arithmetic: Decimal
    volatility: Decimal


class SatelliteWeight(ModelWeight):
    change: int = Field(description="Percentage points against the Core portfolio")
    tilt: Literal[-1, 0, 1] = Field(description="The SoiVí view's tilt for this class")


class SatellitePortfolio(ModelPortfolio):
    weights: list[SatelliteWeight]  # type: ignore[assignment]


class Satellite(Model):
    """The Core portfolios tilted for 6-12 months by one quarterly SoiVí view."""

    house_view: str = Field(description="Version of the SoiVí view, e.g. 2027Q1")
    quarter: str | None = None
    quarter_en: str | None = None
    max_tilt_pp: int = Field(description="Largest move per class, percentage points")
    portfolios: list[SatellitePortfolio]


class ModelPortfoliosOut(Model):
    """Model portfolios approved for one VNCMA release (asset-class level, not advice).
    `portfolios` is the Core; `satellite` (payload version 2) follows the SoiVí view."""

    payload_version: int = 1
    release: str
    as_of: dt.date
    methodology_version: str
    vncma_methodology_version: str
    approved_by: str
    approved_at: dt.datetime
    bounds: dict[str, list[Decimal]]
    resampling: dict[str, int]
    config_sha256: str
    payload_sha256: str
    portfolios: list[ModelPortfolio]
    satellite: Satellite | None = None
    disclaimer: dict[str, str]


class HouseViewTilt(Model):
    asset_class: str
    name: str
    tilt: Literal[-1, 0, 1] = Field(
        description="-1 lean down, 0 neutral, 1 lean up, for 6-12 months"
    )
    reason: str
    reason_en: str
    cma_expected_return: Decimal | None = Field(
        description="VNCMA 10-year expected return, for context"
    )


class HouseViewScenario(Model):
    name: str
    name_en: str
    probability: int
    text: str
    text_en: str


class HouseViewOut(Model):
    """The quarterly SoiVí view: asset-class tilts for 6-12 months, three scenarios, written by a
    named author and approved by a named reviewer. Not personal advice."""

    version: str
    quarter: str
    quarter_en: str
    horizon_months: list[int]
    author: str
    title: str
    title_en: str
    summary: str
    summary_en: str
    cma_release: str
    cma_as_of: str
    indicators_version: str | None
    tilts: list[HouseViewTilt]
    scenarios: list[HouseViewScenario]
    approved_by: str
    approved_at: dt.datetime
    payload_sha256: str
    disclaimer: dict[str, str]


class HouseViewListOut(Model):
    """Every approved view, newest quarter first (the archive)."""

    releases: list[HouseViewOut]


class IndicatorHistory(Model):
    start: str = Field(description="First month of the window, YYYY-MM")
    end: str
    months: int


class Indicator(Model):
    id: str
    name: str
    name_en: str
    unit: Literal["pct", "pp", "ratio"]
    value: Decimal | None
    period: str | None = Field(description="Month of the value, YYYY-MM")
    percentile: Decimal | None = Field(description="Mid-rank percentile in its own history window")
    history: IndicatorHistory | None
    band: Literal["low", "middle", "high"] | None
    light: Literal["green", "amber", "red"] | None
    stale: bool
    text: str | None
    text_en: str | None
    source: str
    source_en: str
    source_url: str
    note: str
    note_en: str


class IndicatorsOut(Model):
    """Market indicators for one data month: values, percentiles and lights only (no series)."""

    version: str
    as_of: str
    config_version: str
    config_sha256: str
    bands: list[str]
    approved_by: str
    approved_at: dt.datetime
    payload_sha256: str
    indicators: list[Indicator]
    disclaimer: dict[str, str]


class StressShock(Model):
    asset_class: str
    percent: Decimal | None = Field(
        description="Total return over the window, VND, percent; null = no figure"
    )
    estimate: bool = Field(
        description="Entered by hand from a public source, not from SoiVí's monthly data"
    )
    source: str | None
    retrieved: str | None
    note: str


class StressScenario(Model):
    id: str
    name: str
    name_en: str
    start: str = Field(description="First month of the window, YYYY-MM")
    end: str = Field(description="Last month of the window, YYYY-MM")
    method: str
    note: str
    shocks: list[StressShock]


class StressScenariosOut(Model):
    """Historical stress scenarios approved for the portfolio check-up (asset-class level)."""

    version: str
    release: str
    as_of: dt.date
    config_sha256: str
    approved_by: str
    approved_at: dt.datetime
    payload_sha256: str
    classes: list[str]
    scenarios: list[StressScenario]
    disclaimer: dict[str, str]


class FundRow(Model):
    """Derived figures for one fund (percent per year; null = not enough history)."""

    ticker: str
    group: str
    manager: str
    name: str = ""
    management_fee: float | None = None  # percent a year, as listed by the source
    inception: str | None = None
    first: str
    returns: dict[str, float | None]
    volatility: float | None
    max_drawdown: float | None
    # Set when the source series has an implausible one-month move; figures are withheld.
    flag: dict[str, Any] | None = None


class FundStatsOut(Model):
    """Fund statistics by group and per fund (open-end equity, bond, balanced funds; ETFs),
    approved by a named reviewer. Derived figures only; NAVs come from CafeF via vnstock and
    are not checked with each fund manager (DECISIONS 2026-11-07)."""

    as_of: dt.date
    horizons: list[int]
    groups: dict[str, Any]
    benchmarks: dict[str, dict[str, float | None]]
    funds: list[FundRow]
    source: str
    approved_by: str
    approved_at: dt.datetime
    payload_sha256: str
    method: str
    disclaimer: dict[str, str]
