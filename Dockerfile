# syntax=docker/dockerfile:1

FROM node:22-bookworm-slim AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@10.33.0 --activate
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

# Reuse the locked dependencies (including tsx) without building the website.
FROM deps AS crawler
ENV NODE_ENV=production
COPY tsconfig.json ./
COPY crawler ./crawler
COPY scripts/gsc-*.ts ./scripts/
COPY src ./src
COPY data ./data
USER node
ENTRYPOINT ["node", "--import", "tsx", "crawler/index.ts"]

FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Standalone build does not need a live database.
ENV NEXT_TELEMETRY_DISABLED=1
# NEXT_PUBLIC_* is inlined at compile time; pass via --build-arg (optional).
ARG NEXT_PUBLIC_GA_MEASUREMENT_ID
ENV NEXT_PUBLIC_GA_MEASUREMENT_ID=$NEXT_PUBLIC_GA_MEASUREMENT_ID
RUN pnpm build

FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

RUN groupadd --system --gid 1001 nodejs \
  && useradd --system --uid 1001 --gid nodejs nextjs

COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
# Optional static assets (directory may be empty)
COPY --from=builder /app/public ./public

USER nextjs
EXPOSE 3000
CMD ["node", "server.js"]
