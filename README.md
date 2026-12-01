# PharmaLead AI Dashboard

An AI-powered B2B pharmaceutical lead qualification, intelligent sales assignment, and opportunity acceleration platform with separate **Hospital** and **Company Employee** portals.

---

## 1. Problem Statement

Pharmaceutical companies receive hundreds of B2B product inquiries from hospitals, clinics, diagnostic laboratories, and pharmacies through disconnected channels. Without a structured system:
- High-value, urgent inquiries (such as approved FY26 tenders or ICU supply requests) get buried under generic price-list requests.
- Leads are manually assigned without considering representative territory, product specialization, customer segment, or current workload.
- Missed follow-ups cause high-potential deals to stall.
- Hospitals have no transparent way to track the status of their inquiries or send follow-up updates.

---

## 2. Solution

**PharmaLead AI Dashboard** solves this with a dual-portal web application backed by a persistent **SQLite** database:
- **Hospital Portal (`/hospital/*`):** Allows hospitals, clinics, labs, and pharmacies to register, log in, edit their profile, submit product inquiries, track a 5-step status timeline, and post follow-up comments—while keeping internal company data completely hidden.
- **Company Employee Portal (`/company/*`):** Gives Administrators, Sales Managers, and Sales Representatives a role-based CRM workspace featuring:
  - **Explainable Lead Scoring (0–100):** Scores every inquiry across 7 transparent criteria (hospital type, product & department fit, tier-1 location, requirement clarity, expected volume, engagement, and buying-intent keywords) and classifies priority (`High`, `Medium`, `Low`).
  - **Smart Representative Assignment:** Ranks sales reps by city/territory, product specialization, hospital segment, capacity, and availability (`Available`, `Busy`, `On Leave`).
  - **7-Stage Opportunity Pipeline:** Tracks deals from `New` to `Converted` / `Lost`, schedules/completes follow-ups, and flags `Overdue` or `Stalled` (>21 days) deals.
  - **Interactive Sales Assistant:** Generates lead summaries, discovery questions, talking points, and editable email/call drafts with smart rule-based Q&A, draft refinement, and one-click **"Log Outreach & Mark Contacted"**.
  - **Analytics, Notifications & Team Management:** Real-time Recharts dashboards, duplicate inquiry detection, deep-linked notifications, and full Admin rep/employee management.

---

## 3. Tech Stack

- **Frontend:** Next.js 16.4.6 (App Router), React 19, TypeScript 5.7, Tailwind CSS v4, shadcn/ui (`@base-ui/react`), Lucide Icons, Recharts 3.8, Sonner
- **Backend:** Next.js API Route Handlers (`app/api/*`) running on Node.js 24
- **Database:** SQLite via Node.js built-in `node:sqlite` (`DatabaseSync`) with normalized relational tables (`hospitals`, `sales_reps`, `employees`, `leads`, `activity_logs`, `opportunities`, `follow_ups`, `notifications`, `sessions`, `app_meta`)
- **Authentication & Security:** `node:crypto` (`scryptSync` salted password hashing + `timingSafeEqual`) with HTTP-only session cookies and Role-Based Access Control (`Administrator`, `Sales Manager`, `Sales Representative`, `Hospital`)
- **Build & Package Management:** pnpm (`corepack pnpm`), Webpack (`next build --webpack`), self-hosted variable fonts (`@fontsource-variable/inter`, `@fontsource-variable/plus-jakarta-sans`)

---

## 4. Datasets

- **Custom Fictional Demonstration Dataset (`lib/mock-data.ts` & `lib/server/seed.ts`):**
  - No external third-party dataset is used; all records are synthetic demonstration data created specifically for this project.
  - Automatically seeds the SQLite database on first startup with **5 fictional hospitals/labs**, **8 sales representatives**, **10 company employees**, **25 pharmaceutical B2B leads**, **18 opportunities**, and **7 notifications**.
  - Any new hospitals, inquiries, leads, notes, or follow-ups created in the app are stored permanently in the local SQLite database (`data/pharmalead.db`).

---

## 5. AI Tools Used

- **v0 (by Vercel):** Used to generate the initial UI design, layouts, and component structure.
- **Google Gemini / Antigravity AI Assistant:** Used during development to build the SQLite backend, API routes, authentication, interactive CRM features, and documentation.
- **In-App AI Architecture (`lib/assistant.ts`, `lib/scoring.ts`, `app/api/assistant/route.ts`):**
  - **Rule-Based Intelligence (Default):** Transparent 0–100 lead scoring, representative matching, and smart rule-based Sales Assistant Q&A & draft refinement (works out-of-the-box with no API key).
  - **Google Gemini API Ready:** Automatically upgrades `/api/assistant` to live `gemini-2.5-flash` responses if `GEMINI_API_KEY` is provided in `.env.local`.

---

## 6. Setup Instructions

### Prerequisites
- **Node.js 24+** (required for built-in `node:sqlite`)
- **pnpm** (via `corepack pnpm`)

### Steps to Install & Run Locally

```bash
# 1. Clone the repository
git clone https://github.com/YOUR-USERNAME/YOUR-REPO-NAME.git
cd YOUR-REPO-NAME

# 2. Install dependencies
corepack pnpm install

# 3. Initialize the local SQLite database (auto-seeds demo data on first API request)
corepack pnpm db:init

# 4. Start the development server
corepack pnpm dev
```

Open **[http://localhost:3000](http://localhost:3000)** in your browser.

### Production Build & Start

```bash
corepack pnpm build
corepack pnpm start
```

### Reset Demo Database

```bash
corepack pnpm db:reset
```

### Demo Login Credentials (Fictional Accounts)
- **Hospital Portal (`/hospital/login`):** `procurement@abcmultispecialty.demo` / `Hospital@123`
- **Company Admin (`/company/login`):** `admin@pharmalead.demo` / `Admin@123`
- **Sales Manager (`/company/login`):** `manager@pharmalead.demo` / `Manager@123`
- **Sales Representative (`/company/login`):** `priya@pharmalead.demo` / `Rep@123`

### Optional Environment Variables (`.env.local`)
No environment variables are required to run locally. To customize later, create `.env.local`:

```env
DATABASE_PATH=./data/pharmalead.db
GEMINI_API_KEY=your_gemini_api_key_here
```
