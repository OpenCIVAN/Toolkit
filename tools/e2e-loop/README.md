# e2e-loop (M0.7, throwaway)

Bridge between the headset's WebSocket and the render worker process, plus a headless probe client. It exists only for spike M0.7 and is deleted or replaced after the P0 gate. How to run it, what it measures and the results: `docs/spikes/m0.7-e2e-loop.md`.

```bash
node src/bridge.ts --port 8787 -- <renderer command ...>      # the renderer reads pose lines on stdin
node src/probe-client.ts --url ws://localhost:8787 --seconds 10 --out loop.h264
pnpm --filter @civa/e2e-loop test
```

No dependencies: `src/ws.ts` is a small RFC 6455 server (text and binary, ping/pong, 64-bit lengths, fragmented client messages; no extensions or compression).
