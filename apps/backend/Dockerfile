# Build from the root of the repository:
#   docker build -f apps/backend/Dockerfile -t mschools-backend .
FROM node:24-slim AS build
WORKDIR /repo
RUN npm install --global pnpm@9.15.0
COPY . .
RUN pnpm install --frozen-lockfile --filter "@mschools/backend..."
RUN pnpm --filter "@mschools/backend..." run build
RUN pnpm --filter @mschools/backend deploy --prod /app

FROM node:24-slim
ENV NODE_ENV=production API_HOST=0.0.0.0
WORKDIR /app
COPY --from=build /app .
USER node
CMD ["node", "dist/server.js"]
