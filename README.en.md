# Shangtu Studio · 商图工坊

> From one selling point to a complete e-commerce image suite.  
> Doubao prompt optimization + Flux Art image generation + editable poster composer. Zero runtime dependencies, ready for GitHub.

[GitHub](https://github.com/xiaoPaha/shangtu-studio) · [中文 README](README.md) · [OpenAPI](openapi.yaml) · [Examples](examples/) · [Flux Art](https://flux-art.cn)

![Shangtu Studio](docs/screenshots/home.webp)

## What it is

Shangtu Studio turns a structured product brief into an executable visual system:

1. **Brief** — product facts, selling points, audience, platform, brand palette, aspect ratio, text mode.
2. **Optimizer** — a deterministic, local rule engine builds a Doubao-ready Chinese prompt, a Flux-ready English prompt, negatives, visual DNA, storyboard plans, a brief score and a compliance first pass.
3. **Generation** — a server-side proxy for Flux Art OpenAPI: create task, poll task, signed image proxy.
4. **Composer** — overlay accurate Chinese/English typography on the generated image with Canvas and export PNG.

It is also an API product: prompt optimization, metadata, prompt library, model catalog, task creation and polling have an OpenAPI 3.1 contract and runnable examples.

> Not affiliated with Flux Art or ByteDance/Doubao. Model availability, parameters, pricing and plan eligibility are governed by Flux Art's current documentation.

## Features

- 5 workflows: white-background listing, campaign hero, lifestyle scene, three-frame series, six-screen PDP.
- Image edit: upload an existing JPG/PNG/WebP, choose background/scene/lighting/colour/local changes, and generate a bilingual edit instruction.
- Brand colour picker: 24 presets plus custom HEX, one or several colours (up to eight), applied to the brief and visual palette.
- Toy category: bricks, plush, figures and model kits with dedicated material, scene, lighting and safety presets.
- 40 bilingual prompt cards across white background, promo, scene, series, PDP, industry, craft and Doubao playbooks.
- Doubao system prompt + user message + iteration prompts.
- Flux Art model catalog, async task creation, progressive polling, error/`request_id` mapping, idempotency keys.
- Visual DNA: palette, light direction, colour temperature, camera height, lens, backdrop and prop family.
- Compliance first pass: absolute claims, medical claims, food/maternal claims, numeric substantiation.
- Poster composer with four layouts, light/ink type, accent colour, PNG export.
- No npm dependencies, no build step, Dockerfile, CI, Node tests, MIT license.

## Quick start

```bash
git clone https://github.com/xiaoPaha/shangtu-studio.git
cd shangtu-studio
npm start
```

Open `http://127.0.0.1:8787` (Node 20.11+).

No API key is needed to try the optimizer, score, library, storyboards, demos and poster composer. For real image generation:

```bash
cp .env.example .env
# Set FLUX_ART_API_KEY=fa_live_...
npm start
```

Or use the **Connect Flux Art** button in the UI. The temporary key is stored in sessionStorage and forwarded by the local server only; production deployments should use the server-side environment variable and set `ALLOW_CLIENT_KEY=false`.

For image edit, Flux Art must be able to fetch the uploaded image over public HTTPS. Set `PUBLIC_BASE_URL` to your deployed HTTPS origin (or an HTTPS tunnel). On localhost, upload preview and prompt generation work, but direct edit generation is blocked until a public URL exists. See [deployment notes](docs/deployment.md#image-edit).

Create a key at [Flux Art API key management](https://flux-art.net/zh/openapi/api-key). A paid plan may be required; check current plan eligibility.

## Workflow

1. Fill the brief.
2. Optionally upload an existing image and describe the one thing to change.
3. Pick a workflow.
4. Click **优化提示词**.
5. Review the Chinese prompt, English prompt, negatives, Doubao system message, edit block and compliance flags.
6. Connect Flux Art, choose model/size/aspect, generate.
7. Compose the final poster, or generate the remaining series/PDP frames.
8. For stronger consistency, use an approved image URL as an `edit` reference.

## API

```bash
node examples/openapi-demo.mjs
```

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/optimize` | Brief → bilingual prompts, plans, score, compliance |
| GET | `/api/meta` | Workflows, categories, styles, platforms, demo briefs |
| GET | `/api/library` | 40 bilingual cards (`category`, `q`) |
| POST | `/api/uploads` | Upload an existing image; returns preview + optional public URL |
| GET | `/api/uploads/:token` | Short-lived public image for preview / Flux edit |
| GET | `/api/flux/models` | Live Flux Art image model catalog |
| POST | `/api/flux/generate` | Create an image task |
| GET | `/api/flux/tasks/:id` | Poll a task and get signed proxy images |
| GET | `/api/assets/:token` | HMAC-signed image proxy |

See [`openapi.yaml`](openapi.yaml) and [`examples/README.md`](examples/README.md).

## Architecture

```text
Browser
  │ POST /api/optimize
  ▼
src/optimizer ──► zh prompt + en prompt + negatives + DNA + plans + score
  │
  │ POST /api/flux/generate (server key)
  ▼
Flux Art /images/generations ──► task id
  │                               │
  │ GET /api/flux/tasks/:id ◄─────┘
  ▼
signed /api/assets/:token ──► Canvas composer ──► PNG
```

The optimizer is deterministic: no LLM call, no extra cost, reproducible tests. The only paid step is Flux Art image generation.

## Security

- Server-side key only; never returned to the browser or logged.
- Optional temporary key in sessionStorage for local use.
- Signed, expiring image proxy; HTTPS only; blocks localhost/private IP literals; no redirects.
- Uploads: JPEG/PNG/WebP only, magic-byte validation, memory-only, 1-hour TTL, no disk writes.
- Request body limit, rate limit, CSP, strict content types.
- `.env` ignored; `npm run check` scans for `fa_live_` key leakage.
- Compliance checks are a first pass, not legal advice.

## Test & deploy

```bash
npm test
npm run check
docker compose up --build
```

See [`docs/deployment.md`](docs/deployment.md) and [`docs/architecture.md`](docs/architecture.md).

## GitHub publishing

Published at [xiaoPaha/shangtu-studio](https://github.com/xiaoPaha/shangtu-studio): MIT license, `.gitignore`, `.env.example`, CI, Docker, OpenAPI, tests and screenshots.

```bash
git clone https://github.com/xiaoPaha/shangtu-studio.git
```

Checklist: [`docs/github-publish.md`](docs/github-publish.md).

## Known limits

- Image models still misrender Chinese type; use the no-text + Canvas composer path for production.
- AI does not know the real packaging unless a reference image is supplied; verify colour, material, logo and proportions.
- Local image edit needs a public HTTPS image URL; configure `PUBLIC_BASE_URL` or paste an existing public URL.
- Flux Art model IDs, parameters and prices change; use `/models` and current official docs.
- The demo assets are hand-drawn SVGs, not AI outputs, and are labelled as such.

## License

MIT. All third-party names and trademarks belong to their owners.
