FROM node:22-bookworm-slim AS base
# OpenSSL est nécessaire à Prisma pour appliquer les migrations.
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app

FROM base AS server-build
COPY server/package.json server/package-lock.json ./
RUN npm ci
COPY server/ ./
RUN npm run build && npm prune --omit=dev

FROM base AS app
ENV NODE_ENV=production
COPY --from=server-build /app ./
USER node
CMD ["sh", "-c", "node_modules/.bin/prisma migrate deploy && exec node dist/main.js"]

FROM base AS web-build
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

FROM caddy:2 AS web
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=web-build /app/dist /srv
