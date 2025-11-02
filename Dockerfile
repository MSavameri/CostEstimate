# Multi-stage build for Go backend and React frontend

# Stage 1: Build React frontend
FROM node:18-alpine AS frontend-builder

WORKDIR /app/frontend

# Copy frontend package files
COPY frontend/package*.json ./

# Install dependencies (including dev dependencies for build)
RUN npm ci

# Copy frontend source code
COPY frontend/ ./

# Build frontend
RUN npm run build

# Stage 2: Build Go backend
FROM golang:1.21-alpine AS backend-builder

WORKDIR /app

# Install git and build tools (needed for CGO and go modules)
RUN apk add --no-cache git gcc musl-dev

# Copy go mod files
COPY go.mod go.sum ./

# Download dependencies
RUN go mod download

# Copy source code
COPY *.go ./

# Build the application with CGO enabled for sqlite3
RUN CGO_ENABLED=1 GOOS=linux go build -o costestimate .

# Stage 3: Final runtime image
FROM alpine:latest

# Install sqlite and ca-certificates
RUN apk --no-cache add sqlite ca-certificates tzdata

# Set timezone (optional, adjust as needed)
ENV TZ=Asia/Tehran

WORKDIR /app

# Copy the binary from backend-builder
COPY --from=backend-builder /app/costestimate .

# Create static directory and copy frontend files
RUN mkdir -p static
COPY --from=frontend-builder /app/frontend/dist ./static

# Create data directory for database
RUN mkdir -p data

# Copy database file (optional - can be mounted via volume)
COPY purchase_data.db ./data/

# Create non-root user for security
RUN addgroup -g 1001 -S appgroup && \
    adduser -u 1001 -S appuser -G appgroup

# Change ownership of app directory
RUN chown -R appuser:appgroup /app

# Switch to non-root user
USER appuser

# Expose port
EXPOSE 8888

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider http://localhost:8888/health || exit 1

# Run the application
CMD ["./costestimate"]