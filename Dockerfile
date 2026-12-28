# Stage 1: build @ape-acu/shared e exportação Web do Expo (apps/mobile/dist)
FROM node:24-slim AS builder

WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/shared/package.json ./packages/shared/package.json
COPY apps/api/package.json ./apps/api/package.json
COPY apps/mobile/package.json ./apps/mobile/package.json

RUN npm ci --ignore-scripts

COPY packages/shared ./packages/shared
COPY apps/api ./apps/api
COPY apps/mobile ./apps/mobile
COPY scripts ./scripts

RUN npm run build

# Stage 2: runtime enxuto Node 24 servindo API (/api/v1/*) + Web SPA (apps/mobile/dist)
FROM node:24-slim AS runtime

WORKDIR /app

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3001 \
    APE_ACU_DB_PATH=/var/data/ape-acu.sqlite

COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/packages/shared/package.json ./packages/shared/package.json
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/apps/api ./apps/api
COPY --from=builder /app/apps/mobile/dist ./apps/mobile/dist
COPY --from=builder /app/scripts ./scripts

RUN mkdir -p /var/data /app/node_modules/@ape-acu && \
    ln -s /app/packages/shared /app/node_modules/@ape-acu/shared

EXPOSE 3001

CMD ["node", "apps/api/src/server.ts"]
