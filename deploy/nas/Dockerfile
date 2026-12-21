FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:stable-alpine
RUN apk add --no-cache python3 poppler-utils
COPY deploy/nas/riepiloghi.py /opt/riepiloghi.py
COPY deploy/nas/riepiloghi.sh /docker-entrypoint.d/45-riepiloghi.sh
RUN chmod 755 /docker-entrypoint.d/45-riepiloghi.sh
# I processi di nginx leggono la Biblioteca come root: la cartella condivisa di
# UGOS (permessi ACL) all'utente «nginx» del container rispondeva 403. Da
# quando l'app scrive sul NAS (spostare, rinominare, aggiungere) il montaggio e'
# in scrittura, e i file nuovi nascono leggibili e scrivibili da tutti.
RUN sed -i 's/^user .*;/user root;/' /etc/nginx/nginx.conf && grep -q '^user root;' /etc/nginx/nginx.conf
COPY deploy/nas/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
# l'immagine e' una sola per tutti: Supabase lo dice il .env del NAS all'avvio
COPY deploy/nas/config.sh /docker-entrypoint.d/40-config.sh
COPY deploy/nas/umask.envsh /docker-entrypoint.d/05-umask.envsh
RUN chmod 755 /docker-entrypoint.d/40-config.sh /docker-entrypoint.d/05-umask.envsh
