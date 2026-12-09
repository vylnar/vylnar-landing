# syntax=docker/dockerfile:1
# Dedicated image for the Vylnar Aurora landing (Astro). Build context is this directory
# (landings/vylnar/), not the repository root. Nothing here is shared with the other landings.
#
#   docker build -t vylnar-landing .
#   docker run --rm --read-only --tmpfs /tmp --cap-drop ALL -p 127.0.0.1:8080:8080 vylnar-landing
#
# Stage 1 builds build/site with the Node and pnpm versions from mise.toml and is discarded.
# Stage 2 serves the static files with unprivileged nginx (uid 101) on port 8080.
# Base images are pinned by exact tag and digest; Renovate bumps both.

FROM node:26.12.1-alpine@sha256:40cd011b55415bc894e45b02fdd5a5dfde056921b7d23a64c74f80497af48797 AS build
WORKDIR /app
ARG PNPM_VERSION=12.15.0
RUN npm install --global --no-fund --no-audit pnpm@$PNPM_VERSION
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY src ./src
COPY public ./public
COPY astro.config.mjs tsconfig.json ./
# Signup endpoint baked into the page (relative by default). Never a secret.
ARG PUBLIC_EARLY_ACCESS_URL=/v1/early-access
RUN pnpm run build && test -f build/site/index.html && test -f build/site/docs/index.html

FROM nginxinc/nginx-unprivileged:1.30.6-alpine@sha256:f5116ed4606f3eb015dd4a8e28cb9b351476dc0ad4bc6e9f93b19cec130cdf03
LABEL org.opencontainers.image.title="vylnar-landing" \
      org.opencontainers.image.description="Vylnar Aurora landing (vylnar.app), static Astro site served by nginx" \
      org.opencontainers.image.source="https://github.com/pyrlyn/landings"
COPY --chown=root:root docker/static/default.conf /etc/nginx/conf.d/default.conf
COPY --chown=root:root docker/static/security-headers.conf /etc/nginx/security-headers.conf
COPY --chown=root:root --from=build /app/build/site /usr/share/nginx/html
USER 101
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
