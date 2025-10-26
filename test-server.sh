#!/bin/bash

echo "Testing Cost Estimation Server..."

# Start the server in background
./costestimate &
SERVER_PID=$!

echo "Server started with PID: $SERVER_PID"
echo "Waiting for server to start..."
sleep 2

echo ""
echo "Testing endpoints:"
echo "1. Root route (should serve index.html)"
echo "2. Assets (should serve JS/CSS files)"
echo "3. API health check"
echo ""

# Give some time for manual testing
echo "Server is running on http://localhost:8888"
echo "Press Ctrl+C to stop the server"

# Wait for user interrupt
trap "kill $SERVER_PID; echo 'Server stopped.'; exit 0" INT
wait