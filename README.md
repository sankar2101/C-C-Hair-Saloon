# C&C Unisex Hair Salon – Online Booking System

A generic, configurable hair salon website and appointment management system built using **Node.js, Express.js, SQLite, HTML, CSS, and JavaScript**.

The project is designed to help hair salons manage online appointments, employee availability, working schedules, and administrative operations through a simple web interface.

## 1. Project Overview

The C&C Unisex Hair Salon application provides two main interfaces:

- **Customer Website:** Customers can explore salon services, select a preferred stylist, check appointment availability, and book appointments online.
- **Admin Dashboard:** Salon administrators can manage appointments, employees, salon settings, working schedules, and availability.

The application is designed as a reusable template that can be customized for different hair salons.

## 2. Technology Stack

| Component | Technology |
|---|---|
| Backend | Node.js |
| Web Framework | Express.js |
| Database | SQLite |
| Database Library | better-sqlite3 |
| Frontend | HTML5, CSS3, JavaScript |
| Authentication | Express Session |
| Password Hashing | bcryptjs |
| Security | Helmet |
| Request Protection | express-rate-limit |
| Configuration | dotenv |

## 3. Main Features

### Customer Website

- Responsive salon website.
- Salon information and service presentation.
- Online appointment booking.
- Calendar-based date selection.
- Available appointment time selection.
- Preferred stylist selection.
- Any Available Stylist option.
- Automatic employee assignment based on availability.
- Appointment duration configurable by the application (default: 45 minutes).

### Admin Dashboard

- Secure administrator login.
- Dashboard overview.
- Appointment management.
- Employee management.
- Employee availability management.
- Employee working schedules.
- Employee leave and day-off management.
- Salon opening and closing time settings.
- Maximum booking capacity configuration.
- Appointment date filtering.

### Admin Calendar

- Calendar date selection.
- Employee-wise appointment display.
- Morning and afternoon calendar views.
- Horizontal time-based schedule.
- Appointment blocks showing booking details.
- Employee availability overview.
- Walk-in customer support.

## 4. Appointment Booking Logic

The booking system considers employee availability when displaying available appointment times.

The application checks:

1. Salon operating hours.
2. Selected appointment date.
3. Employee working schedule.
4. Employee leave or day-off.
5. Existing appointments.
6. Maximum booking capacity per time slot.

The default appointment duration is 45 minutes.

The maximum booking capacity is initially configured as 7 appointments per slot and can be adjusted through the admin settings.

## 5. Database Management

The application uses **SQLite**, a lightweight database that stores information locally in a database file.

### Automatic Database Initialization

The database is initialized by the backend application.

When the Node.js server starts:

- The application creates the database directory if required.
- The SQLite database file is created if it does not exist.
- Required database tables are initialized.
- Default salon settings and employee records are inserted when necessary.

Default database location:

`data/salon.db`

### Database Tables

The current database design includes:

- `settings` – Salon configuration and booking settings.
- `employees` – Employee information and working schedules.
- `employee_leaves` – Employee leave and day-off records.
- `appointments` – Customer appointment information.

**Important:** The database file is generated locally and should not be committed to GitHub. Each new installation can initialize its own database.

## 6. Project Folder Structure

```text
Salon-node-template/
│
├── data/
│   └── salon.db
│
├── js/
│
├── public/
│   ├── Admin/
│   │   ├── admin.html
│   │   └── css/
│   │
│   ├── src/
│   │   └── img/
│   │
│   ├── index.html
│   ├── styles.css
│   │
│   └── js/
│       ├── app.js
│       ├── admin.js
│       └── admin-calendar.js
│
├── .env
├── .gitignore
├── package.json
├── package-lock.json
├── README.md
└── server.js

## 7. Installation and Setup

### Prerequisites

Install the following:

- Node.js (version 20 or later).
- npm (installed with Node.js).
- Visual Studio Code (recommended).

```

### Step 1 – Configure Environment Variables

Create a local `.env` file using the project's environment configuration template, if provided.

Configure the required application settings and administrator credentials according to `server.js`.

Do not upload `.env` to GitHub.

### Step 2 – Start the Application

```bash
npm start
```

For development:

```bash
npm run dev
```

### Step 3 – Open the Website

Customer Website:

`http://localhost:3000`

Admin Login:

`http://localhost:3000/admin`

The database is initialized automatically by the backend when the application starts.

## 8. Security and GitHub Guidelines

The following files and folders must not be uploaded to GitHub:

```gitignore
node_modules/
.env
data/
*.db
*.sqlite
*.sqlite3
```

Keep the following files in GitHub:

- `server.js`
- `package.json`
- `package-lock.json`
- Frontend HTML, CSS and JavaScript files.
- `README.md`
- `.gitignore`

Never publish administrator passwords, session secrets, or customer database records.


**Project:** C&C Unisex Hair Salon – Generic Booking Template  
**Backend:** Node.js and Express.js  
**Database:** SQLite  
**Status:** Development and testing
