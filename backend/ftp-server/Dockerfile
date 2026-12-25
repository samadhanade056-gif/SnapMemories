FROM node:22-alpine

WORKDIR /app

# Install backend dependencies (shared models & ingestPhoto service)
COPY package*.json ./
RUN npm ci --omit=dev

# Install standalone ftp-server dependencies
COPY ftp-server/package*.json ./ftp-server/
RUN cd ftp-server && npm install --omit=dev

# Copy shared backend source + ftp-server
COPY src ./src
COPY jobs ./jobs
COPY ftp-server ./ftp-server

EXPOSE 2121
EXPOSE 30000-30100

CMD ["node", "ftp-server/index.js"]
