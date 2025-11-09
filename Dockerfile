FROM alpine:latest

# Install runtime dependencies
RUN apk add --no-cache ca-certificates

# Create app user
RUN adduser -D -s /bin/sh appuser

WORKDIR /app

# Copy the binary and database
COPY costestimate .
COPY purchase_data.db .

# Copy static files (built locally)
COPY static ./static/

# Set ownership
RUN chown -R appuser:appuser /app

USER appuser

# Expose port
EXPOSE 8888

# Run the application
CMD ["./costestimate"]