# syntax=docker/dockerfile:1

FROM node:20-bookworm-slim AS builder
WORKDIR /app

COPY package.json package-lock.json* tsconfig.base.json ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/gdl/package.json packages/gdl/
COPY packages/runtime/package.json packages/runtime/
COPY packages/compiler/package.json packages/compiler/
COPY packages/llm/package.json packages/llm/
COPY packages/agents/package.json packages/agents/
COPY packages/qa/package.json packages/qa/
COPY packages/adapters/package.json packages/adapters/

RUN npm ci || npm install

COPY . .
ARG VITE_API_BASE_URL=""
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
RUN npm run build

FROM node:20-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8787
ENV GAMES_PORT=8788
ENV DATA_DIR=/app/data
ENV STATIC_WEB_DIR=/app/apps/web/dist

COPY --from=builder /app/package.json /app/package-lock.json* ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/apps/server/package.json ./apps/server/package.json
COPY --from=builder /app/apps/server/dist ./apps/server/dist
COPY --from=builder /app/apps/server/migrations ./apps/server/migrations
COPY --from=builder /app/apps/web/dist ./apps/web/dist
COPY --from=builder /app/packages ./packages

EXPOSE 8787 8788
CMD ["node", "apps/server/dist/index.js"]

