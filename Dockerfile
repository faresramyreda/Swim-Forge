FROM node:22-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
ENV NODE_ENV=production PORT=3000
EXPOSE 3000
CMD ["sh", "-c", "node --import tsx scripts/migrate.ts && node node_modules/next/dist/bin/next start -p ${PORT}"]
