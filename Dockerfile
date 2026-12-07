# Build do Angular (SSR) com as URLs da Azure (configuração "azure" do angular.json).
# A imagem final só roda o server.mjs na porta 4000.
FROM node:24-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npx ng build --configuration production,azure

FROM node:24-alpine
WORKDIR /app
COPY --from=build /app/dist/frontend ./dist/frontend
ENV PORT=4000
USER node
EXPOSE 4000
CMD ["node", "dist/frontend/server/server.mjs"]
