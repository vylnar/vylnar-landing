FROM node:26.12.1-alpine AS build
WORKDIR /app
RUN npm install --global --no-fund --no-audit pnpm@12.15.0
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY src ./src
COPY public ./public
COPY astro.config.mjs tsconfig.json ./
ARG PUBLIC_EARLY_ACCESS_URL=/v1/early-access
RUN pnpm run build && test -f build/site/docs/index.html

FROM nginx:1.30-alpine
COPY docker/static/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/build/site /usr/share/nginx/html
EXPOSE 80
