# User Management System — Task #5

A complete, production-ready full-stack **User Management System** built with React, Bootstrap 5, Express.js, Prisma ORM, and MySQL 8.

Features real database-level case-insensitive email uniqueness, HTTP-only JWT cookie authentication, live account-status verification on every protected request, asynchronous Nodemailer email verification, bulk user administration through a strict four-action toolbar, and automated API/database/UI tests.

---

## Technology Stack

**Frontend**
- React 19 + Vite (JavaScript)
- Bootstrap 5
- React Router v7
- Axios
- React Icons
- SweetAlert2 (confirmation dialogs — no native `alert()`, `confirm()`, or `prompt()`)
- Vitest + React Testing Library

**Backend**
- Node.js + Express.js (JavaScript)
- Prisma ORM v6
- MySQL 8 (`utf8mb4_unicode_ci` case-insensitive collation)
- JWT (`jsonwebtoken`) + `bcryptjs` + HTTP-only cookies (`cookie-parser`)
- Nodemailer (async verification email with safe development-mode fallback)
- Helmet, CORS, `express-rate-limit`, `morgan`
- Jest + Supertest

---

## Key Features

- **User Registration**
  - Full name, email, password, and confirm password validation.
  - Accepts any non-empty password (even a single character).
  - Hashes passwords using `bcrypt`.
  - Uses `getUniqIdValue()` powered by Node.js `crypto.randomUUID()` for UUID primary keys.
  - Guarantees uniqueness at the MySQL level with a separate `UNIQUE INDEX User_email_key (email)` and case-insensitive `utf8mb4_unicode_ci` collation (`Rohit@gmail.com` and `rohit@gmail.com` cannot coexist even under concurrent requests).
  - Registers new accounts with `UNVERIFIED` status and sends verification email asynchronously.
- **Authentication (Login / Logout)**
  - Allows `UNVERIFIED` and `ACTIVE` users to log in immediately.
  - Rejects `BLOCKED` users with HTTP `403`.
  - Updates `lastLoginAt` on every successful login.
  - Issues JWT stored in an `HttpOnly` cookie (`Secure` + `SameSite=None` in production).
- **Email Verification**
  - Generates cryptographically random tokens; stores only SHA-256 hash and expiry in MySQL.
  - Sends verification link asynchronously via Nodemailer.
  - Changes `UNVERIFIED` → `ACTIVE`; **never** changes `BLOCKED` → `ACTIVE`.
  - Handles invalid, already-used, and expired tokens cleanly.
  - Gracefully runs without SMTP credentials in local development (logs and displays a dev verification link).
- **Live Authentication Middleware (Protected Routes)**
  - On **every** protected request: verifies JWT, queries MySQL for the live user record, rejects deleted or `BLOCKED` accounts with HTTP `401`, clears authentication cookies, and redirects the frontend to `/login` with a notice.
- **User Management Dashboard**
  - Navigation header with app logo/name, Users navigation link, logged-in user info, and Logout button.
  - Live summary cards: **Total**, **Active**, **Blocked**, and **Unverified** users.
  - Sortable table (default: `Last Login` newest first; also sortable by `Name` and `Email`) with search/filter and responsive layout.
  - Leftmost column contains unlabeled checkboxes with header select-all/deselect-all (supporting indeterminate state).
  - **No action buttons or menus inside table rows.**
- **Strict Toolbar Above Table (Always Visible)**
  1. **Block** — button with text (bulk block, supports self-blocking).
  2. **Unblock** — icon button with tooltip (changes `BLOCKED` → `ACTIVE`; never activates `UNVERIFIED`).
  3. **Delete** — icon button with tooltip (permanent deletion, supports self-deletion; deleted emails can re-register).
  4. **Delete Unverified** — icon button with tooltip (permanently deletes all `UNVERIFIED` accounts and reports the count).

---

## Folder Structure

```text
user-management-system/
├── client/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   │   ├── AppLogo.jsx
│   │   │   ├── ConfirmDialog.js
│   │   │   ├── LoadingSpinner.jsx
│   │   │   ├── ProtectedRoute.jsx
│   │   │   ├── StatusBadge.jsx
│   │   │   ├── SummaryCards.jsx
│   │   │   ├── ToastContainer.jsx
│   │   │   ├── UserTable.jsx
│   │   │   └── UserToolbar.jsx
│   │   ├── context/
│   │   │   ├── AuthContext.jsx
│   │   │   └── ToastContext.jsx
│   │   ├── hooks/
│   │   │   ├── useAuth.js
│   │   │   ├── useToast.js
│   │   │   └── useUsers.js
│   │   ├── layouts/
│   │   │   ├── AuthLayout.jsx
│   │   │   └── DashboardLayout.jsx
│   │   ├── pages/
│   │   │   ├── DashboardPage.jsx
│   │   │   ├── LoginPage.jsx
│   │   │   ├── NotFoundPage.jsx
│   │   │   ├── RegisterPage.jsx
│   │   │   └── VerifyEmailPage.jsx
│   │   ├── services/
│   │   │   ├── api.js
│   │   │   ├── authService.js
│   │   │   └── userService.js
│   │   ├── test/
│   │   │   ├── setup.js
│   │   │   └── UserManagement.test.jsx
│   │   ├── utils/
│   │   │   ├── constants.js
│   │   │   ├── formatDate.js
│   │   │   └── validators.js
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── vercel.json
│   └── vite.config.js
├── server/
│   ├── prisma/
│   │   ├── migrations/
│   │   │   ├── 20261225000000_init/
│   │   │   │   └── migration.sql
│   │   │   └── migration_lock.toml
│   │   └── schema.prisma
│   ├── src/
│   │   ├── config/
│   │   │   ├── cors.js
│   │   │   ├── env.js
│   │   │   ├── mailer.js
│   │   │   └── prisma.js
│   │   ├── controllers/
│   │   │   ├── authController.js
│   │   │   └── userController.js
│   │   ├── middleware/
│   │   │   ├── authMiddleware.js
│   │   │   ├── errorMiddleware.js
│   │   │   └── rateLimitMiddleware.js
│   │   ├── routes/
│   │   │   ├── authRoutes.js
│   │   │   ├── healthRoutes.js
│   │   │   └── userRoutes.js
│   │   ├── services/
│   │   │   ├── authService.js
│   │   │   ├── emailService.js
│   │   │   └── userService.js
│   │   ├── utils/
│   │   │   ├── cookies.js
│   │   │   ├── errors.js
│   │   │   ├── getUniqIdValue.js
│   │   │   ├── password.js
│   │   │   ├── prismaError.js
│   │   │   └── token.js
│   │   ├── validators/
│   │   │   ├── authValidators.js
│   │   │   └── userValidators.js
│   │   ├── app.js
│   │   └── server.js
│   ├── tests/
│   │   ├── helpers/
│   │   │   ├── setupEnv.js
│   │   │   └── testDb.js
│   │   ├── auth.test.js
│   │   ├── uniqueIndex.test.js
│   │   └── users.test.js
│   ├── .env.example
│   ├── jest.config.js
│   └── package.json
├── .gitignore
├── package.json
└── README.md
```

---

## Prerequisites

- **Node.js** >= 18 (tested on Node 26)
- **npm** >= 9
- **MySQL 8.0** running locally or on a hosted provider

---

## Database Setup (MySQL 8)

Create the `user_management` database with a case-insensitive collation:

```sql
CREATE DATABASE IF NOT EXISTS user_management
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
```

### Verify the Unique Index in MySQL

After running Prisma migrations, verify the table schema and indexes directly in MySQL:

```sql
USE user_management;
SHOW CREATE TABLE `User`;
SHOW INDEX FROM `User`;
```

Expected constraints:
- `PRIMARY` key on `id` (`CHAR(36)`)
- Separate `UNIQUE INDEX` named `User_email_key` (`Non_unique = 0`) on `email` (`VARCHAR(255) COLLATE utf8mb4_unicode_ci`)

---

## Environment Variables

### Backend (`server/.env`)

Copy `server/.env.example` to `server/.env` and update values:

| Variable | Description | Example |
|---|---|---|
| `NODE_ENV` | Environment (`development`, `production`, `test`) | `development` |
| `PORT` | Backend server port | `5000` |
| `DATABASE_URL` | MySQL connection string | `mysql://root:password@localhost:3306/user_management` |
| `JWT_SECRET` | Secret key for signing JWTs (min 16+ chars, 32+ recommended) | `openssl rand -hex 32` |
| `JWT_EXPIRES_IN` | JWT expiration | `7d` |
| `COOKIE_NAME` | Auth cookie name | `auth_token` |
| `COOKIE_MAX_AGE_MS` | Cookie max age in ms | `604800000` |
| `COOKIE_SAME_SITE` | `lax` for local dev, `none` for cross-origin prod | `lax` |
| `COOKIE_SECURE` | `false` for local HTTP, `true` for HTTPS prod | `false` |
| `CLIENT_ORIGIN` | Comma-separated allowed CORS origins | `http://localhost:5173` |
| `CLIENT_APP_URL` | Frontend URL used in verification email links | `http://localhost:5173` |
| `EMAIL_VERIFICATION_EXPIRES_HOURS` | Token expiry hours | `24` |
| `SMTP_HOST` | SMTP host (optional in dev) | `smtp.gmail.com` |
| `SMTP_PORT` | SMTP port | `587` |
| `SMTP_SECURE` | `true` for port 465, `false` for 587/STARTTLS | `false` |
| `SMTP_USER` | SMTP username | `your-email@gmail.com` |
| `SMTP_PASS` | SMTP password / app password | `your-app-password` |
| `SMTP_FROM` | Sender header | `User Management <noreply@example.com>` |
| `LOG_DEV_VERIFICATION_LINKS` | Log/return verification link in dev when SMTP omitted | `true` |

### Frontend (`client/.env`)

Copy `client/.env.example` to `client/.env`:

| Variable | Description | Example |
|---|---|---|
| `VITE_API_BASE_URL` | Backend API base URL | `/api` (dev proxy) or `https://api.example.com/api` (prod) |

---

## Installation & Running Locally

```bash
# 1. Install all dependencies
npm run install:all

# 2. Configure environment files
cp server/.env.example server/.env
cp client/.env.example client/.env
# Edit server/.env with your real MySQL DATABASE_URL and JWT_SECRET

# 3. Generate Prisma Client & apply database migrations
npm run prisma:generate
cd server && npx prisma migrate deploy && cd ..

# 4. Run backend (http://localhost:5000) in Terminal 1
npm run dev:server

# 5. Run frontend (http://localhost:5173) in Terminal 2
npm run dev:client
```

For development schema changes, run:
```bash
cd server && npx prisma migrate dev
```

---

## Testing Commands

```bash
# Backend API & MySQL unique index tests (Jest + Supertest)
npm test

# Frontend component & selection tests (Vitest + Testing Library)
npm run test:client
```

**Note:** Backend tests execute against `TEST_DATABASE_URL` (if set) or `DATABASE_URL` in `server/.env`. Test records use the prefix `test_ums_` and are automatically cleaned up before and after tests.

---

## Production Build Commands

```bash
# Build frontend static bundle (client/dist)
npm run build

# Start backend production server
npm start
```

---

## API Documentation

Base URL: `/api`

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/health` | Public | Server & MySQL connectivity health check |
| `POST` | `/api/auth/register` | Public | Register a new `UNVERIFIED` user & send verification email asynchronously |
| `POST` | `/api/auth/login` | Public | Authenticate user, update `lastLoginAt`, set HTTP-only JWT cookie |
| `POST` | `/api/auth/logout` | Public | Clear authentication cookie |
| `GET` | `/api/auth/verify-email?token=...` | Public | Verify email token (`UNVERIFIED` → `ACTIVE`; never activates `BLOCKED`) |
| `POST` | `/api/auth/verify-email` | Public | Same as above with JSON body `{ "token": "..." }` |
| `GET` | `/api/auth/me` | Protected | Fetch currently authenticated user's live DB record |
| `GET` | `/api/users` | Protected | List users (`?search=&sortBy=lastLoginAt&sortOrder=desc`) + summary counts |
| `PATCH` | `/api/users/block` | Protected | Bulk block users (`{ "userIds": [...] }`) |
| `PATCH` | `/api/users/unblock` | Protected | Bulk unblock `BLOCKED` users only (`{ "userIds": [...] }`) |
| `DELETE` | `/api/users` | Protected | Bulk permanently delete users (`{ "userIds": [...] }`) |
| `DELETE` | `/api/users/unverified` | Protected | Permanently delete all `UNVERIFIED` users |

---

## Deployment Instructions (Not Deployed Automatically)

This project is prepared for deployment to **Render** (backend), **Vercel** (frontend), and any **hosted MySQL 8** provider (e.g., Aiven, Railway MySQL, PlanetScale-compatible MySQL, Clever Cloud, or DigitalOcean Managed MySQL).

### 1. Hosted MySQL Database
- Create a MySQL 8 database named `user_management` with `utf8mb4` / `utf8mb4_unicode_ci`.
- Copy the connection string: `mysql://USER:PASS@HOST:PORT/user_management?sslaccept=strict` (if SSL required by provider).

### 2. Deploy Backend to Render
- Create a new **Web Service** pointing to this repository.
- **Root Directory:** `server`
- **Build Command:** `npm install && npx prisma generate`
- **Pre-Deploy Command** (or run once via Shell): `npx prisma migrate deploy`
- **Start Command:** `npm start`
- **Health Check Path:** `/api/health`
- **Environment Variables on Render:**
  - `NODE_ENV=production`
  - `DATABASE_URL=<your-hosted-mysql-url>`
  - `JWT_SECRET=<strong-random-32+-char-string>`
  - `COOKIE_SAME_SITE=none`
  - `COOKIE_SECURE=true`
  - `CLIENT_ORIGIN=https://<your-vercel-app>.vercel.app`
  - `CLIENT_APP_URL=https://<your-vercel-app>.vercel.app`
  - `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`
  - `LOG_DEV_VERIFICATION_LINKS=false`

### 3. Deploy Frontend to Vercel
- Import this repository into Vercel.
- **Root Directory:** `client`
- **Framework Preset:** Vite
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- `client/vercel.json` is already configured for React Router SPA rewrites.
- **Environment Variables on Vercel:**
  - `VITE_API_BASE_URL=https://<your-render-backend>.onrender.com/api`
