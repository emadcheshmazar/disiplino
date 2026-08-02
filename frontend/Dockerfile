FROM node:22-alpine AS dependencies

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM dependencies AS builder

WORKDIR /app
ARG NEXT_PUBLIC_API_BASE_URL=http://localhost:8000/api/v1
ENV NEXT_PUBLIC_API_BASE_URL=$NEXT_PUBLIC_API_BASE_URL
COPY . .
RUN npm run build

FROM nginx:1.27-alpine AS runner

COPY --chown=nginx:nginx nginx.conf /etc/nginx/conf.d/default.conf
COPY --chown=nginx:nginx --from=builder /app/out /usr/share/nginx/html
COPY --chown=nginx:nginx landing /usr/share/nginx/landing
COPY --chown=nginx:nginx public/icon-192.png /usr/share/nginx/landing/brand-icon-192.png

USER nginx

EXPOSE 3000

CMD ["nginx", "-g", "daemon off;"]
