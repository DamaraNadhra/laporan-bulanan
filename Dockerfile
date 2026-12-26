FROM node:22-alpine AS base
RUN corepack enable
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm build && pnpm build:tools

# The models that check photos, about 200 MB. A layer of their own, so a new version of the app does not fetch them again.
FROM base AS models
COPY scripts/photo-model.mjs ./
RUN PHOTO_MODELS=/models node photo-model.mjs

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0 MIGRATE_ON_START=true STORAGE_DIR=/data/files
# Chromium prints the PDFs. The fonts are for what our own font lacks: Arabic and emoji.
RUN apk add --no-cache chromium font-noto font-noto-arabic font-noto-emoji
ENV CHROMIUM_PATH=/usr/bin/chromium-browser
RUN addgroup -S app && adduser -S app -G app && mkdir -p /data/files && chown -R app:app /data
COPY --from=models /models ./models
COPY --from=build --chown=app:app /app/.next/standalone ./
COPY --from=build --chown=app:app /app/.next/static ./.next/static
COPY --from=build /app/public ./public
COPY --from=build /app/drizzle ./drizzle
# What deploy/laporan runs on a server: migrating before the switch, and the first admin.
COPY --from=build /app/tools ./tools
USER app
EXPOSE 3000
CMD ["node", "server.js"]
