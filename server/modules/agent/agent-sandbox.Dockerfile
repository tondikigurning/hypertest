FROM node:22-bookworm

ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
WORKDIR /workspace

RUN corepack enable && corepack prepare pnpm@11.1.3 --activate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY e2e/package.json e2e/package.json
COPY packages/internal/icons/package.json packages/internal/icons/package.json
COPY packages/internal/test-utils/package.json packages/internal/test-utils/package.json
COPY packages/tailwind-config/package.json packages/tailwind-config/package.json
RUN pnpm install --frozen-lockfile
RUN pnpm --filter e2e exec playwright install --with-deps chromium
COPY . /workspace
COPY server/modules/agent/agent-sandbox-runner.mjs /agent-sandbox-runner.mjs
COPY server/modules/agent/draft-run.mjs /agent-draft-run.mjs
