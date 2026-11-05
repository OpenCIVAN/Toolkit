# SPDX-License-Identifier: BSD-3-Clause
"""Synthetic analytic volumes for tests and benchmarks (Testing §6.1: no licence issues, small).

Arrays are indexed ``[z, y, x]`` and are float32, so ``ravel()`` gives VTK's x-fastest point order.
The domain is [-1, 1] on every axis.
"""

from __future__ import annotations

import numpy as np
import numpy.typing as npt

Volume = npt.NDArray[np.float32]


def _axis(n: int) -> npt.NDArray[np.float32]:
    if n < 2:
        raise ValueError("a volume needs at least 2 samples per axis")
    return np.linspace(-1.0, 1.0, n, dtype=np.float32)


def sphere_distance(n: int) -> Volume:
    """Distance from the centre: iso-surfaces are spheres. Range 0 to sqrt(3)."""
    a = _axis(n)
    x = a.reshape(1, 1, n)
    y = a.reshape(1, n, 1)
    z = a.reshape(n, 1, 1)
    out = np.sqrt(x * x + y * y + z * z, dtype=np.float32)
    return np.ascontiguousarray(out, dtype=np.float32)


def marschner_lobb(n: int, alpha: float = 0.25, f_m: float = 6.0) -> Volume:
    """Marschner-Lobb test signal (1994): a classic volume-rendering reconstruction benchmark.

    f = (1 - sin(pi z / 2) + alpha (1 + rho(sqrt(x^2 + y^2)))) / (2 (1 + alpha)),
    rho(r) = cos(2 pi f_m cos(pi r / 2)). Values lie in [0, 1].
    """
    a = _axis(n)
    x = a.reshape(1, 1, n)
    y = a.reshape(1, n, 1)
    z = a.reshape(n, 1, 1)
    r = np.sqrt(x * x + y * y, dtype=np.float32)  # shape (1, n, n)
    rho = np.cos(np.float32(2 * np.pi * f_m) * np.cos(np.float32(np.pi / 2) * r))
    out = (np.float32(1.0) - np.sin(np.float32(np.pi / 2) * z)) + np.float32(alpha) * (
        np.float32(1.0) + rho
    )
    out = out / np.float32(2.0 * (1.0 + alpha))
    return np.ascontiguousarray(out, dtype=np.float32)
