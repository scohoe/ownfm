# syntax=docker/dockerfile:1
FROM node:22-alpine AS webbuild
WORKDIR /web
COPY web/package.json web/package-lock.json* ./
RUN npm install
COPY web/ ./
RUN npm run build

FROM node:22-alpine AS build
WORKDIR /app
COPY server/package.json server/package-lock.json* ./
RUN npm install
COPY server/tsconfig.json ./
COPY server/src ./src
RUN npm run build

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV WEB_DIST_DIR=/app/web/dist
COPY server/package.json ./
RUN npm install --omit=dev
COPY --from=build /app/dist ./dist
COPY --from=webbuild /web/dist ./web/dist
EXPOSE 4550
CMD ["node", "dist/index.js"]
