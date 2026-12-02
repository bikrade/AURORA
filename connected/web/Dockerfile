FROM node:24-alpine AS build
WORKDIR /app
COPY connected/web/package.json connected/web/package-lock.json ./
RUN npm ci --no-fund --no-audit
COPY connected/web/ ./
RUN test -f .build-input.json || (echo "Run npm run metadata in the verified checkout before building the root-context image." >&2; exit 1)
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.28-alpine
USER 0
RUN mkdir -p /etc/nginx/connected /usr/share/nginx/html && chown -R 101:101 /etc/nginx/connected /usr/share/nginx/html
COPY --from=build --chown=101:101 /app/dist/ /usr/share/nginx/html/
COPY connected/web/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --chown=101:101 --chmod=755 connected/web/nginx/40-connected-runtime.sh /docker-entrypoint.d/40-connected-runtime.sh
USER 101:101
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
