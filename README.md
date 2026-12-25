# Boat VM Dashboard

A minimal local dashboard for provisioning and managing **Boat** VMs. Spin up a VM with one click and it automatically joins your **Tailscale** network and serves **T3 Code** over HTTPS — ready to pair with your T3 Code client.

Built with **Bun**, **TypeScript**, **`@boatdev/sdk`**, **Tailscale**, and a zero-build vanilla JS frontend (Tailwind CDN + Lucide icons).

## Features

- **One-click VMs** — create sandboxes in `small`, `default`, `large`, or `xlarge`, named automatically (via [packages/genname](packages/genname))
- **Automatic provisioning** — installs Tailscale, joins your tailnet with SSH enabled, installs T3 Code as a systemd service behind Tailscale Serve, and generates a one-time pairing deep link
- **Live setup progress** — each VM shows its current provisioning step and any errors
- **Usage & renewal summary** — top-left bar showing remaining VM hours, dollar usage, and subscription renewal date
- **Native SSH access** — one-click `ssh://user@<vm>.<tailnet>.ts.net` link (opens Termius on mobile or your OS SSH handler on desktop)
- **Sleep / wake / delete** — lifecycle controls with Tailscale device cleanup on delete
- **Pairing links** — refresh the T3 Code pairing URL at any time (desktop deep link + mobile copy-and-open flow)
- **Zero build step** — Bun runs TypeScript directly and serves the frontend as static files

## Quick start

1. Copy `.env.example` to `.env` and fill in your keys:
   - `BOAT_API_KEY` — from your [Boat dashboard](https://boat.dev/dashboard)
   - `TS_AUTHKEY` — a **Reusable** (non-ephemeral) auth key from the Tailscale Admin Console (enable **MagicDNS** and **HTTPS Certificates**)
   - `TS_API_KEY` *(optional)* — a Tailscale API access token (`tskey-api-...`) so deleted VMs are also removed from your tailnet

2. Install dependencies and start:

   ```bash
   bun install
   bun run dev
   ```

3. Open [http://localhost:4040](http://localhost:4040).

## Configuration

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `BOAT_API_KEY` | yes | — | Boat API key |
| `TS_AUTHKEY` | yes* | — | Reusable Tailscale auth key used to join new VMs to your tailnet |
| `TS_API_KEY` | no | — | Tailscale API token for removing devices on VM deletion |
| `PORT` | no | `4040` | Dashboard port |
| `DEFAULT_TTL_SECONDS` | no | `28800` | Auto-stop safety timer for new VMs (8 hours) |
| `BOAT_API_BASE` | no | `https://boat.dev/api/v1` | Boat API base URL |

\* required for automatic provisioning; the dashboard still runs without it.

## How it works

When you create a VM, a background provisioner runs this pipeline inside the sandbox:

```
Waiting for VM          →  boat.waitReady()
Setting up Tailscale    →  install tailscale, tailscale up --ssh, capture MagicDNS name
Installing T3 Code      →  install t3, systemd service behind "t3 serve --tailscale-serve"
Configuring T3 pairing  →  enable Linked Environments, generate t3code://pair... deep link
```

Progress is stored per VM in `data/state.json` (gitignored) and streamed to the UI. On delete, the dashboard deauths Tailscale in the VM, removes the device from your tailnet, deletes the sandbox, and clears local state.

## API

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Service status and configuration flags |
| `GET` | `/api/usage` | Remaining VM hours, dollar usage, and subscription renewal date |
| `GET` | `/api/meta` | Environments and available VM sizes |
| `GET` | `/api/sandboxes` | List VMs with UI state and pairing info |
| `POST` | `/api/sandboxes` | Create a VM (`{ "type": "default", "environment": "..." }`) |
| `POST` | `/api/sandboxes/:id/sleep` | Stop a VM |
| `POST` | `/api/sandboxes/:id/wake` | Resume a VM |
| `POST` | `/api/sandboxes/:id/pair` | Regenerate the T3 Code pairing URL |
| `POST` | `/api/sandboxes/:id/open` | Get (or generate) the pairing URL |
| `DELETE` | `/api/sandboxes/:id` | Delete a VM and clean up its Tailscale device |

## Project structure

```
src/
  index.ts                 Bun HTTP server entrypoint (API + static files)
  config.ts                Environment configuration
  types.ts                 Shared TypeScript types
  routes/
    api.ts                 Top-level API router (/api/health, /api/usage, /api/meta)
    sandboxes.ts           /api/sandboxes* endpoints
    viewModel.ts           UI state mapping (mapUiState, toViewModel)
  services/
    boat.ts                @boatdev/sdk client + sandbox lifecycle
    boat/                  Isolated helpers (errors.ts, meta.ts, usage.ts)
    provisioner.ts         Background Tailscale + T3 Code runner
    provisioner/           shell.ts, types.ts, and isolated steps/ (waitReady, tailscale, t3Code, t3Pairing)
    tailscale.ts           Tailscale admin API (device cleanup)
  store/state.ts           Lightweight JSON store (data/state.json)
public/
  index.html               Page shell and modals (Tailwind CDN)
  app.js                   Frontend entrypoint + polling
  api.js                   Fetch wrapper, escaping, mobile/SSH/pairing helpers
  theme.js                 Dark/light theme toggle
  usage.js                 Top-left usage & renewal bar
  vmList.js, vmCard.js     VM list state/actions and card rendering
  newVmModal.js, envDropdown.js  New VM modal and environment picker
  icons.js, bg.js          Lucide icons and background shader
deploy/                    Sanitized systemd service template + setup guide
packages/genname/          Vendored name generator (used for VM names)
```

## Development

```bash
bun run dev         # start with watch
bun run start       # start without watch
bun run typecheck   # tsc --noEmit
```

See [AGENTS.md](AGENTS.md) for architecture notes and contribution guidance.

## License

Private — all rights reserved.
