FROM node:22-slim

WORKDIR /app

# Install server deps
COPY server/package*.json ./server/
RUN cd server && npm install

# Install and build client
COPY client/package*.json ./client/
RUN cd client && npm install
COPY client/ ./client/
RUN cd client && npm run build

# Copy remaining server source
COPY server/ ./server/
COPY .env.example ./

ENV NODE_ENV=production
EXPOSE 3001

CMD ["node", "--experimental-sqlite", "server/index.js"]
