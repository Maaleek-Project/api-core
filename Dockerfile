# ============================================================
# Étape 1 : toutes les dépendances (y compris dev)
# ============================================================
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# ============================================================
# Étape 2 : génération Prisma + compilation
# ============================================================
FROM node:22-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx prisma generate
RUN npm run build

# ============================================================
# Étape 3 : dépendances de production uniquement
# ============================================================
FROM node:22-alpine AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
# Client Prisma généré à l'étape 2
COPY --from=build /app/node_modules/.prisma ./node_modules/.prisma

# ============================================================
# Étape 4 : image finale
# ============================================================
FROM node:22-alpine AS production
RUN apk add --no-cache dumb-init
ENV NODE_ENV=production
WORKDIR /home/node/app

COPY --chown=node:node package.json ./
COPY --chown=node:node --from=prod-deps /app/node_modules ./node_modules
COPY --chown=node:node --from=build /app/dist ./dist
COPY --chown=node:node --from=build /app/prisma ./prisma

RUN mkdir -p /home/node/app/upload && chown -R node:node /home/node/app
USER node
EXPOSE 8080

CMD ["dumb-init", "sh", "-c", "npx prisma migrate deploy && node dist/src/main.js"]