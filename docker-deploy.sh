#!/bin/bash

# Docker deployment script for Cost Estimation System

set -e

echo "🐳 Starting Docker deployment..."

# Check if Docker is installed
if ! command -v docker &> /dev/null; then
    echo "❌ Docker is not installed. Please install Docker first."
    exit 1
fi

# Check if Docker Compose is installed
if ! command -v docker-compose &> /dev/null && ! docker compose version &> /dev/null; then
    echo "❌ Docker Compose is not installed. Please install Docker Compose first."
    exit 1
fi

# Create necessary directories
echo "📁 Creating directories..."
mkdir -p data logs

# Set permissions
echo "🔐 Setting permissions..."
chmod 755 data logs

# Build and run with Docker Compose
echo "🏗️  Building and starting containers..."
if command -v docker-compose &> /dev/null; then
    docker-compose down
    docker-compose build --no-cache
    docker-compose up -d
else
    docker compose down
    docker compose build --no-cache
    docker compose up -d
fi

# Wait for container to start
echo "⏳ Waiting for application to start..."
sleep 10

# Check if container is running
if command -v docker-compose &> /dev/null; then
    STATUS=$(docker-compose ps -q costestimation | xargs docker inspect --format='{{.State.Status}}' 2>/dev/null || echo "not_found")
else
    STATUS=$(docker compose ps -q costestimation | xargs docker inspect --format='{{.State.Status}}' 2>/dev/null || echo "not_found")
fi

if [ "$STATUS" = "running" ]; then
    echo "✅ Application is running successfully!"
    echo "🌐 Application URL: http://localhost:8888"
    echo "📊 Health check: http://localhost:8888/health"
    echo ""
    echo "📋 Useful commands:"
    echo "  View logs: docker-compose logs -f costestimation"
    echo "  Stop app: docker-compose down"
    echo "  Restart app: docker-compose restart"
    echo "  View status: docker-compose ps"
else
    echo "❌ Failed to start application. Checking logs..."
    if command -v docker-compose &> /dev/null; then
        docker-compose logs costestimation
    else
        docker compose logs costestimation
    fi
    exit 1
fi

echo "🎉 Deployment completed!"