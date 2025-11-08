#!/bin/bash

echo "Setting up Python dependencies for Faiss embeddings..."

# Check if Python 3 is available
if ! command -v python3 &> /dev/null; then
    echo "Error: Python 3 is not installed. Please install Python 3 first."
    exit 1
fi

# Check if pip is available
if ! command -v pip3 &> /dev/null; then
    echo "Error: pip3 is not installed. Please install pip3 first."
    exit 1
fi

# Install Python dependencies
echo "Installing Python dependencies..."
pip3 install -r faiss_data/requirements.txt

if [ $? -eq 0 ]; then
    echo "Python dependencies installed successfully!"
else
    echo "Failed to install Python dependencies. Please check the error messages above."
    exit 1
fi

echo ""
echo "Setup completed! You can now create Faiss embeddings from the admin panel."
echo "Note: Make sure you have enough RAM for your dataset size."