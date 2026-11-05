# SPDX-License-Identifier: BSD-3-Clause
import numpy as np
import pytest

from render_worker.synth import marschner_lobb, sphere_distance


def test_sphere_distance_is_symmetric_and_indexed_z_y_x() -> None:
    v = sphere_distance(9)
    assert v.shape == (9, 9, 9) and v.dtype == np.float32
    assert v[4, 4, 4] == 0.0  # centre
    assert v[0, 0, 0] == pytest.approx(np.sqrt(3), rel=1e-6)  # corner
    # distance 1 along each axis, so the axes are all treated alike
    assert v[4, 4, 8] == pytest.approx(1.0) and v[4, 8, 4] == pytest.approx(1.0)
    assert v[8, 4, 4] == pytest.approx(1.0)
    assert np.allclose(v, v[::-1, ::-1, ::-1])


def test_x_is_the_fastest_axis_when_flattened() -> None:
    v = sphere_distance(5)
    flat = v.ravel()
    # consecutive flat samples differ along x: first row of the first slice
    assert np.allclose(flat[:5], v[0, 0, :])
    assert flat[1] != flat[0]


def test_marschner_lobb_range_and_known_corner() -> None:
    v = marschner_lobb(33)
    assert v.shape == (33, 33, 33) and v.dtype == np.float32
    assert float(v.min()) >= 0.0 and float(v.max()) <= 1.0
    # at the centre x = y = z = 0: r = 0, rho = cos(2 pi 6) = 1, f = (1 + 0.25 * 2) / 2.5 = 0.6
    assert v[16, 16, 16] == pytest.approx(0.6, abs=1e-5)
    # the signal is mirror-symmetric in x and in y
    assert np.allclose(v, v[:, :, ::-1], atol=1e-6) and np.allclose(v, v[:, ::-1, :], atol=1e-6)


def test_rejects_degenerate_sizes() -> None:
    with pytest.raises(ValueError):
        sphere_distance(1)
    with pytest.raises(ValueError):
        marschner_lobb(1)
