# Inventário — Sistema de Gestão de Estoque

## Overview
Full-featured product inventory management system built with Node.js (Express) and vanilla HTML/CSS/JS.

## Project Structure
```
Product-Inventory/
  server.js               # Express API server (port 5000)
  package.json            # Node.js dependencies
  public/
    index.html            # Login page
    login.css             # Login page styles
    login.js              # Login logic (token-based auth)
    app.html              # Main SPA (protected)
    app.css               # Main app styles
    app.js                # Full SPA logic
```

## Tech Stack
- **Runtime**: Node.js 20
- **Backend**: Express.js (REST API, in-memory storage)
- **Frontend**: Vanilla HTML/CSS/JavaScript (SPA)
- **Auth**: Token-based (Bearer, stored in localStorage)
- **Port**: 5000

## Authentication
- Test login: `email@gmail.com` / `123456`
- Shows "Email ou senha incorretos" on failed login
- Role-based access: Admin, Editor, Viewer

## Roles & Permissions
- **Admin**: Full access (products, categories, users, teams, settings)
- **Editor**: Edit products and categories; no user/team/settings access
- **Viewer**: View-only access to dashboard and products

## Teams
- Teams have a default role assigned automatically
- New users inherit the team's role (can be overridden)
- A user is linked to exactly one team

## Features
- Login page with error messages
- Dashboard with stats and category summary (links filter products)
- Product listing: Code, Name, Category (with subcategory), Price, Qty, Status
- Filters: search, category, subcategory, status (no "minimum stock" in listing)
- Product form: Code, Name, Category, Price, Status, Initial Quantity, Description (all required)
- Stock adjustment: in/out/direct adjustment; inactive product auto-activates when restocked
- Hierarchical categories (2 levels: category → subcategory)
- Category deletion protection (cannot delete if products exist in it or its subcategories)
- User management (Admin only)
- Team management (Admin only)
- Settings: company name, currency symbol, minimum stock threshold (Admin only)

## API Endpoints
- `POST /api/auth/login` — Login
- `GET  /api/auth/me` — Current user
- `POST /api/auth/logout` — Logout
- `GET/POST/PUT/DELETE /api/teams` — Team management (Admin)
- `GET/POST/PUT/DELETE /api/users` — User management (Admin)
- `GET/POST/PUT/DELETE /api/categories` — Category management
- `GET/POST/PUT/DELETE /api/products` — Product management
- `POST /api/stock/adjust` — Stock adjustment (Editor+)
- `GET  /api/stock/:productId` — Stock movement history
- `GET/PUT /api/settings` — System settings (Admin)

## Notes
- Data is stored in-memory (resets on restart)
- All routes require Bearer token authentication
