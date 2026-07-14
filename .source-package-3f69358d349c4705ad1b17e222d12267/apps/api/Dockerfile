FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN npm install
COPY apps/api apps/api
RUN npm run db:generate -w @routeflow/api && npm run build -w @routeflow/api

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
COPY apps/api/package.json apps/api/package.json
RUN npm install --omit=dev -w @routeflow/api
COPY --from=build /app/apps/api/dist apps/api/dist
COPY --from=build /app/apps/api/node_modules/.prisma apps/api/node_modules/.prisma
COPY apps/api/prisma apps/api/prisma
CMD ["sh", "-c", "npx prisma db push && node apps/api/dist/server.js"]
