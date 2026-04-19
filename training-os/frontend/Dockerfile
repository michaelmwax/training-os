# Frontend Dockerfile
# Build context is the /frontend directory (set via Railway's Root Directory).
# Self-contained — no files from outside /frontend needed.

# ---- Build stage ----
FROM node:20-alpine AS build

WORKDIR /app

COPY package.json ./
RUN npm install

COPY . ./

# Vite inlines VITE_API_URL at build time (baked into the bundle)
ARG VITE_API_URL
ENV VITE_API_URL=$VITE_API_URL
RUN npm run build

# ---- Serve stage ----
FROM node:20-alpine
WORKDIR /app

RUN npm install -g serve@14

COPY --from=build /app/dist ./dist

# Railway sets $PORT; default to 4173 locally
ENV PORT=4173
EXPOSE 4173

CMD sh -c "serve -s dist -l ${PORT}"
