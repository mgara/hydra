# Deploying HYDRA

Two independent parts, two deploy paths:

| Part | What it is | Runs on |
|---|---|---|
| **Device server + web UI** (`apps/server`, `apps/web`) | Irrigation controller + local web UI, local libsql DB, works offline | Raspberry Pi |
| **Cloud service** (`apps/cloud`) | Fastify auth + settings sync, Postgres-backed | Homeserver (Docker) |

They're decoupled — updating one never requires touching the other.

---

## 1. Device server (Raspberry Pi) 

From your Mac:

```bash
yarn deploy
```

Builds server + web, commits the `dist/` artifacts, pushes to GitHub, then SSHes
to the Pi (`pi@hydra.local`), pulls, and restarts via PM2.

**When dependencies changed** (added/removed an npm package):

```bash
yarn deploy --deps
```

Also builds a Linux ARM64 `node_modules` in Docker and rsyncs it to the Pi — the
Pi Zero can't run `yarn install` itself (not enough RAM).

**Overrides:** `PI_HOST` (default `pi@hydra.local`), `PI_DIR` (default `/home/pi/hydra`).

```bash
PI_HOST=pi@192.168.1.50 yarn deploy
```

### One-time Pi setup (already done — for reference)
- `pigpio` C library built from source, then `sudo ldconfig`
- PM2 installed globally and symlinked into `/usr/local/bin` (node + pm2)
- Passwordless sudo for `pi` via `visudo`
- Native modules (`pigpio`, `i2c-bus`, `bleno`) are compiled on the Pi and cached
  under `~/.cache/`; the deploy script restores them automatically.

---

## 2. Cloud service (Homeserver via Portainer)

**Build + push the image** from your Mac:

```bash
./scripts/build-cloud.sh           # tags :latest
./scripts/build-cloud.sh v3.1.0    # tags :v3.1.0 and :latest
```

Defaults: registry `registry.local.home`, platform `linux/amd64` (homeserver arch).
Overrides: `REGISTRY`, `IMAGE`, `PLATFORM`, `PUSH=false` (build without pushing).

**Deploy in Portainer:**
1. Stacks → Add stack → paste `apps/cloud/docker-compose.portainer.yml`
2. Set environment variables (below), then Deploy
3. To update later: re-pull image + redeploy the stack

### Environment variables
| Var | Required | Notes |
|---|---|---|
| `DB_URL` | ✅ | Supabase **session pooler** string (port 5432, IPv4) |
| `JWT_SECRET` | ✅ | `openssl rand -hex 32`; must stay stable |
| `DB_SSL` | – | `require` for Supabase, `false` for a local non-SSL Postgres |
| `DB_PREPARE` | – | `false` **only** for the transaction pooler (port 6543) |
| `CLOUD_PORT` | – | Default `4000` |
| `DB_KEEPALIVE_MINUTES` | – | Default `30`; `SELECT 1` ping to keep free-tier DB warm; `0` disables |

> **Supabase note:** the direct host `db.<ref>.supabase.co` is IPv6-only and won't
> resolve from a Docker container. Use the IPv4 **Supavisor pooler** from
> Dashboard → Connect (host `aws-0-<region>.pooler.supabase.com`, user
> `postgres.<ref>`). Session pooler (5432) is simplest — prepared statements work.

### Registry access
`registry.local.home` is HTTP, so it must be listed under `insecure-registries` in
the Docker daemon config on **both** the Mac (to push) and the homeserver (to pull),
and requires `docker login registry.local.home`.

---

## Web app cloud URL
The web UI's cloud endpoint is baked in **at build time** on the Mac from
`apps/web/.env.local` → `VITE_CLOUD_URL`. It is not read on the Pi at runtime. To
change it: edit that file and re-run `yarn deploy`.
