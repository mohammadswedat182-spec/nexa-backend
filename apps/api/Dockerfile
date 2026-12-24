FROM node:22-alpine AS build
WORKDIR /workspace
RUN apk add --no-cache openssl
COPY package.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/dashboard/package.json apps/dashboard/package.json
COPY packages/sdk/package.json packages/sdk/package.json
COPY packages/android-app packages/android-app
COPY packages/android-sdk packages/android-sdk
COPY apps/api apps/api
COPY apps/dashboard apps/dashboard
COPY packages/sdk packages/sdk
COPY tsconfig.base.json ./
RUN npm install
RUN npm run build:api

FROM node:22-alpine AS runtime
WORKDIR /workspace
ENV NODE_ENV=production
RUN apk add --no-cache openssl
COPY --from=build /workspace/node_modules ./node_modules
COPY --from=build /workspace/apps/api ./apps/api
COPY --from=build /workspace/package.json ./package.json
EXPOSE 3001
CMD ["sh", "-c", "./node_modules/.bin/prisma migrate deploy --schema apps/api/prisma/schema.prisma && node apps/api/dist/main.js"]
