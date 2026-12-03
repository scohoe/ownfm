# syntax=docker/dockerfile:1

FROM node:22-alpine@sha256:1314fb30ec37592d5845e5a160d522c0e680972aa534549940b8d73bde88481a AS webbuild
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

FROM node:22-alpine@sha256:1314fb30ec37592d5845e5a160d522c0e680972aa534549940b8d73bde88481a AS build
WORKDIR /app
COPY server/package.json server/package-lock.json ./
RUN npm ci
COPY server/tsconfig.json ./
COPY server/src ./src
RUN npm run build

FROM node:22-alpine@sha256:1314fb30ec37592d5845e5a160d522c0e680972aa534549940b8d73bde88481a AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    WEB_DIST_DIR=/app/web/dist \
    DATA_DIR=/data \
    DATABASE_PATH=/data/ownfm.sqlite \
    PLAYLIST_DIR=/playlists
LABEL org.opencontainers.image.title="OwnFM" \
      org.opencontainers.image.description="24/7 personal radio stations built from your own media server" \
      org.opencontainers.image.source="https://github.com/scohoe/ownfm" \
      org.opencontainers.image.licenses="GPL-3.0-only"

COPY server/package.json server/package-lock.json ./
COPY LICENSE ./LICENSE
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY --from=webbuild /web/dist ./web/dist

# Docker copies this ownership into new named volumes. Existing volumes created
# by older root-run images may need their ownership migrated once; see docs.
RUN apk add --no-cache su-exec \
    && mkdir -p /data /playlists && chown node:node /data /playlists
COPY server/docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh
ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
EXPOSE 4550

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.SERVER_PORT || 4550) + '/healthz').then(r => { if (!r.ok) process.exit(1); }).catch(() => process.exit(1));"

CMD ["node", "dist/index.js"]
