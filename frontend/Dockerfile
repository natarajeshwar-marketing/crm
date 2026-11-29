# Build stage
FROM node:22-alpine AS builder

WORKDIR /app

# Accept build arguments for Vite (Coolify passes env variables as build-args)
ARG VITE_API_URL=/api
ENV VITE_API_URL=$VITE_API_URL

# Copy package files
COPY package.json package-lock.json ./

# Install all dependencies including Linux optional native binaries
RUN npm install

# Copy source files
COPY . .

# Build Vite application for production
RUN npm run build

# Production stage - High-performance lightweight Nginx
FROM nginx:alpine

# Copy custom Nginx configuration for React SPA routing
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copy build artifacts from builder stage
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
