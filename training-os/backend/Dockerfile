# Backend Dockerfile
# Build context is the /backend directory (set via Railway's Root Directory).
# Fully self-contained — no files from outside /backend are needed.

FROM node:20-alpine

WORKDIR /app

# Install deps first for layer caching
COPY package.json ./
RUN npm install --omit=dev

# Copy source and prompt
COPY src     ./src
COPY prompts ./prompts

ENV NODE_ENV=production
EXPOSE 3001

CMD ["node", "src/index.js"]
