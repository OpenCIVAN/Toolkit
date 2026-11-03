# Render Worker

Python 3.12 + ParaView offscreen + NVENC, managed with [pixi](https://pixi.sh). Runs natively on the Windows NVIDIA box (ADR-13); `linux-64` is for CI.

```bash
pixi run test        # pytest
pixi run lint        # ruff check + format check
pixi run typecheck   # mypy --strict
pixi run format      # apply ruff fixes
pixi run test tests/test_smoke.py::test_package_imports   # single test
```

ParaView, PyNvVideoCodec and PyAV are added in spike M0.4. ParaView is only touched from `render_worker/pipeline/` (Dev Rules §4).
