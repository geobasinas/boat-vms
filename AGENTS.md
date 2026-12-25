# AGENTS.md

Guidance for coding agents (and humans) working in this repository.

## What this is

A local dashboard (Bun + TypeScript) that provisions **Boat** VMs ("sandboxes") and bootstraps each one with **Tailscale** and **T3 Code**. The backend is a single Bun HTTP server; the frontend is a zero-build vanilla JS app in `public/`.

## Commands

```bash
bun install          # install deps (bun.lock is committed — keep it in sync)
bun run dev          # dev server with watch, http://localhost:4040
bun run start        # run without watch
bun run typecheck    # tsc --noEmit — always run this before finishing
```

The `genname` package has its own tests (plain `node --test`):

```bash
cd packages/genname && bun run test
```

There is no test suite for the app itself. Smoke-test by running `bun run dev` — the server starts fine with a missing/partial `.env` (it logs warnings and API routes degrade gracefully).

## Architecture

| Path | Responsibility |
| --- | --- |
| `src/index.ts` | `Bun.serve` entrypoint; routes `/api/*` to the API handler, everything else to `STATIC_FILES` |
| `src/config.ts` | `loadConfig()` — the single place env vars are read |
| `src/types.ts` | Shared types (`VmViewModel`, `VmLocalMeta`, `SetupStatus`, …) |
| `src/routes/api.ts` | Top-level API router (`/api/health`, `/api/usage`, `/api/meta`) + error formatting |
| `src/routes/sandboxes.ts` | `/api/sandboxes*` REST endpoints |
| `src/routes/viewModel.ts` | Maps raw Boat states to UI states (`mapUiState`, `toViewModel`) |
| `src/services/boat.ts` | Thin wrapper over `@boatdev/sdk`; helpers in `src/services/boat/` (`errors.ts`, `meta.ts`, `usage.ts`) |
| `src/services/provisioner.ts` | Runs `PROVISION_STEPS` in the background; steps isolated in `src/services/provisioner/steps/` + `shell.ts`, `types.ts` |
| `src/services/tailscale.ts` | Tailscale admin API — deletes devices on VM removal |
| `src/store/state.ts` | `StateStore` — in-memory map persisted to `data/state.json` |
| `public/` | Modular vanilla ES modules (`app.js`, `api.js`, `theme.js`, `usage.js`, `vmList.js`, `vmCard.js`, `newVmModal.js`, `envDropdown.js`, `icons.js`, `bg.js`) |
| `deploy/` | Sanitized `boat-vms.service` systemd unit template |
| `packages/genname/` | Vendored CommonJS name generator used for VM names |

## Conventions & invariants

- **No build step, no framework.** Backend is Bun-native TypeScript; frontend is plain JS served as static files. Don't introduce a bundler or frontend framework.
- **New static assets** must be registered in the `STATIC_FILES` map in `src/index.ts`, or they will 404.
- **New env vars** go in `loadConfig()` (`src/config.ts`), `.env.example`, and the README config table — in the same change.
- **Provisioning steps** live as individual files in `src/services/provisioner/steps/` and are registered in `src/services/provisioner/steps/index.ts` (`PROVISION_STEPS`), run sequentially in the background. Each step receives a `ProvisionContext`, and its `name` is shown in the UI as `setupStep`. Keep step scripts idempotent (e.g. `if [ ! -x ... ]` guards) since VMs may be resumed across sleeps.
- **Shell safety:** every remote command goes through `boat.runCommand` as `bash -lc '<script>'` with `set -euo pipefail`. Always wrap interpolated values in `shellSingleQuote()`. Never build shell strings with raw template values.
- **Structured output from scripts:** remote scripts communicate back via `KEY=value` lines in stdout (e.g. `TS_DNS=`, `TS_ID=`, `T3_PAIR_URL=`), parsed by line prefix. Follow this pattern for new steps.
- **Errors:** the API handler catches everything and returns `{ "error": message }` with a status from `formatBoatError`. Don't leak stack traces to responses.
- **VM state mapping:** `mapUiState()` in `src/routes/viewModel.ts` collapses raw Boat states (`creating`, `archived`, …) into three UI states: `Running`, `Sleeping`, `Setting up`. Update it if Boat adds states.
- **Delete flow is intentionally defensive:** deauth Tailscale in the VM → remove the Tailscale device (by ID, falling back to hostname/DNS match) → delete the sandbox → clear local state. Cleanup failures are swallowed so deletion still succeeds. Preserve this behavior.
- **State store:** `data/state.json` is gitignored runtime state, written synchronously on every mutation. Never store secrets in it.
- **Hostnames:** `sanitizeHostname()` must stay DNS-safe: lowercase, `a-z0-9-`, max 63 chars, fallback `boat-vm`.

## Validation checklist

1. `bun run typecheck` passes.
2. `cd packages/genname && bun run test` passes if you touched `packages/genname`.
3. `bun run dev` starts and `GET /api/health` returns `{ ok: true }`.
4. Never commit `.env` or `data/` (both gitignored). `bun.lock` **is** committed.

## Style

- ES modules, named exports, `type`-only imports where possible.
- Interfaces live in `src/types.ts` unless they are internal to one module.
- Async service methods throw; the route layer formats errors.
- Frontend: no build tooling, Tailwind utility classes via CDN, Lucide icons through `public/icons.js`.
