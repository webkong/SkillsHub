FROM node:20-bookworm-slim AS base
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

FROM base AS deps
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN corepack enable pnpm && pnpm install --frozen-lockfile

FROM base AS builder
WORKDIR /app
ENV DATABASE_URL=postgresql://skillshub:skillshub123@localhost:5432/skillshub
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN corepack enable pnpm && pnpm exec prisma generate && pnpm build

FROM base AS migrator
WORKDIR /app
ENV NODE_ENV=production
ENV DATABASE_URL=postgresql://skillshub:skillshub123@postgres:5432/skillshub
RUN corepack enable pnpm
COPY --from=deps /app/node_modules ./node_modules
COPY package.json pnpm-lock.yaml prisma.config.ts tsconfig.json ./
COPY prisma ./prisma
CMD ["sh", "-c", "pnpm exec prisma db push --accept-data-loss && pnpm exec prisma db seed"]

FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
USER nextjs
EXPOSE 3000
CMD ["node", "server.js"]

FROM pgvector/pgvector:pg16 AS standalone
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV PGDATA=/data/postgres
ENV REDIS_DATA_DIR=/data/redis
ENV PATH="/usr/lib/postgresql/16/bin:${PATH}"
COPY --from=base /usr/local/bin/node /usr/local/bin/node
COPY --from=base /usr/local/bin/npm /usr/local/bin/npm
COPY --from=base /usr/local/bin/npx /usr/local/bin/npx
COPY --from=base /usr/local/bin/corepack /usr/local/bin/corepack
COPY --from=base /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN apt-get update \
  && apt-get install -y --no-install-recommends redis-server gosu openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && ln -sf ../lib/node_modules/corepack/dist/corepack.js /usr/local/bin/corepack \
  && corepack enable pnpm \
  && mkdir -p /data/postgres /data/redis \
  && chown -R postgres:postgres /data/postgres \
  && chown -R redis:redis /data/redis
COPY --from=deps /app/node_modules ./node_modules
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
COPY package.json pnpm-lock.yaml prisma.config.ts tsconfig.json ./
COPY prisma ./prisma
COPY scripts ./scripts
COPY docker/standalone-entrypoint.sh /usr/local/bin/standalone-entrypoint.sh
RUN chmod +x /usr/local/bin/standalone-entrypoint.sh
VOLUME ["/data"]
EXPOSE 3000
ENTRYPOINT ["standalone-entrypoint.sh"]
CMD ["node", "server.js"]
