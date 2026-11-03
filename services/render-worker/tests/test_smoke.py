# SPDX-License-Identifier: BSD-3-Clause
import render_worker


def test_package_imports() -> None:
    assert render_worker.__version__ == "0.0.0"
