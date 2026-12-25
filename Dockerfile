# syntax=docker/dockerfile:1

FROM node:22-alpine AS base
WORKDIR /app
# Mesma versão de packageManager em package.json
RUN npm install --global pnpm@10.0.0-rc.2
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY vendor ./vendor

FROM base AS build
RUN pnpm install --frozen-lockfile
COPY . .
# NEXT_PUBLIC_* é fixado no pacote do navegador. Segredos entram somente em tempo de execução.
ARG NEXT_PUBLIC_APP_URL=http://localhost:3000
ARG NEXT_PUBLIC_WS_URL=ws://localhost:3001
ARG NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=
ENV NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL \
    NEXT_PUBLIC_WS_URL=$NEXT_PUBLIC_WS_URL \
    NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=$NEXT_PUBLIC_GOOGLE_MAPS_API_KEY \
    NEXT_TELEMETRY_DISABLED=1
RUN pnpm run build && rm -rf .next/cache

FROM base AS dependencies
RUN pnpm install --prod --frozen-lockfile

# Aplicação, gateway de tempo real e migração usam esta imagem com comandos diferentes.
FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    TZ=UTC
COPY --from=dependencies /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/.next ./.next
COPY --from=build /app/public ./public
COPY package.json next.config.js server.js ./
COPY realtime ./realtime
COPY drizzle ./drizzle
COPY scripts/database-ssl.cjs scripts/migrate.cjs scripts/seed-rbac.js scripts/smoke-local-stack.cjs ./scripts/
USER node
EXPOSE 3000 3001
CMD ["node", "server.js"]
