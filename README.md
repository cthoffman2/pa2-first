# Legendary Training Services

A full-stack application for managing pet training sessions with role-based access control.

## Features

- **Authentication**: JWT-based auth with 3 roles (admin, trainer, pet_owner)
- **Pet Management**: CRUD operations for pets
- **Session Booking**: Book and manage training sessions
- **Role-based Access**: Different permissions for each role

## Tech Stack

- **Frontend**: React + Vite
- **Backend**: Express.js
- **Database**: SQLite
- **Authentication**: JWT

## Setup

### Backend

1. Navigate to server directory:
```bash
cd server
```

2. Install dependencies:
```bash
npm install
```

3. Create `.env` file from `.env.example`:
```bash
cp .env.example .env
```

4. Update `.env` with your JWT_SECRET

5. Start the server:
```bash
npm run dev
```

Server runs on http://localhost:3001

### Frontend

1. Navigate to client directory:
```bash
cd client
```

2. Install dependencies:
```bash
npm install
```

3. Create `.env` file from `.env.example`:
```bash
cp .env.example .env
```

4. Start the dev server:
```bash
npm run dev
```

Frontend runs on http://localhost:3000

## Default Admin Account

- Email: `admin@petraining.com`
- Password: `admin123`

## Project Structure

```
├── client/
│   ├── src/
│   │   ├── components/     # Reusable components
│   │   ├── pages/          # Page components
│   │   └── services/       # API services
│   ├── package.json
│   └── vite.config.js
├── server/
│   ├── db/                  # Database initialization
│   ├── middleware/          # Auth middleware
│   ├── models/              # Data models
│   ├── routes/              # API routes
│   ├── package.json
│   └── server.js
└── README.md
```

## API Endpoints

### Auth
- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - Login
- `GET /api/auth/me` - Get current user

### Pets
- `GET /api/pets` - Get all pets (filtered by role)
- `GET /api/pets/:id` - Get pet by ID
- `POST /api/pets` - Create pet
- `PUT /api/pets/:id` - Update pet
- `DELETE /api/pets/:id` - Delete pet

### Sessions
- `GET /api/sessions` - Get all sessions (filtered by role)
- `GET /api/sessions/:id` - Get session by ID
- `POST /api/sessions` - Create session
- `PUT /api/sessions/:id` - Update session
- `DELETE /api/sessions/:id` - Delete session (admin only)

### Users
- `GET /api/users` - Get all users (admin only)
- `GET /api/users/trainers` - Get all trainers
