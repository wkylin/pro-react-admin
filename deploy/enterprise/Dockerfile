FROM node:22.22.2-bookworm-slim

WORKDIR /workspace
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY api/package.json ./api/package.json
COPY apps/admin-api/package.json ./apps/admin-api/package.json
COPY server/package.json ./server/package.json
COPY packages/wui-react/package.json ./packages/wui-react/package.json
RUN corepack enable && corepack pnpm@11.29.1 install --filter @pro-react-admin/admin-api... --prod --frozen-lockfile --ignore-scripts

COPY apps/admin-api ./apps/admin-api
COPY server ./server
COPY packages/auth/src/accessDecision.ts ./packages/auth/src/accessDecision.ts
COPY packages/auth/dist/accessDecision.js ./packages/auth/dist/accessDecision.js
COPY config/route-policy.json ./config/route-policy.json
RUN mkdir -p /data && chown -R node:node /workspace /data

ENV NODE_ENV=production \
    ENTERPRISE_ENABLED=true \
    ENTERPRISE_DB_PATH=/data/enterprise.sqlite \
    TRACKING_STORE=memory \
    TRACKING_API_PORT=5200

USER node
EXPOSE 5200
CMD ["node", "apps/admin-api/src/bootstrap/self-hosted.cjs"]
