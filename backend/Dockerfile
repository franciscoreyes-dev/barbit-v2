FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY tsconfig.json ./
COPY scripts ./scripts
COPY src ./src
RUN npm run build && npm prune --omit=dev

FROM node:22-bookworm-slim
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
ENV NODE_ENV=production HOST=0.0.0.0
USER node
CMD ["sh","-ec","export JWT_SECRET=$(node -p 'require(\"crypto\").randomBytes(48).toString(\"hex\")'); node dist/db/migrate.js; exec node dist/index.js"]
