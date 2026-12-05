FROM node:22-alpine

LABEL org.opencontainers.image.title="Shangtu Studio"
LABEL org.opencontainers.image.description="Doubao prompt optimizer + Flux Art e-commerce image studio"
LABEL org.opencontainers.image.licenses="MIT"

WORKDIR /app

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8787

COPY --chown=node:node package.json server.mjs openapi.yaml README.md README.en.md LICENSE ./
COPY --chown=node:node src ./src
COPY --chown=node:node data ./data
COPY --chown=node:node public ./public
COPY --chown=node:node docs ./docs

USER node

EXPOSE 8787

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8787) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server.mjs"]
