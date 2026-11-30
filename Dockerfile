FROM node:22-slim AS base
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@11.1.3 --activate

FROM base AS manifests
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY e2e/package.json e2e/package.json
COPY packages/internal/icons/package.json packages/internal/icons/package.json
COPY packages/internal/test-utils/package.json packages/internal/test-utils/package.json
COPY packages/tailwind-config/package.json packages/tailwind-config/package.json

FROM manifests AS builder
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm --filter @hyperscal/icons gen && \
    pnpm --filter @hyperscal/icons build && \
    pnpm build

FROM base AS runner
ENV NODE_ENV=production \
    PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
COPY --from=manifests --chown=node:node /app/ /app/
RUN chown node:node /app
USER node
RUN pnpm install --prod --frozen-lockfile --filter . --filter @hyperscal/test-utils
COPY --from=builder --chown=node:node /app/dist ./dist
COPY --from=builder --chown=node:node /app/server ./server
COPY --from=builder --chown=node:node /app/drizzle.config.ts ./drizzle.config.ts
COPY --from=builder --chown=node:node /app/drizzle ./drizzle
COPY --from=builder --chown=node:node /app/e2e/tests/bdd/features ./e2e/tests/bdd/features
COPY --from=builder --chown=node:node /app/packages/internal/test-utils/src ./packages/internal/test-utils/src
COPY --from=builder --chown=node:node /app/packages/internal/icons/dist ./packages/internal/icons/dist
COPY --from=builder --chown=node:node /app/packages/tailwind-config ./packages/tailwind-config
RUN mkdir -p /app/.cache
EXPOSE 3111
CMD ["node", "server/server.mjs"]
