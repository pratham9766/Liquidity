import pytest

from app.domain import RunConfig, Spec, parse_csv, simulate


def test_rejects_invalid_candle():
    with pytest.raises(ValueError):
        parse_csv(b"timestamp,open,high,low,close\n2026-01-01T00:00:00Z,2,1,1,2\n")


def test_rejects_naive_timestamp():
    with pytest.raises(ValueError):
        parse_csv(b"timestamp,open,high,low,close\n2026-01-01T00:00:00,1,2,1,2\n")


def test_period_validation():
    with pytest.raises(ValueError):
        Spec(name="test", fast=30, slow=20).check()


def test_simulation_is_repeatable():
    rows = [
        [str(i), float(p), float(p), float(p), float(p)]
        for i, p in enumerate([10, 9, 8, 7, 8, 9, 10, 11, 10, 9, 8, 7])
    ]
    spec = Spec(name="test", fast=2, slow=3)
    config = RunConfig(dataset_id="test", version_id="test")
    assert simulate(rows, spec, config) == simulate(rows, spec, config)
