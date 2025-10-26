#!/bin/bash

echo "Starting Cost Estimation System..."

# Build if not already built
if [ ! -f "costestimate" ] || [ ! -d "static" ]; then
    echo "Building application..."
    ./build.sh
fi

# Start the application
echo "Starting application..."
./costestimate