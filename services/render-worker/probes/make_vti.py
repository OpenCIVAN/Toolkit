# SPDX-License-Identifier: BSD-3-Clause
"""M0.4 probe 2: write synthetic analytic volumes as .vti files (needs the ParaView/VTK Python).

    & "C:\\Program Files\\ParaView 6.2.0\\bin\\pvpython.exe" make_vti.py
    & "C:\\Program Files\\ParaView 6.2.0\\bin\\pvpython.exe" make_vti.py --sizes 256 512

Writes sphere-distance and marschner-lobb volumes (float32, uncompressed) into
bench/datasets/generated/ (git-ignored) and reads each file back to check the data layout.
Sizes: 256^3 is 64 MiB per file, 512^3 is 512 MiB per file and needs about 1.5 GB of free RAM.
"""

from __future__ import annotations

import argparse
import sys
import time
from pathlib import Path

sys.path.insert(
    0, str(Path(__file__).resolve().parents[1])
)  # finds render_worker without installing

import numpy as np
import vtk
from vtk.util.numpy_support import numpy_to_vtk, vtk_to_numpy

from render_worker.synth import Volume, marschner_lobb, sphere_distance

DEFAULT_OUT = Path(__file__).resolve().parents[3] / "bench" / "datasets" / "generated"


def write_vti(volume: Volume, name: str, path: Path) -> None:
    """Writes a cubic [z, y, x] volume on the domain [-1, 1]^3."""
    n = volume.shape[0]
    image = vtk.vtkImageData()
    image.SetDimensions(n, n, n)
    step = 2.0 / (n - 1)
    image.SetSpacing(step, step, step)
    image.SetOrigin(-1.0, -1.0, -1.0)
    scalars = numpy_to_vtk(volume.ravel(), deep=True, array_type=vtk.VTK_FLOAT)
    scalars.SetName(name)
    image.GetPointData().SetScalars(scalars)
    writer = vtk.vtkXMLImageDataWriter()
    writer.SetFileName(str(path))
    writer.SetInputData(image)
    writer.SetDataModeToAppended()
    writer.EncodeAppendedDataOff()  # raw bytes: fast to write and to read
    writer.SetCompressorTypeToNone()
    if writer.Write() != 1:
        raise RuntimeError(f"vtkXMLImageDataWriter failed for {path}")


def verify(path: Path, volume: Volume) -> bool:
    """Reads the file back and compares it with the array it was written from."""
    reader = vtk.vtkXMLImageDataReader()
    reader.SetFileName(str(path))
    reader.Update()
    out = reader.GetOutput()
    n = volume.shape[0]
    flat = vtk_to_numpy(out.GetPointData().GetScalars())
    return bool(
        tuple(out.GetDimensions()) == (n, n, n)
        and flat.dtype == np.float32
        and np.array_equal(flat, volume.ravel())
    )


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--sizes", type=int, nargs="+", default=[256])
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)

    print(f"vtk {vtk.vtkVersion.GetVTKVersion()}, numpy {np.__version__}, writing to {args.out}")
    ok = True
    for n in args.sizes:
        for name, make in (
            ("sphere-distance", sphere_distance),
            ("marschner-lobb", marschner_lobb),
        ):
            t0 = time.perf_counter()
            volume = make(n)
            path = args.out / f"{name}-{n}.vti"
            write_vti(volume, name, path)
            good = verify(path, volume)
            ok = ok and good
            size_mib = path.stat().st_size / (1024 * 1024)
            seconds = time.perf_counter() - t0
            status = "OK" if good else "MISMATCH"
            print(f"{path.name}: {size_mib:.0f} MiB, {seconds:.1f} s, read-back {status}")
            del volume
    print("VERDICT: " + ("all volumes written and verified" if ok else "CHECK THE LINES ABOVE"))
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
