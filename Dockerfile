FROM oven/bun:1.4.4 AS bun
FROM node:24-bookworm-slim AS build
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun

WORKDIR /app

COPY package.json bun.lock ./
COPY packages/shared/package.json ./packages/shared/package.json
COPY packages/transperm-api/package.json ./packages/transperm-api/package.json

RUN bun install --frozen-lockfile

COPY . .
RUN bun run build

FROM busybox:1.37 AS export

COPY --from=build /app/dist/ /dist/
