# SPDX-License-Identifier: BSD-3-Clause
import pytest

from render_worker.stats import percentile, summarize


def test_summarize_matches_the_typescript_rule() -> None:
    values = [float(i) for i in range(1, 101)]
    assert summarize(values) == {
        "count": 100.0,
        "min": 1.0,
        "p50": 50.0,
        "p95": 95.0,
        "max": 100.0,
        "mean": 50.5,
    }


def test_summarize_is_order_independent_and_rounds() -> None:
    assert summarize([5, 1, 3]) == summarize([1, 3, 5])
    result = summarize([1.234, 2.345])
    assert result is not None
    assert (result["min"], result["max"], result["mean"]) == (1.23, 2.35, 1.79)


def test_summarize_handles_none_and_one_sample() -> None:
    assert summarize([]) is None
    assert summarize([7.0]) == {
        "count": 1.0,
        "min": 7.0,
        "p50": 7.0,
        "p95": 7.0,
        "max": 7.0,
        "mean": 7.0,
    }


def test_percentile_rejects_empty_input() -> None:
    with pytest.raises(ValueError):
        percentile([], 50)
