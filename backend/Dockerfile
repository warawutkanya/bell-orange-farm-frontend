FROM node:22-alpine

ENV NODE_ENV=production
WORKDIR /app
COPY backend/package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --chown=node:node backend/src ./src
COPY backend/sql ./sql
COPY src/context/orangeFarmDefaults.js /src/context/orangeFarmDefaults.js
USER node
EXPOSE 3000
CMD ["node", "src/server.js"]
