# Table 2. Tech stack (source: Docs/baseline/03_TRD.md)

| Layer | Technology | Role |
|---|---|---|
| Client | three.js (WebGL2) · React 19 + R3F · uikit · Zustand | WebXR scene, spatial UI |
| Video decode | WebCodecs (H.264) | HW decode, per-frame metadata |
| Sync | Loro CRDT (client + Gateway) | Shared state, history, branch/merge |
| Gateway | Node · Fastify · ws · zod | Auth, roles, sync, RenderSpec |
| Render | ParaView 6 (EGL, headless) · Python | VTK readers, filters, view rendering |
| Encode | NVENC H.264 (PyNvVideoCodec) | Low-latency colour stream |
| Voice | LiveKit SFU (WebRTC) | Spatial voice |
| Store | PostgreSQL | Sessions, CRDT snapshots, datasets catalogue |
| Deploy | Docker Compose · Caddy (HTTPS) | One-box self-hosting |
