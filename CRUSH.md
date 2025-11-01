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
├── go.mod                  # Go module dependencies
├── purchase_data.db        # SQLite database (updated schema)
├── CRUSH.md                # This file
├── README.md               # Project documentation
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
                └── Parts.tsx
```

## Development Commands

### Production Build
```bash
# Build both frontend and backend
cd /home/mola/go/CostEstimate
./build.sh

# Run the application
./costestimate
```

### Backend (Go)
```bash
# Build the application
cd /home/mola/go/CostEstimate
go build -o costestimate

# Run the server
go run main.go database.go models.go auth.go parts.go estimation.go routes.go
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
- `GET /api/parts/hierarchy/:product_code` - Get part hierarchy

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

## Key Features Implemented

1. **User Authentication** - JWT-based login/register system
2. **Parts Browsing** - Search and view parts with hierarchical relationships
3. **Estimation Lists** - Create and manage lists of parts for cost estimation
4. **Cost Calculation** - Automatic price lookup from historical transactions
5. **Responsive UI** - Modern React frontend with Tailwind CSS

## Development Notes

- Backend runs on port 8888
- Frontend runs on port 5173 with proxy to backend
- CORS is enabled for development
- JWT tokens expire after 24 hours
- Database tables are created automatically on first run
- Default admin user created on first run: username='admin', password='admin'
- Database migrated from old schema to new schema with updated field names