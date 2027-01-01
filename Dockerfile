FROM node:22-bookworm-slim AS frontend-build

WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM node:22-bookworm-slim

ENV NODE_ENV=production
ENV PORT=7860
ENV DATA_DIR=/data

WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev
COPY backend/src ./src

WORKDIR /app
COPY sql ./sql
COPY --from=frontend-build /app/frontend/dist ./frontend/dist

EXPOSE 7860

WORKDIR /app/backend
CMD ["npm", "start"]
