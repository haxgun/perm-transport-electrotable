FROM oven/bun:1.4.4 AS build

WORKDIR /app

COPY package.json bun.lock ./
COPY packages/shared/package.json ./packages/shared/package.json
COPY packages/transperm-api/package.json ./packages/transperm-api/package.json

RUN bun install --frozen-lockfile

COPY . .
RUN bun run build

FROM nginx:alpine AS runtime

COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/ /usr/share/nginx/html/

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1/ || exit 1
