# Salon Booking & Management – Node.js Starter

A responsive generic hair salon website with a customer booking page and a protected admin dashboard. Built with Node.js, Express, SQLite, and plain HTML/CSS/JavaScript.

## Included

- Customer-facing salon landing page and service list
- Appointment booking in fixed 45-minute slots
- Live availability based on active employee schedules
- Automatic stylist assignment, or customer can request a preferred stylist
- One employee can only serve one appointment in a time slot
- Admin-configurable salon opening hours and maximum customers per slot (default 7)
- Different opening hours and capacity for each weekday
- Employee directory, active/inactive controls, weekly working days and hours
- Employee leave/day-off management by date
- Appointment list, date filter, stylist display, and status updates
- SQLite persistence and migration from the earlier starter database
- Basic security middleware, login rate limiting, and session-based admin authentication

## Requirements

- Node.js 20 or newer
- npm

## Setup (Windows PowerShell / VS Code)

1. Extract the ZIP file.
2. Open the extracted `salon-node-template` folder in VS Code.
3. Open the terminal in that folder and run:

```powershell
npm install
Copy-Item .env.example .env
npm run dev
```

4. Open the customer site: http://localhost:3000
5. Open admin: http://localhost:3000/admin

Default local login:

- Username: `admin`
- Password: `ChangeMe123!`

**Before any public deployment:** change `ADMIN_PASSWORD` and `SESSION_SECRET` in `.env`, use HTTPS, configure a persistent session store, and take regular database backups. Do not deploy with the default credentials or development session secret.

## How booking capacity works

Each salon time slot lasts 45 minutes. The server calculates the employees who:

1. Are active;
2. Are scheduled to work on the selected weekday and during the complete slot;
3. Are not marked on leave for that date; and
4. Do not already have a non-cancelled appointment in that slot.

The number of bookable appointments is the lower of the available employee count and the admin's maximum customers-per-slot setting for that weekday. If the customer chooses a specific stylist, only that stylist's availability is considered. If they choose **Any available stylist**, the server assigns an available employee automatically. Booking is checked again inside a database transaction to prevent two simultaneous requests from taking the same employee.

## Admin areas

- **Appointments:** review bookings, see assigned stylist, filter by date, and update status.
- **Booking settings:** configure salon name, opening/closing hours, global default capacity, and each weekday's open/closed state, hours, and capacity.
- **Employees:** add staff, set their working days and daily hours, activate/deactivate staff, and record/remove date-specific leave.

## Project structure

```text
salon-node-template/
├── data/                 # SQLite database is created here at runtime
├── public/
│   ├── index.html        # Customer website
│   ├── app.js            # Customer booking and availability UI
│   ├── styles.css
│   ├── admin.html        # Admin dashboard
│   ├── admin.js
│   └── admin.css
├── .env.example
├── .gitignore
├── package.json
├── README.md
└── server.js
```

## Reusable salon deployments

This is a generic single-salon installation template. To serve a different salon as a separate customer deployment, create a separate deployment with its own `.env` and persistent `data/salon.db` database. A shared multi-tenant SaaS platform (multiple salon accounts in one installation, tenant isolation, subscription billing and super-admin onboarding) is a separate future phase and is not claimed as part of this starter.

## Notes before production

- The template uses a simple admin login from environment variables. Add per-user admin accounts and password reset before a commercial multi-user rollout.
- Configure a persistent session store for production; the default Express memory store is for local development only.
- Configure backups and monitoring for the SQLite database, or move to PostgreSQL for a larger hosted deployment.
- SMS/WhatsApp/email notifications, online payments, service-specific durations, and customer self-service cancellation/rescheduling are not included yet.
