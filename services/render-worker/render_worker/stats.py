# SPDX-License-Identifier: BSD-3-Clause
"""Timing statistics shared by the worker, its benchmarks and the probes."""

from __future__ import annotations

import math
from collections.abc import Sequence


def percentile(sorted_values: Sequence[float], p: float) -> float:
    """Nearest-rank percentile of an ascending sequence (same rule as the TypeScript spikes)."""
    if not sorted_values:
        raise ValueError("percentile of an empty sequence")
    rank = max(1, math.ceil(p / 100 * len(sorted_values)))
    return sorted_values[rank - 1]


def summarize(values: Sequence[float]) -> dict[str, float] | None:
    """count, min, p50, p95, max and mean, rounded to 0.01; None for no samples."""
    if not values:
        return None
    ordered = sorted(values)
    return {
        "count": float(len(ordered)),
        "min": round(ordered[0], 2),
        "p50": round(percentile(ordered, 50), 2),
        "p95": round(percentile(ordered, 95), 2),
        "max": round(ordered[-1], 2),
        "mean": round(sum(ordered) / len(ordered), 2),
    }
