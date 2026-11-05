# M0.4 probes

Three small, read-only probes for the Windows GPU machine (spike M0.4, issue #4). They answer, with evidence, the questions that decide how the render worker is built. **They install nothing and change nothing on the machine** except temporary files (`probe-out\` here, `%TEMP%\civa-probe`).

Run them from this folder in PowerShell. The ParaView path below is the installed ParaView 6.2.0; adjust it if yours differs.

```powershell
cd C:\Users\fanaf\Desktop\Toolkit\services\render-worker\probes
```

## 1. Does ParaView's Python render on the GPU? (`paraview_probe.py`)

```powershell
& "C:\Program Files\ParaView 6.2.0\bin\pvpython.exe" paraview_probe.py
```

Renders a sphere into a hidden window at 512×512 and 1920×1080, times `Render()` and the pixel readback for 100 frames each, saves a PNG per size and prints a `PROBE_JSON` line.

| You see | Meaning |
|---|---|
| `OpenGL renderer : NVIDIA GeForce RTX 3060/PCIe/SSE2`, `software render : False`, `VERDICT: offscreen GPU rendering works` | pvpython draws on the GPU. M0.4 can continue with it. |
| a renderer such as `Microsoft Basic Render Driver` or `llvmpipe` | the CPU is drawing, not the GPU. The render numbers would be meaningless; paste it and we pick a fix (context flags, driver) before going further. |
| an error or a crash | paste it as it is. |

The first launch of a program Windows has not run before can take a while; if it looks stuck, wait a minute before interrupting.

Read the timing lines with care: `readback` includes waiting for the GPU to finish, so `render + readback` is the number that matters, not either alone.

## 2. Make test volumes (`make_vti.py`)

```powershell
& "C:\Program Files\ParaView 6.2.0\bin\pvpython.exe" make_vti.py
```

Writes `sphere-distance-256.vti` and `marschner-lobb-256.vti` (64 MiB each) to `bench\datasets\generated\` (git-ignored) and reads each file back to check it. For the 512³ volumes (512 MiB each, about 1.5 GB of free RAM while writing) add `--sizes 256 512`. Ends with `VERDICT: all volumes written and verified`.

## 3. Can NVENC run, and how many encodes at once? (`encode_probe.ps1`)

```powershell
powershell -ExecutionPolicy Bypass -File .\encode_probe.ps1
```

Needs `ffmpeg` on `PATH`. If it is missing the script says so and stops; installing is your choice (`winget install Gyan.FFmpeg`, then a new PowerShell window). It encodes 5 s of 1080p72 test video with `h264_nvenc`, then starts encodes one at a time until one fails: the count that ran is the concurrent NVENC session limit of the GPU and driver (AQ-3, and the open part of #28).

| You see | Meaning |
|---|---|
| `BLOCKED: ...` | Smart App Control (or another policy) stops ffmpeg from running. Paste it: NVENC through ffmpeg is out, and the options are IT, WSL2 or software x264 for the spike. |
| `single NVENC encode : OK` and `Concurrent NVENC sessions that ran: N` | NVENC works through ffmpeg; N is the session limit. |
| `single NVENC encode : FAILED ...` | ffmpeg runs but NVENC does not; the error text says why (driver, unsupported options). |

## 4. GPU volume rendering: render + readback on a real volume (`volume_probe.py`)

Needs a volume from probe 2.

```powershell
& "C:\Program Files\ParaView 6.2.0\bin\pvpython.exe" volume_probe.py
```

Renders the 256³ Marschner-Lobb volume with ray casting at 1920×1080 and 2048×2048 while the camera orbits, and reports the first frame (data upload and shader build), `Render()`, readback, and render + readback together, as p50 / p95. For the 512³ volume run `make_vti.py --sizes 256 512` first, then add `--file ..\..\..\bench\datasets\generated\marschner-lobb-512.vti`.

| You see | Meaning |
|---|---|
| `volume mapper : gpu ray cast`, `software GL: False`, `VERDICT: GPU volume rendering works` | volume rendering runs on the GPU. The `render + readback` line is the budget number (TRD §5.1: render 20-30 ms plus readback). |
| `cpu ray cast (software)` | the volume mapper fell back to the CPU; the numbers would be far too slow to mean anything. Paste it. |

The scene is a plain colour and opacity ramp: this measures cost, not picture quality.

**Tuning sweep** (what could bring a size into budget): `--steps` is the ray sampling distance in voxels (larger is coarser and faster). `default` uses ParaView's own volume mapper (`vtkSmartVolumeMapper`), which ignores the sampling distance on its GPU path; a numeric step therefore switches to `vtkGPUVolumeRayCastMapper`, where it takes effect. The mapper used is printed per case, `--shading` turns lighting on and off. Each combination is a separate case and prints as soon as it is measured:

```powershell
& "C:\Program Files\ParaView 6.2.0\bin\pvpython.exe" volume_probe.py --sizes 2048x2048 --steps default 1 2 4 --shading on off --frames 50
```

That is 8 cases of about 5 to 10 seconds each. Pictures are saved per case in `probe-out\` (`volume-<size>-step<step>-<shaded|flat>.png`), so you can see what a coarser or unlit setting costs in quality.

## Probe 5: the whole pipeline (`bench_pipeline.py`)

Render, readback, flip and encode, frame by frame, with ffmpeg as the encoder (D-030). Needs ffmpeg on `PATH` and the `.vti` files from `make_vti.py`. Writes the stream to `probe-out\bench-<size>-<frame>-<encoder>.h264`, which you can play and check with `ffprobe`.

```powershell
& "C:\Program Files\ParaView 6.2.0\bin\pvpython.exe" bench_pipeline.py --encoder nvenc --frames 360
& "C:\Program Files\ParaView 6.2.0\bin\pvpython.exe" bench_pipeline.py --encoder nvenc --file ..\..\..\bench\datasets\generated\marschner-lobb-512.vti
```

It reports `render_ms`, `readback_ms`, `flip_ms` (making the picture top-row-first), `encoder_write_ms`, `encoder_latency_ms` (frame written until its encoded bytes came back: pipe, RGBA to YUV conversion and the encode) and `frame_ms` (the loop), plus the achieved frame rate unpaced and the stream's bit rate. `--shading on|off` (default off, the cheaper setting from the sweep), `--step` (ray step), `--size`, `--bitrate-kbps` and `--fps` are options. `--encoder x264` runs the software fallback; its numbers are never NVENC numbers.

## Paste back

The whole output of each probe, including the `PROBE_JSON` lines. Do not turn Smart App Control off to make a probe pass: a blocked result is useful information.

## What I could and could not check without the machine

`make_vti.py` and the synthetic data were run against real VTK 9.7 on Linux: files read back identical and the axis order is right. `paraview_probe.py` and `volume_probe.py` ran against the same VTK under a software OpenGL renderer and correctly flagged it as software. `encode_probe.ps1` was **not run** here (no PowerShell or NVENC); its ffmpeg command lines were checked with the software encoder. On the GPU machine, probes 1 and 2 have been run (see `docs/spikes/m0.4-paraview-nvenc.md`).
