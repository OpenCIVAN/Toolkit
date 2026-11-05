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

## Paste back

The whole output of each probe, including the `PROBE_JSON` lines. Do not turn Smart App Control off to make a probe pass: a blocked result is useful information.

## What I could and could not check without the machine

`make_vti.py` and the synthetic data were run against real VTK 9.7 on Linux: files read back identical and the axis order is right. `paraview_probe.py` ran against the same VTK under a software OpenGL renderer and correctly flagged it as software. `encode_probe.ps1` was **not run** (no PowerShell or NVENC here); its ffmpeg command lines were checked with the software encoder.
