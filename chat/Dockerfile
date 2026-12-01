# syntax=docker/dockerfile:1
FROM node:22-alpine
WORKDIR /app/auth
COPY --from=solid_auth package*.json ./
RUN npm ci --omit=dev
COPY --from=solid_auth auth.mjs preflight.mjs ./
WORKDIR /app/chat
COPY package*.json ./
RUN npm ci --omit=dev
COPY *.mjs ./
RUN mkdir -p /app/map /var/lib/urban-map-chat && chmod 555 /app/map \
    && chown node:node /var/lib/urban-map-chat && chmod 700 /var/lib/urban-map-chat
USER node
EXPOSE 5182
CMD ["node","server.mjs"]
