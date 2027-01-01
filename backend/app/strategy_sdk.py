"""Contract for future isolated Python runners. The API never imports user code."""

from dataclasses import dataclass
from datetime import datetime
from enum import Enum
from typing import Protocol


@dataclass(frozen=True)
class Bar:
    timestamp: datetime
    open: float
    high: float
    low: float
    close: float
    volume: float


class Signal(str, Enum):
    LONG = "long"
    SHORT = "short"
    EXIT = "exit"
    HOLD = "hold"


class Strategy(Protocol):
    def on_bar(self, bar: Bar) -> Signal | None:
        """Return a signal using only bars delivered so far."""
        ...
