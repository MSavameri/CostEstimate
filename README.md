# Cost Estimation System

A comprehensive web application for estimating the cost of parts based on historical purchase data.

## Features

### Backend (Go)
- **Authentication**: JWT-based user authentication
- **Parts Management**: Search and browse parts with hierarchical structure
- **Estimation Engine**: Calculate costs using historical transaction data
- **Database**: SQLite with existing purchase data

### Frontend (React + TypeScript)
- **User Interface**: Modern, responsive design with Tailwind CSS
- **Authentication**: Login/register forms with protected routes
- **Parts Browser**: Search and view part details with transaction history
- **Estimation Lists**: Create and manage estimation lists
- **Cost Calculation**: Automatic price lookup and total calculation

## Database Schema

The application uses your existing SQLite database with the following tables:

- `parts` - Part master data with MESC codes and descriptions
- `part_hierarchy` - Hierarchical relationships between parts
- `inventory_transactions` - Historical purchase transactions
- `exchange_rates` - Currency exchange rate data

Plus additional tables for user management:
- `users` - User accounts
- `estimation_lists` - User's estimation lists
- `estimation_items` - Items within estimation lists

## Installation & Setup

### Production Build (Recommended)

1. Build the entire application:
   ```bash
   cd /home/mola/go/CostEstimate
   ./build.sh
   ```

2. Run the application:
   ```bash
   ./costestimate
   # or
   ./test-server.sh
   ```

   The complete application will be available at `http://localhost:8888`

### Development Setup

#### Backend Only

1. Navigate to the backend directory:
   ```bash
   cd /home/mola/go/CostEstimate
   ```

2. Install Go dependencies:
   ```bash
   go mod tidy
   ```

3. Run the backend server:
   ```bash
   go run main.go database.go models.go auth.go parts.go estimation.go routes.go
   ```

   The backend API will be available at `http://localhost:8888`

#### Frontend Development

1. Navigate to the frontend directory:
   ```bash
   cd /home/mola/go/CostEstimate/frontend
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Start the development server:
   ```bash
   npm run dev
   ```

   The frontend will be available at `http://localhost:5173` (with proxy to backend)

## API Endpoints

### Authentication
- `POST /api/auth/register` - User registration
- `POST /api/auth/login` - User login
- `GET /api/auth/me` - Get current user info

### Parts
- `GET /api/parts/search?q=query` - Search parts
- `GET /api/parts/:mesc_code` - Get part details
- `GET /api/parts/hierarchy/:mesc_code` - Get part hierarchy

### Estimation
- `GET /api/estimations` - Get user's estimation lists
- `POST /api/estimations` - Create new estimation list
- `GET /api/estimations/:id` - Get list with items
- `POST /api/estimations/:id/items` - Add item to list
- `POST /api/estimations/:id/calculate` - Calculate list cost

## Usage

### Default Admin Account
On first run, the system automatically creates a default admin account:
- **Username**: `admin`
- **Password**: `admin`
- **Role**: `admin`

### Getting Started

1. **Login**: Use the default admin credentials or register a new account
2. **Browse Parts**: Use the Parts page to search and explore the parts database
3. **Create Estimation**: 
   - Create a new estimation list
   - Search and add parts to your list
   - Set quantities and optional manual prices
   - Calculate total cost
4. **View Results**: See detailed cost breakdown with price sources

## Technology Stack

### Backend
- **Go** with Gin framework
- **SQLite** database
- **JWT** for authentication
- **bcrypt** for password hashing

### Frontend
- **React 18** with TypeScript
- **React Router** for navigation
- **Tailwind CSS** for styling
- **Axios** for API calls
- **Vite** for build tooling

## Development Notes

- The backend automatically creates user tables on first run
- CORS is enabled for development
- JWT tokens expire after 24 hours
- Price calculation uses latest transaction data when manual prices aren't provided
- The application respects the existing database structure and relationships