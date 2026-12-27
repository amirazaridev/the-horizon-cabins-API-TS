# syntax=docker/dockerfile:1

# ---------- Base ----------
FROM node:22-alpine AS base
WORKDIR /app
# Prisma CLI / engines need OpenSSL at build time and in the runtime image.
RUN apk add --no-cache openssl
COPY package.json package-lock.json ./

# ---------- Dependencies (build) ----------
FROM base AS deps
# package.json has a postinstall hook (`prisma generate`), so the schema and
# config must exist before `npm ci` runs.
COPY prisma7.config.ts ./
COPY prisma ./prisma
RUN npm ci

# ---------- Build ----------
FROM deps AS build
COPY tsconfig.json tsconfig.build.json ./
# The Prisma client is generated into src/generated/prisma and is not committed.
RUN npx prisma generate

COPY src ./src
RUN npm run build

# ---------- Production dependencies ----------
# prisma CLI is kept in the runtime image because the entrypoint runs
# `prisma migrate deploy` before starting the API.
FROM base AS prod-deps
COPY prisma7.config.ts ./
COPY prisma ./prisma
# --ignore-scripts avoids the root postinstall failing before the Prisma CLI
# exists; the following install runs scripts with prisma and the schema present.
RUN npm ci --omit=dev --ignore-scripts \
  && npm install --no-save --package-lock=false --omit=dev prisma@7.10.0

# ---------- Runtime ----------
FROM node:22-alpine AS runtime
ENV NODE_ENV=production \
    PORT=3001
WORKDIR /app
RUN apk add --no-cache openssl

COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/prisma ./prisma
COPY --from=build --chown=node:node /app/tsconfig.json ./
COPY --chown=node:node package.json prisma7.config.ts docker-entrypoint.sh ./
RUN chmod +x docker-entrypoint.sh

USER node
EXPOSE 3001

ENTRYPOINT ["./docker-entrypoint.sh"]
