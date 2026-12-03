# One image for Fly.io: builds the app, then runs `next start` with nightly database backups beside it.
# better-sqlite3 ships ready-made binaries for linux-x64/arm64 and loads them from prebuilds/, so installs run
# with --ignore-scripts: no compiler, and no package gets to run an install script during the build.

FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .
# The build opens (and creates) a throwaway database under /app/data; it is not copied into the final image.
RUN npm run build && npm prune --omit=dev

FROM node:24-bookworm-slim
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
COPY --from=build /app/package.json /app/package-lock.json /app/tsconfig.json /app/next.config.ts ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY --from=build /app/public ./public
COPY --from=build /app/drizzle ./drizzle
# The source stays so `npm run invite`, `account:reset` and `backup` work from `fly ssh console`.
COPY --from=build /app/src ./src
COPY deploy/docker-entrypoint.sh deploy/restore-pending.sh /usr/local/bin/
# A Windows checkout can leave CRLF line endings, which break a script's first line; strip them.
RUN sed -i 's/\r$//' /usr/local/bin/docker-entrypoint.sh /usr/local/bin/restore-pending.sh \
 && chmod +x /usr/local/bin/docker-entrypoint.sh /usr/local/bin/restore-pending.sh

# /app/data is where the Fly volume is mounted: database, uploads and backups all live there.
EXPOSE 8080
ENTRYPOINT ["docker-entrypoint.sh"]
