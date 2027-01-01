"""Versioned, bounded strategy language. No executable expressions."""

from typing import Annotated, Literal

from pydantic import Field, model_validator

from .domain import Strict

Symbol = Literal["EURUSD", "GBPUSD", "USDJPY", "XAUUSD"]
Timeframe = Literal["M1", "M5", "M15", "H1", "H4", "D1"]


class Indicator(Strict):
    kind: Literal["ema", "sma", "rsi"]
    period: int = Field(ge=2, le=500)


class Price(Strict):
    kind: Literal["close", "open", "high", "low"]


class Constant(Strict):
    kind: Literal["constant"]
    value: float


Operand = Annotated[Indicator | Price | Constant, Field(discriminator="kind")]


class Condition(Strict):
    operator: Literal["above", "below", "crosses_above", "crosses_below"]
    left: Operand
    right: Operand


class Risk(Strict):
    risk_percent: float = Field(default=1, gt=0, le=5)
    stop_pips: float = Field(default=20, gt=0, le=10000)
    reward_multiple: float = Field(default=2, gt=0, le=20)


class StrategyDSL(Strict):
    schema_version: Literal["1.0"] = "1.0"
    symbol: Symbol
    timeframe: Timeframe
    side: Literal["long", "short"] = "long"
    entry: list[Condition] = Field(min_length=1, max_length=10)
    exit: list[Condition] = Field(default_factory=list, max_length=10)
    risk: Risk = Field(default_factory=Risk)

    @model_validator(mode="after")
    def bound_indicators(self):
        indicators = {
            (operand.kind, operand.period)
            for condition in self.entry + self.exit
            for operand in (condition.left, condition.right)
            if isinstance(operand, Indicator)
        }
        if len(indicators) > 8:
            raise ValueError("At most eight distinct indicators are supported")
        return self


class StrategyInput(Strict):
    name: str = Field(min_length=1, max_length=120)
    description: str = Field(default="", max_length=2000)
    execution_type: Literal["DSL", "PYTHON"] = "DSL"
    spec: dict = Field(default_factory=dict)
    source: str | None = Field(default=None, max_length=50000)

    @model_validator(mode="after")
    def validate_spec(self):
        if self.execution_type == "DSL":
            if self.source is not None:
                raise ValueError("DSL cannot contain Python source")
            self.spec = StrategyDSL.model_validate(self.spec).model_dump()
        else:
            from .python_boundary import validate_source

            if not self.source or self.spec:
                raise ValueError("Python requires source and an empty DSL specification")
            validate_source(self.source)
        return self


class VersionInput(Strict):
    spec: dict = Field(default_factory=dict)
    source: str | None = Field(default=None, max_length=50000)
    notes: str = Field(default="", max_length=1000)
    base_version_id: str | None = Field(default=None, min_length=1, max_length=36)
