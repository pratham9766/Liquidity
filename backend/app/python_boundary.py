"""Python source storage and a deliberately unavailable execution boundary."""

import ast
from dataclasses import dataclass, field
from typing import Protocol


@dataclass(frozen=True)
class SandboxPolicy:
    timeout_seconds: int = 30
    cpu_seconds: int = 20
    memory_mb: int = 256
    output_bytes: int = 1_000_000
    network: bool = False
    read_only_root: bool = True


@dataclass(frozen=True)
class SandboxRequest:
    source: str = field(repr=False)
    input_key: str
    policy: SandboxPolicy = field(default_factory=SandboxPolicy)


def validate_source(source: str) -> None:
    if len(source.encode("utf-8")) > 50000:
        raise ValueError("Python source exceeds 50 KB")
    try:
        tree = ast.parse(source)
    except (SyntaxError, RecursionError, ValueError) as exc:
        raise ValueError("Invalid Python syntax") from exc
    if not any(isinstance(node, ast.ClassDef) and node.name == "Strategy" for node in tree.body):
        raise ValueError("Source must declare a Strategy class")
    strategy = next(
        node for node in tree.body if isinstance(node, ast.ClassDef) and node.name == "Strategy"
    )
    if not any(
        isinstance(node, ast.FunctionDef) and node.name == "on_bar" for node in strategy.body
    ):
        raise ValueError("Strategy must define on_bar")


class PythonSandbox(Protocol):
    def execute(self, request: SandboxRequest) -> dict: ...


class DisabledSandbox:
    """No code is executed until an independently verified container runner is installed."""

    def execute(self, request: SandboxRequest) -> dict:
        raise RuntimeError("Python execution is unavailable")
