# Static image for the Vylnar landing: packs an already built build/site into the same unprivileged
# nginx base as ../../Dockerfile (uid 101, port 8080, /healthz). From the repository root after `mise run build`:
#   docker build -f docker/static/Dockerfile --build-context conf=docker/static -t vylnar-static build/site
FROM nginxinc/nginx-unprivileged:1.30.6-alpine@sha256:f5116ed4606f3eb015dd4a8e28cb9b351476dc0ad4bc6e9f93b19cec130cdf03
LABEL org.opencontainers.image.title="vylnar-landing" \
      org.opencontainers.image.description="Vylnar Aurora landing (vylnar.app), static Astro site served by nginx" \
      org.opencontainers.image.source="https://github.com/vylnar/vylnar-landing"
COPY --chown=root:root --from=conf default.conf /etc/nginx/conf.d/default.conf
COPY --chown=root:root --from=conf security-headers.conf /etc/nginx/security-headers.conf
# Remove the base image's sample pages so the tested manifest describes every served byte.
USER root
RUN rm -rf /usr/share/nginx/html && mkdir -p /usr/share/nginx/html
COPY --chown=root:root . /usr/share/nginx/html
USER 101
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
