#!/bin/bash

echo "Building Cost Estimation System..."

# Build frontend
echo "Building React frontend..."
cd /home/mola/go/CostEstimate/frontend
npm install
npm run build

# Check if build was successful
if [ $? -eq 0 ]; then
    echo "Frontend build successful!"
else
    echo "Frontend build failed!"
    exit 1
fi

# Build backend
echo "Building Go backend..."
cd /home/mola/go/CostEstimate
go build -o costestimate main.go database.go models.go auth.go parts.go estimation.go routes.go exchange_rates.go admin.go ml_predictor_go.go embeddings.go go_vectors.go

if [ $? -eq 0 ]; then
    echo "Backend build successful!"
    echo ""
    echo "To run the application:"
    echo "  ./costestimate"
    echo "  or"
    echo "  ./test-server.sh"
    echo ""
    echo "Application will be available at: http://localhost:8888"
else
    echo "Backend build failed!"
    exit 1
fi