FROM docker:29-cli AS docker-cli
FROM node:22-slim AS base
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@11.1.3 --activate

FROM base AS manifests
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY e2e/package.json e2e/package.json
COPY packages/internal/icons/package.json packages/internal/icons/package.json
COPY packages/internal/test-utils/package.json packages/internal/test-utils/package.json
COPY packages/tailwind-config/package.json packages/tailwind-config/package.json

FROM manifests AS dependencies
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
RUN pnpm install --frozen-lockfile

FROM dependencies AS builder
COPY . .
RUN pnpm --filter @hyperscal/icons gen && \
    pnpm --filter @hyperscal/icons build && \
    pnpm build

FROM base AS runner
ENV NODE_ENV=production \
    PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates git && rm -rf /var/lib/apt/lists/*
COPY --from=docker-cli /usr/local/bin/docker /usr/local/bin/docker
COPY --from=dependencies --chown=node:node /app/ /app/
RUN pnpm --filter e2e exec playwright install --with-deps chromium && \
    npm install --global @playwright/cli@0.1.23 && \
    playwright-cli install-browser chromium
COPY --from=builder --chown=node:node /app/ /app/
RUN git init /app && git -c safe.directory=/app -C /app config core.autocrlf input && \
    git -c safe.directory=/app -C /app reset --mixed HEAD > /dev/null && \
    git -c safe.directory=/app -C /app rev-parse HEAD > /opt/hypertest-image-commit && \
    mkdir -p /app/.cache /app/e2e/.features-gen && chown node:node /app && \
    chown -R node:node /app/.git /app/.cache /app/e2e/.features-gen
ENV QREX_CLI_BROWSER=chromium
USER node
EXPOSE 3111
CMD ["node", "server/container-start.mjs"]
