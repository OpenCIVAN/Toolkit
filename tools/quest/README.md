# Quest test harness

ADB + CDP harness for automated checks on Meta Quest headsets (M0.3). Design: `docs/10_BUILD_PLAN.md` §5. It drives Quest Browser over the DevTools protocol (`playwright-core`, no browser download) and uses `adb` for device control and screenshots.

## One-time setup (you, on the PC the headset is plugged into)

1. Meta developer mode on, USB cable connected, "Allow USB debugging" accepted in the headset.
2. [Android platform-tools](https://developer.android.com/tools/releases/platform-tools) with `adb` on `PATH` (or pass `--adb <path>`). `adb devices` must list the Quest as `device`.
3. Node 22.18+ (24 recommended) and `pnpm install` at the repo root. The CLI runs TypeScript directly; there is no build step.
4. Wireless (optional): `adb tcpip 5555`, then `adb connect <quest-ip>:5555`.

## Commands

Run from the repo root as `pnpm quest:<command>`; output is JSON on stdout.

| Command | What it does |
|---|---|
| `quest:devices` | List adb devices (serial, state, model) |
| `quest:open <url>` | Open a URL in Quest Browser |
| `quest:enter-vr` | Click **Enter VR** on the open page (a CDP click counts as a user gesture) |
| `quest:metrics` | Print `window.__civa.stats` of the open page (fps, frame ms, in-XR) |
| `quest:shot` | `adb screencap` into `quest-out/`; flags a mostly-black capture |
| `quest:record [--seconds 15]` | Record the display with `scrcpy`, video only (needs scrcpy on `PATH`; `--no-audio` is passed because a Quest refuses scrcpy's audio capture) |
| `quest:check <url> --scenario <name>` | Run a scenario; prints a JSON report; exit code 1 on failure |

The first time a command needs the page it runs `adb forward tcp:9222 localabstract:chrome_devtools_remote`. For a `localhost` URL, `check` also runs `adb reverse` for that port, so the Quest can reach your dev server over USB.

```bash
pnpm dev                                                # in one terminal
pnpm quest:check http://localhost:5173 --scenario hello-webxr   # in another
```

### Options

`--no-wake` (do not hold the keep-awake override; by default the harness broadcasts `prox_close` so the headset behaves as if worn while it runs, and releases it afterwards), `--serial <id>` (needed with several headsets), `--profile quest|desktop`, `--min-fps <n>`, `--sample-seconds <n>`, `--strict` (console warnings fail), `--out <dir>` (default `quest-out/`), `--endpoint <url>` (skip adb; e.g. desktop Chrome started with `--remote-debugging-port=9222`), `--no-adb`, `--adb <path>`.

### Report

`check` prints and saves (to `quest-out/<time>-<scenario>.json`) `{ pass, scenario, url, profile, device, fps, inXr, checks[], console{failing, warnings, known}, screenshot{path, blackRatio, suspectBlack}, startedAt, durationMs }`.

- **Pass** = every check passes and no console error or uncaught exception. Warnings only count with `--strict`.
- The known `THREE.Clock … deprecated` warning (upstream R3F, D-024) is listed under `console.known` and never fails. Add other accepted warnings to `KNOWN_CONSOLE` in `src/result.ts`, with a reason in `docs/00_MEMORY.md`.
- `screenshot.suspectBlack: true` means the capture is nearly all black, so do not use it as evidence; `screencap` often cannot see an immersive session. Use `quest:record` instead.

## Scenarios

| Name | Checks |
|---|---|
| `hello-webxr` | page loads; `window.__civa` appears; page is visible and receiving animation frames; (quest profile) Enter VR makes `inXr` true; average fps ≥ 72 (quest) or ≥ 30 (desktop), compared after rounding |
| `webcodecs-spike` | M0.5 spike page (`/spike-webcodecs.html`): publishes `window.__civa.spike`; quest profile enters VR first and adds `start=xr` so timing happens inside the session; checks decoder support, all frames decoded, no decoder errors; **reports** decode and decode-to-texture times (not gated) in the report's `data`. See `docs/spikes/m0.5-webcodecs.md` |
| `warp-spike` | M0.6 spike page (`/spike-warp.html`): same page contract as above; **reports** frame time and GPU time per draw (timer queries when the browser has them) for `grid=128`/`256` and `mode=quad`. See `docs/spikes/m0.6-mesh-warp.md` |
| `e2e-loop` | M0.7 spike page (`/spike-e2e.html`): needs the bridge and renderer running and `adb reverse tcp:8787 tcp:8787`; fails if no frames arrive; **reports** content latency and its stages. See `docs/spikes/m0.7-e2e-loop.md` |

The three spike scenarios share `src/scenarios/spike-page.ts` (open the page, check the hook and `__civa.stats`, enter VR, wait for `done`).

Scenarios live in `src/scenarios/`. Collaboration scenarios (`join-and-see`, `shared-edit`, …) arrive in P2 (`tests/collab/scenarios/`).

## Tests

```bash
pnpm vitest run tools/quest
```

Unit tests use a fake `adb` and a PNG built in the test. The integration test drives `check` against headless Chromium (same protocol as Quest Browser). It needs a Chromium build: set `CIVA_CHROMIUM_PATH`, or have Playwright's browser cache installed; otherwise those tests are skipped.

## What is not verified yet

**Verified on a Quest 2 (2026-11-05, Quest Browser 154):** `connectOverCDP` attaches through the forwarded socket, the CDP Enter VR click starts a session, the keep-awake override keeps the page rendering, and fps and console capture work. `hello-webxr` passed at about 120 fps.

**Still open:**
- ~~Whether `screencap` shows an immersive session~~ **answered 2026-11-24 (Quest 2, Quest Browser 154): yes.** The screenshots saved by `quest:check` for the M0.7 loop page and the M0.6 warp page (black ratios 0.41 to 0.79) both show the real immersive picture (user check), so `adb screencap` is usable evidence for a `check` run, and the 0.98 `suspectBlack` threshold needs no change: real VR pictures with a mostly dark background came in at 0.41 to 0.95 and were not flagged. `quest:record` (scrcpy) remains the way to see motion.
- **`quest:record` works** (verified 2026-11-24, Quest 2, scrcpy 5.0.1, installed with `winget install Genymobile.scrcpy`; the winget install does not put scrcpy on `PATH` in an already open window, so open a new one or add the package's `scrcpy-win64-*` folder to `$env:Path`). The first run failed because scrcpy's audio capture is refused by the headset (`Cannot create AudioRecord`) and takes the recording down; `--no-audio` fixed it, and the mp4 plays and shows the immersive VR view. Use `quest:record` as the way to see what the headset shows.
- Which of the keep-awake, the CDP click and the "page rendering" check was needed on its own; `--no-wake` lets you test the first.

## Known console warnings

`KNOWN_CONSOLE` in `src/result.ts` allowlists four upstream warnings seen on a Quest 2 (D-024, D-027). They stay visible under `console.known` and never fail a check, even with `--strict`.

## Windows with Smart App Control

The harness only needs Node, `playwright-core` (plain JavaScript) and Google's signed `adb.exe`, so it should not hit the block described in Q-008. If a native build tool in `node_modules` is blocked, report it there.
