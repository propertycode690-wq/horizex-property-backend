# Horizex Property Pro — Backend API

Enterprise-grade multi-company property management REST API built with Node.js, Express, TypeScript, Prisma ORM, and PostgreSQL.

---

## 🚀 Quick Start Guide

### 1. Environment Configuration
Create or edit your `.env` file in the `backend/` folder:

```env
PORT=5000
NODE_ENV=development
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/horizex_db?schema=public"

JWT_SECRET="horizex_access_token_secret_32_chars_min_key"
JWT_REFRESH_SECRET="horizex_refresh_token_secret_32_chars_min_key"

CORS_ORIGIN="http://localhost:5173"

# Uploaded files folder (empty = "uploads" inside the backend folder)
UPLOAD_DIR=""
```

### 2. Database Migration & Seed
Make sure PostgreSQL is running, then run:

```bash
# Push schema to PostgreSQL database
npx prisma db push

# (Optional) Seed initial Super Admin, Company, Unit Types, Demo Units
npm run seed
```

**Default Seeded Credentials:**
* **Email:** `admin@horizex.com`
* **Password:** `Admin@123456`
* **Role:** `SUPER_ADMIN`

### 3. Start Development Server
```bash
npm run dev
```
The server will start at: `http://localhost:5000/api`
Health check endpoint: `GET http://localhost:5000/api/health`

### 4. Build for Production
```bash
npm run build
npm start
```

---

## 📁 Architecture Overview

```
backend/
├── prisma/
│   ├── schema.prisma               # Master 24-table 3NF relational schema
│   └── seed.ts                     # Initial seeding script
├── src/
│   ├── config/                     # Prisma client, Zod env validation, file storage
│   ├── middlewares/                # Edge security, Auth, RBAC, Zod validation, Error handler
│   ├── utils/                      # Password hashing, JWT signing/rotation, Audit logger, Response envelopes
│   ├── modules/                    # Vertical Slices:
│   │   ├── auth/                   # Dual-token JWT login, refresh rotation, logout, /me
│   │   ├── media/                  # Base64 upload to the uploads folder
│   │   ├── companies/              # Multi-tenant corporate entities
│   │   ├── properties/             # Building management & portfolio
│   │   ├── units/                  # Flats/Apartments & 7-stage Turnover Readiness Pipeline
│   │   ├── tenants/                # Tenant profiles & parking permit allocations
│   │   ├── leases/                 # Contracts, move-in/out inspections & TAL renewals
│   │   ├── accounting/             # Single place to collect rent, double-entry ledger & overpayments
│   │   ├── maintenance/            # Work orders, staff assignment, emergency SLAs (<2h)
│   │   ├── talCases/               # Quebec TAL Tribunal legal dispute dossiers
│   │   ├── communications/         # Email/SMS messaging & building broadcast campaigns
│   │   └── analytics/              # Dashboard stats, 6-month cash flow trajectory, vacancy rates
│   ├── routes.ts                   # Master router
│   ├── app.ts                      # Express app assembly
│   └── server.ts                   # Server entry point
```

---

## 📸 Image & Document Upload (uploads folder)

Files are sent as base64 in normal JSON requests and saved on this server in `UPLOAD_DIR`.
The database stores a relative path such as `/api/uploads/branding/logo-<id>.png`.

* Photos and videos are served from `/api/uploads/...`.
* Documents are private and only available through `/api/admin/documents/:id/download` and `/api/tenant/documents/:id/download`.
* Deleting or replacing a record deletes its file, unless another record still uses it.

### VPS setup
1. Set `UPLOAD_DIR` to a folder outside the code (for example `/var/www/horizex_uploads`) so deployments do not remove it.
2. The user that runs Node needs write permission on that folder.
3. In nginx set `client_max_body_size 50m;`, otherwise larger uploads fail with 413.
4. Include the folder in the server backup together with the database.
