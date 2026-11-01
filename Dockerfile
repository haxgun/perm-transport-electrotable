FROM oven/bun:1.4.4 AS build

WORKDIR /app

COPY package.json bun.lock ./
COPY packages/shared/package.json ./packages/shared/package.json
COPY packages/transperm-api/package.json ./packages/transperm-api/package.json

RUN bun install --frozen-lockfile

COPY . .
RUN bun run build

FROM busybox:1.37 AS export

COPY --from=build /app/dist/ /dist/
