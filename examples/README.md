# Runnable examples

All examples use Node.js 20+ and the built-in `fetch`; no dependencies.

## 1. Full local API demo (no key, no credits)

Starts the app on an ephemeral port, reads metadata, optimizes `sample-brief.json`, and searches the prompt library.

```bash
node examples/openapi-demo.mjs
```

To call an already-running server instead:

```bash
BASE_URL=http://127.0.0.1:8787 node examples/openapi-demo.mjs
```

PowerShell:

```powershell
$env:BASE_URL='http://127.0.0.1:8787'; node examples/openapi-demo.mjs
```

## 2. Flux Art direct smoke test

Validates the key and lists image models. **No credits are spent** in this mode.

```bash
export FLUX_ART_API_KEY="fa_live_..."
node examples/flux-art-smoke.mjs
```

Generate one 1K test image (spends credits):

```bash
node examples/flux-art-smoke.mjs --generate
```

With a custom prompt:

```bash
node examples/flux-art-smoke.mjs --generate --prompt "A matte black tumbler on seamless white, soft contact shadow"
```

## 3. cURL: optimize only

```bash
BASE="http://127.0.0.1:8787"

curl -X POST "$BASE/api/optimize" \
  -H "Content-Type: application/json" \
  --data-binary @examples/sample-brief.json
```

## 4. cURL: create a Flux Art task through the app proxy

The server must have `FLUX_ART_API_KEY` configured (recommended), or send a temporary `X-Flux-Key` header.

```bash
curl -X POST "$BASE/api/flux/generate" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "gpt-image-2.6-flare",
    "mode": "generate",
    "prompt": "A premium serum on a deep green geometric set, soft key light, 85mm, commercial product photography.",
    "aspectRatio": "1:1",
    "size": "1K"
  }'
```

The response includes `task.id` and a signed `proxyUrl`. Poll:

```bash
curl "$BASE/api/flux/tasks/TASK_ID"
```

## 5. Upload an existing image (image edit)

`POST /api/uploads` accepts a JSON data URL and returns a preview plus, when `PUBLIC_BASE_URL` is configured, a public HTTPS URL that Flux Art can read:

```bash
curl -X POST "$BASE/api/uploads" \
  -H "Content-Type: application/json" \
  -d '{
    "filename": "existing.png",
    "mimeType": "image/png",
    "dataUrl": "data:image/png;base64,..."
  }'
```

Then pass the returned `upload.publicUrl` into `referenceUrl` for `POST /api/optimize`, and into `imageUrls` with `mode: "edit"` for `POST /api/flux/generate`.

On localhost without a public HTTPS origin, upload works for preview and prompt generation, but direct Flux edit is blocked. See [deployment docs](../docs/deployment.md#image-edit).

## Notes

- The Flux Art API is asynchronous: `POST /images/generations` → `GET /tasks/{task_id}`.
- Every new task needs a fresh `Idempotency-Key`; reuse it only when retrying the same request after a timeout or 5xx.
- Task reads are limited to 120 requests/minute per account. Use progressive polling.
- `size`, `aspect_ratio`, and model capabilities can change; always read `GET /models` before locking production parameters.
