# ── Stage 1: build ──────────────────────────────────────
FROM node:22-slim AS builder

WORKDIR /app

# Install deps (self-contained app — no workspace deps)
COPY package.json ./
RUN npm install

# Compile TypeScript → dist/
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

# ── Stage 2: runtime ────────────────────────────────────
FROM node:22-slim AS runtime

ENV NODE_ENV=production
WORKDIR /app

# Production deps only
COPY package.json ./
RUN npm install --omit=dev && npm cache clean --force

# Built output
COPY --from=builder /app/dist ./dist

# Cloud API port (overridable via CLOUD_PORT)
EXPOSE 4000

USER node

CMD ["node", "dist/index.js"]
