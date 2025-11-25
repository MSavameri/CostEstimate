# Cost Estimation System - Project Information

## Project Structure
```
CostEstimate/
├── main.go                 # Main application entry point
├── database.go             # Database initialization and setup
├── models.go               # Data models and structures
├── auth.go                 # Authentication handlers and middleware
├── parts.go                # Parts management handlers
├── estimation.go           # Estimation list handlers
├── routes.go               # Route definitions
├── embeddings.go           # SQLite-based embedding functionality
├── go_vectors.go           # Pure Go vector embeddings functionality
├── analytics.go            # BI dashboard analytics handlers
├── go.mod                  # Go module dependencies
├── purchase_data.db        # SQLite database (updated schema)
├── CRUSH.md                # This file
├── README.md               # Project documentation
├── RAG_SETUP.md            # RAG search setup guide
├── start.sh                # Startup script
└── frontend/               # React frontend
    ├── package.json
    ├── vite.config.ts
    ├── tsconfig.json
    ├── tsconfig.node.json
    ├── tailwind.config.js
    ├── postcss.config.js
    ├── index.html
    └── src/
        ├── main.tsx
        ├── App.tsx
        ├── index.css
        ├── services/
        │   ├── api.ts
        │   └── auth.tsx
        ├── components/
            │   ├── auth/
            │   │   ├── Login.tsx
            │   │   └── Register.tsx
            │   └── common/
            │       ├── Layout.tsx
            │       └── Header.tsx
            └── pages/
                ├── Dashboard.tsx
                ├── Estimation.tsx
                ├── ExchangeRates.tsx
                ├── Parts.tsx
                ├── RAGSearch.tsx
                └── EmbeddingManagement.tsx
```

## Development Commands

### Production Build
```bash
# Build both frontend and backend
cd /home/mola/go/CostEstimate
./build.sh

# Run the application
./costestimate

# Verify build
./verify_build.sh
```

### Backend (Go)
```bash
# Build the application (includes all Go files including analytics)
cd /home/mola/go/CostEstimate
go build -o costestimate *.go

# Run the server (include all files for ML integration, RAG search, and BI analytics)
go run *.go
```

### RAG Search Setup
```bash
# Optimized Go vector embeddings (recommended)
curl -fsSL https://ollama.com/install.sh | sh
ollama pull deepseek-r1:latest
./costestimate

# Legacy SQLite embeddings (fallback)
./costestimate
```

### ML Integration Setup
```bash
# Pure Go ML implementation - no Python dependencies required
# Uses gonum.org/v1/gonum for statistical computing

# Test ML integration
go run main.go database.go models.go auth.go parts.go estimation.go routes.go exchange_rates.go admin.go ml_predictor_go.go
```

### Frontend (React)
```bash
# Install dependencies (first time)
cd /home/mola/go/CostEstimate/frontend
npm install

# Start development server
npm run dev

# Build for production (creates static files)
npm run build
```

## API Endpoints

### Authentication
- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - User login
- `GET /api/auth/me` - Get current user (protected)

### Parts Management
- `GET /api/parts/search?q=query` - Search parts
- `GET /api/parts/:product_code` - Get part details
- `GET /api/parts/:product_code/ml-prediction` - Get ML price prediction for individual part
- `GET /api/parts/hierarchy/:product_code` - Get part hierarchy

### BI Dashboard Analytics
- `GET /api/analytics/buy-price-by-year` - Get buy price per year grouped by currency type
- `GET /api/analytics/buy-by-month` - Get buy per month for current year
- `GET /api/analytics/top-requests` - Get top 10 request numbers by amount
- `GET /api/analytics/top-items` - Get top 10 items by total amount
- `GET /api/analytics/recent-items` - Get last 10 most recent items purchased

### RAG Search
- `POST /api/rag/search` - Search parts using semantic similarity (SQLite fallback)
- `POST /api/rag/search-go` - Search parts using optimized Go vectors (recommended)
- `GET /api/embeddings/stats` - Get SQLite embedding statistics
- `GET /api/go-vectors/stats` - Get Go vector statistics
- `POST /api/admin/go-vectors/create` - Create optimized Go vector embeddings (admin only)
- `DELETE /api/admin/go-vectors/delete` - Delete Go vector embeddings (admin only)
- `POST /api/admin/ollama/test` - Test Ollama connection (admin only)
- `GET /api/admin/ollama/models` - Get available Ollama models (admin only)
- `POST /api/admin/ollama/pull` - Pull Ollama model (admin only)

### Estimation Lists
- `GET /api/estimations` - Get user's lists (protected)
- `POST /api/estimations` - Create new list (protected)
- `GET /api/estimations/:id` - Get list with items (protected)
- `POST /api/estimations/:id/items` - Add item to list (protected)
- `POST /api/estimations/:id/calculate` - Calculate cost (protected)

## Database Schema

The application uses the updated database schema with the following main tables:
- `parts` - Product catalog with product_code, product_name, product_id
- `inventory_transactions` - Transaction history with new field names
- `users` - User accounts with authentication
- `estimation_lists` - User's saved estimation lists
- `estimation_items` - Items within estimation lists

### Key Schema Changes
- `mesc_code` → `product_code`
- `description` → `product_name`
- `level` → `product_id`
- `issue_date` → `request_date_gregorian`
- `issue_date_shamsi` → `request_date_shamsi`
- All inventory transaction fields updated to match new schema
- `embeddings` table added for RAG search functionality

## Key Features Implemented

1. **User Authentication** - JWT-based login/register system
2. **Parts Browsing** - Search and view parts with hierarchical relationships
3. **Estimation Lists** - Create and manage lists of parts for cost estimation
4. **Cost Calculation** - Automatic price lookup from historical transactions
5. **ML Price Prediction** - Machine learning predictions using 6 models and ensemble methods
6. **RAG Search** - AI-powered semantic search using optimized Go vectors
7. **BI Dashboard** - Business intelligence dashboard with charts and analytics
8. **Responsive UI** - Modern React frontend with Tailwind CSS

## BI Dashboard Features

### Analytics Overview
- **Summary Cards**: Display key metrics including total requests, items, monthly transactions, and recent purchases
- **Interactive Charts**: Visual representation of purchase data using Chart.js
- **Real-time Data**: Live analytics from inventory_transactions and parts tables

### Available Charts
- **Buy Price per Year**: Grouped by currency type with distinct colors (USD, EUR, IRR, GBP)
- **Buy per Month**: Monthly purchase trends for the current year
- **Top 10 Request Numbers**: Highest value requests by total amount
- **Top 10 Items**: Most valuable items by total purchase amount

### Data Tables
- **Recent Items Table**: Last 10 purchased items with detailed information
- **Product Details**: Product code, name, purchase date, unit price, quantity, and total amount

### Chart Features
- **Multi-currency Support**: Different colors for different currency types
- **Responsive Design**: Charts adapt to different screen sizes
- **Interactive Tooltips**: Hover over charts for detailed information
- **Color Coding**: Consistent color scheme across all chart types

## RAG Search Features

### Optimized Pure Go Vector System
- **Batch Processing**: Generates embeddings in configurable batches (default 50) for improved performance
- **In-Memory Vector Index**: Fast cosine similarity search using gonum library
- **Thread-Safe Operations**: Mutex-protected concurrent access to vector index
- **Persistent Storage**: Automatic saving/loading of vector index to/from binary file (similar to Faiss)
- **No External Dependencies**: Pure Go implementation using gonum for mathematical operations
- **Optimized Search**: Efficient similarity search with configurable top-K and threshold

### Vector Index Features
- **Binary Storage**: Custom binary format similar to Faiss (.bin files)
- **Dimensional Support**: Automatically detects and adapts to embedding dimensions
- **Memory Efficient**: Estimates and reports memory usage
- **Persistent Cache**: Saves vector index to `go_vector_index.bin` for fast startup
- **Fallback Support**: Graceful degradation to SQLite embeddings if needed
- **Performance Monitoring**: Built-in statistics and performance metrics

### Batch Processing Benefits
- **Improved Performance**: Processes embeddings in configurable batches (default 50 items)
- **Concurrent Generation**: Parallel embedding generation within batches
- **Rate Limiting**: Built-in delays to prevent overwhelming Ollama service
- **Error Resilience**: Continues processing even if individual embeddings fail
- **Memory Management**: Efficient memory usage for large datasets

## RAG Search Features

### Model Management
- **Database-driven model selection** - Model is read from database embeddings (read-only in UI)
- **No default models** - Must be selected from Admin Panel > Embedding Management
- **Automatic model usage** - RAG search automatically uses the model that was used to build embeddings
- **Model validation** - Searches are blocked until embeddings are created with a selected model

### User Interface
- **Model display (read-only)** - Shows the model stored in database from embedding creation
- **Admin Panel model selection** - "Select Model for Embeddings" combobox in Admin Panel
- **Validation feedback** - Clear error messages when embeddings don't exist

### Search Workflow
1. **Admin creates embeddings** with selected model via Admin Panel > Embedding Management
2. **Model stored in database** along with vector index
3. **RAG Search page shows model** as read-only field from database
4. **Searches automatically use** the stored model for consistent results

## ML Prediction Features

### Machine Learning Models (Pure Go Implementation)
- **Linear Regression** - Statistical linear model using gonum
- **Moving Average** - Simple moving average of recent prices
- **Exponential Smoothing** - Weighted moving average with decay
- **Median** - Robust median-based prediction
- **Weighted Average** - Weighted by recency
- **Trend** - Linear trend projection
- **Random Forest** - Simplified ensemble of decision trees
- **Gradient Boosting** - Sequential model improvement with weak learners
- **K-Neighbors** - Pattern-based prediction using similar historical patterns

### Ensemble Methods
- **Mean** - Average of all individual predictions
- **Median** - Median of all individual predictions
- **Weighted** - Weighted average favoring more stable models
- **Trimmed Mean** - Mean excluding outliers

### Integration Details
- ML predictions automatically generated for items with ≥3 historical transactions
- Individual ML buttons for each table row in Estimation Results
- Individual model predictions displayed for transparency
- Graceful fallback to latest actual price when ML predictions fail
- Pure Go implementation using gonum library (no Python dependencies)

## RAG Search Features

### Embedding Generation
- **Ollama Integration** - Uses local Ollama API for text embeddings
- **Model Support** - Configurable model (default: deepseek-r1:latest)
- **Batch Processing** - Efficient bulk embedding generation
- **Memory Caching** - Fast in-memory similarity search
- **Database Storage** - Persistent embedding storage in SQLite

### Search Capabilities
- **Semantic Search** - Natural language queries with semantic understanding
- **Similarity Scoring** - Cosine similarity with configurable threshold
- **Top-K Results** - Configurable number of search results
- **Real-time Search** - Fast search performance with cached embeddings
- **Statistics Dashboard** - Embedding coverage and system metrics

### Integration Details
- Embeddings generated for all parts in the database
- Search API available for integration with other systems
- Admin interface for embedding management
- Graceful handling of missing embeddings
- Comprehensive error handling and logging
- Model selection and Ollama connection testing
- Optimized Go vector backend with batch processing (no Python dependencies)

## Development Notes

- Backend runs on port 8888
- Frontend runs on port 5173 with proxy to backend
- CORS is enabled for development
- JWT tokens expire after 24 hours
- Database tables are created automatically on first run
- Default admin user created on first run: username='admin', password='admin'
- Database migrated from old schema to new schema with updated field names
- ML predictions use pure Go implementation with gonum library (no Python dependencies)
- ML integration tested and verified - see `ml_predictor_go.go` for implementation
- RAG search requires embeddings to be created from Admin Panel first
- Model selection required - no default models configured
- RAG search automatically uses the model stored in database embeddings
- Optimized Go vector system with batch processing and persistent storage
- No Python dependencies required for ML or RAG search functionality
- Modern admin panel with left sidebar navigation and tab-based interface

## Admin Panel Features

### Navigation Structure
- **Left Sidebar Navigation** - Modern tab-based interface
- **User Management (Default)** - Complete user administration with tabs
- **Embedding Management** - Integrated AI/ML model management

### User Management
- **View Users Tab** - List all users with roles and creation dates
- **Add User Tab** - Create new users with username, email, password, role
- **Update User Tab** - Modify existing user details
- **Role-based Access** - Admin vs User roles with different permissions

### Embedding Management
- **Overview Tab** - Statistics dashboard showing embedding coverage and configuration
- **Create Embeddings Tab** - Model selection and embedding creation interface
- **Ollama Models Tab** - Available models management and pulling interface
- **Model Selection** - Persian embeddings support with multiple model options