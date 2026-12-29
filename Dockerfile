FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY index.js gladys-assistant-integration.json ./
COPY src ./src
COPY fonts ./fonts
ENV NODE_ENV=production
VOLUME ["/data"]
USER node
# Gladys gives 256 MB: src/render.js collects its pixel buffers itself.
ENV MALLOC_ARENA_MAX=2
CMD ["node", "--expose-gc", "index.js"]
