# pharmalead_ai

# PharmaLead AI Dashboard

**PharmaLead AI** is a B2B pharmaceutical lead qualification, intelligent sales assignment, and opportunity acceleration platform built with **Next.js 16**, **TypeScript**, **Tailwind CSS v4**, and a self-contained **SQLite** backend (`node:sqlite`).

It provides **two separated portals** in a single application:
- **Hospital Portal (`/hospital/*`):** Hospitals, clinics, diagnostic labs, and pharmacies register, submit product inquiries, track live status updates, edit their profile, and post follow-up comments.
- **Company Employee Portal (`/company/*`):** Administrators, Sales Managers, and Sales Representatives qualify leads, assign field reps, manage a 7-stage opportunity pipeline, use the Sales Assistant, and monitor analytics.

---

## Key Features

- **Role-Based Access & Persistent Auth:** Separate Hospital and Company HTTP-only cookie sessions backed by `scrypt` password hashing and SQLite `sessions`.
- **Explainable Lead Qualification (0–100):** Transparent rule-based scoring across 7 factors (*Hospital type, Product interest, Location, Requirements detail, Business potential, Engagement, Purchase intent*).
- **Smart Representative Assignment:** Ranks field reps by city/territory, product specialization, hospital segment, workload capacity, and availability (`Available`, `Busy`, `On Leave`).
- **7-Stage Opportunity Pipeline:** Track deals (`New` → `Qualified` → `Contacted` → `Demo Scheduled` → `Negotiation` → `Converted` / `Lost`), schedule/complete follow-ups, and detect overdue or stalled deals.
- **Interactive Sales Assistant:** Generates lead summaries, discovery questions, talking points, and editable email/call drafts with smart rule-based Q&A, draft refinement, and one-click **"Log Outreach & Mark Contacted"** (automatically upgrades to Gemini if `GEMINI_API_KEY` is set).
- **Analytics & Notifications:** Live Recharts dashboards, duplicate inquiry detection, deep-linked notifications (`/company/leads?lead=...`), and full Admin team/rep profile management.

---

## Tech Stack

- **Frontend:** Next.js 16.4.6 (App Router), React 19, TypeScript 5.7, Tailwind CSS v4, shadcn/ui (`@base-ui/react`), Lucide Icons, Recharts, Sonner
- **Backend:** Next.js Route Handlers (`app/api/*`)
- **Database:** SQLite via Node.js built-in `node:sqlite` (`data/pharmalead.db`, auto-seeded on first request)
- **Authentication:** `node:crypto` (`scryptSync` + `timingSafeEqual`) with HTTP-only session cookies

---

## Prerequisites

- **Node.js 24+** (uses built-in `node:sqlite`)
- **pnpm** (or `corepack pnpm`)

---

## Getting Started

```bash
# 1. Install dependencies
corepack pnpm install

# 2. Initialize the local SQLite database (demo data seeds automatically on first API load)
corepack pnpm db:init

# 3. Start the development server
corepack pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Production Build & Start

```bash
corepack pnpm build
corepack pnpm start
```

### Reset Demo Database

```bash
corepack pnpm db:reset
```

---

## Demo Login Credentials (Fictional Data)

### Hospital Portal (`/hospital/login`)
- **ABC Multispecialty Hospital:** `procurement@abcmultispecialty.demo` / `Hospital@123`
- **CityCare Hospital:** `purchase@citycare.demo` / `Hospital@123`
- *(Or register a new hospital at `/hospital/register`)*

### Company Portal (`/company/login`)
- **Administrator:** `admin@pharmalead.demo` / `Admin@123`
- **Sales Manager:** `manager@pharmalead.demo` / `Manager@123`
- **Sales Representative:** `priya@pharmalead.demo` / `Rep@123`

---

## Optional Environment Variables (`.env.local`)

No environment variables are required to run locally. To customize later, create `.env.local`:

```env
# Optional: custom SQLite database file path (defaults to data/pharmalead.db)
DATABASE_PATH=./data/pharmalead.db

# Optional: enables live Gemini AI responses in /api/assistant (falls back to rule-based engine if omitted)
GEMINI_API_KEY=your_gemini_api_key_here
```
