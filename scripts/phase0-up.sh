#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if ! docker info >/dev/null 2>&1; then
  echo "Docker is not accessible for this user."
  echo "One-time fix:"
  echo "  sudo usermod -aG docker \"\$USER\""
  echo "  # then log out/in (or: newgrp docker)"
  echo "After that, re-run: pnpm docker:up && bash scripts/phase0-up.sh"
  exit 1
fi

if [[ ! -f .env ]]; then
  cp .env.example .env
  echo "Created .env from .env.example"
fi

pnpm docker:up
echo "Waiting for Postgres..."
until docker compose exec -T postgres pg_isready -U cascade -d cascade >/dev/null 2>&1; do
  sleep 1
done

# Prisma CLI loads .env from packages/database — keep it linked to repo root
ln -sfn ../../.env packages/database/.env

pnpm db:generate
pnpm db:migrate:deploy
pnpm db:seed

echo ""
echo "Phase 0 data ready. Start API with: pnpm dev:api"
echo "Health: http://localhost:3001/v1/health"
