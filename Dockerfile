# Bygger sidan och lägger den i en liten bild med bara Node, servern och de färdiga filerna. Hur den används står i docs/DRIFT.md.
FROM node:24-alpine AS bygg
WORKDIR /bygg
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY index.html vite.config.ts tsconfig.json ./
COPY public ./public
COPY data ./data
COPY src ./src
# Adresserna till topplistan och statistiken byggs in i sidan. Utan den första sparas tiderna bara i var och ens webbläsare, utan den andra räknas inga besök
RUN VITE_TOPPLISTA=/api/topplista VITE_STATISTIK=/api/besok npx vite build
COPY server/komprimera.mjs ./
RUN node komprimera.mjs dist

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8080 HALSOPORT=8081 DATA=/data
COPY server ./server
COPY --from=bygg /bygg/dist ./dist
USER 99:100
EXPOSE 8080
CMD ["node", "server/server.mjs"]
