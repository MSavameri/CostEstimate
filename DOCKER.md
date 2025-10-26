# Docker Deployment Guide

This document explains how to deploy the Cost Estimation System using Docker.

## 🐳 Quick Start

### Option 1: Using Deployment Script (Recommended)

```bash
# Clone the repository
git clone https://gitea.datall.ir/Software/CostEstimate.git
cd CostEstimate

# Run the deployment script
./docker-deploy.sh
```

### Option 2: Manual Docker Commands

```bash
# Clone the repository
git clone https://gitea.datall.ir/Software/CostEstimate.git
cd CostEstimate

# Create necessary directories
mkdir -p data logs

# Build and run with Docker Compose
docker-compose up --build -d
```

## 🏗️ Architecture

### Multi-Stage Build Process

1. **Frontend Stage**: Builds React application using Node.js
2. **Backend Stage**: Compiles Go application
3. **Final Stage**: Combines both into minimal Alpine Linux image

### Container Structure

```
/app/
├── costestimate      # Go binary
├── static/           # React build files
├── data/            # Database files (mounted volume)
└── logs/            # Application logs (mounted volume)
```

## ⚙️ Configuration

### Environment Variables

| Variable | Default | Description |
|----------|----------|-------------|
| `TZ` | `Asia/Tehran` | Timezone for the application |
| `JWT_SECRET` | `your-secret-key-change-in-production` | JWT signing secret |
| `PORT` | `8888` | Application port |

### Ports

- **8888**: Application HTTP port

### Volumes

- **./data**: Persistent database storage
- **./logs**: Application logs

## 🔧 Development with Docker

### Build Only

```bash
# Build the Docker image
docker build -t costestimation .

# Run container
docker run -d \
  --name costestimation-dev \
  -p 8888:8888 \
  -v $(pwd)/data:/app/data \
  -e TZ=Asia/Tehran \
  costestimation
```

### Development with Hot Reload

For development with hot reload, use the traditional method:

```bash
# Backend
go run main.go database.go models.go auth.go parts.go estimation.go routes.go exchange_rates.go admin.go

# Frontend (in another terminal)
cd frontend
npm run dev
```

## 📊 Monitoring

### Health Check

```bash
curl http://localhost:8888/health
```

Expected response:
```json
{"status":"ok"}
```

### Logs

```bash
# View all logs
docker-compose logs -f costestimation

# View last 100 lines
docker-compose logs --tail=100 costestimation
```

### Container Status

```bash
docker-compose ps
```

## 🔒 Production Considerations

### Security

1. **Change JWT Secret**: Always use a strong, random JWT secret
2. **Non-root User**: Container runs as non-root user (appuser:1001)
3. **Minimal Image**: Based on Alpine Linux for reduced attack surface

### Performance

1. **Database Volume**: Use persistent volume for database
2. **Resource Limits**: Consider adding resource limits in docker-compose.yml
3. **Reverse Proxy**: Use Nginx or similar for production

### Example Production docker-compose.yml:

```yaml
version: '3.8'

services:
  costestimation:
    build: .
    container_name: costestimation-prod
    ports:
      - "8888:8888"
    volumes:
      - ./data:/app/data
      - ./logs:/app/logs
    environment:
      - TZ=Asia/Tehran
      - JWT_SECRET=${JWT_SECRET}
      - PORT=8888
    restart: unless-stopped
    deploy:
      resources:
        limits:
          cpus: '1.0'
          memory: 512M
        reservations:
          cpus: '0.5'
          memory: 256M
```

## 🛠️ Troubleshooting

### Common Issues

1. **Port Already in Use**
   ```bash
   # Check what's using port 8888
   lsof -i :8888
   # Or use different port
   docker-compose up -d --scale costestimation=1 -p 8889:8888
   ```

2. **Permission Issues**
   ```bash
   # Fix directory permissions
   sudo chown -R $USER:$USER data logs
   chmod 755 data logs
   ```

3. **Database Issues**
   ```bash
   # Check database file
   ls -la data/
   # Reset database (backup first!)
   rm data/purchase_data.db
   docker-compose restart costestimation
   ```

### Health Check Fails

```bash
# Check container status
docker-compose ps

# Inspect container
docker-compose exec costestimation wget --no-verbose --tries=1 --spider http://localhost:8888/health

# Restart if needed
docker-compose restart costestimation
```

## 🔄 Updates

### Updating the Application

```bash
# Pull latest changes
git pull origin main

# Rebuild and restart
docker-compose down
docker-compose build --no-cache
docker-compose up -d
```

### Backup Before Updates

```bash
# Backup database
cp data/purchase_data.db data/purchase_data.db.backup.$(date +%Y%m%d_%H%M%S)

# Backup current image
docker save costestimation > costestimation-backup.tar
```

## 📝 Logs and Debugging

### Application Logs

```bash
# Real-time logs
docker-compose logs -f costestimation

# Specific time range
docker-compose logs --since="2023-01-01T00:00:00" --until="2023-01-02T00:00:00" costestimation
```

### Container Inspection

```bash
# Container details
docker-compose exec costestimation env
docker-compose exec costestimation ls -la /app
docker-compose exec costestimation ps aux
```

## 🚀 Deployment Automation

### CI/CD Integration

```yaml
# Example GitHub Actions workflow
name: Deploy Docker
on:
  push:
    branches: [main]
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
    - uses: actions/checkout@v2
    - name: Deploy to production
      run: |
        docker-compose down
        docker-compose build --no-cache
        docker-compose up -d
```

## 📞 Support

For issues with Docker deployment:

1. Check container logs: `docker-compose logs costestimation`
2. Verify port accessibility: `curl http://localhost:8888/health`
3. Check resource usage: `docker stats costestimation`
4. Review this documentation for common solutions

---

**Note**: This Docker setup is optimized for production use with security best practices and resource efficiency.