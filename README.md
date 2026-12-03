# 🚕 Lead & Workforce Management API

**A role-aware REST API for a taxi-dispatch company: employee performance tracking, tiered commission calculation, and marketing-lead/customer attribution with ROI reporting.**

![Node.js](https://img.shields.io/badge/Node.js-18+-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose%208-47A248?logo=mongodb&logoColor=white)
![JWT](https://img.shields.io/badge/Auth-JWT-000000?logo=jsonwebtokens&logoColor=white)
![Jest](https://img.shields.io/badge/Tested%20with-Jest-C21325?logo=jest&logoColor=white)
![License](https://img.shields.io/badge/License-Apache%202.0-green)

---

## What this is

A dispatch company needs three things from its back office: pay the staff correctly, know who is performing, and know which marketing spend is actually bringing in paying customers. This API covers all three with one consistent data model.

| Capability | What it does |
|---|---|
| **Employee management** | CRUD for employees across 5 roles (call center agent, dispatcher, sales, manager, marketing) and 4 departments |
| **Daily performance logging** | Role-specific metrics (calls handled, assignments made, deals closed...) with auto-calculated conversion rates, target achievement % and performance flags |
| **Tiered commission engine** | Per-role commission rules (two rate tiers, target bonus, excellent-performance multiplier, min/max caps, TDS deduction), calculated per employee or for everyone at once |
| **Lead & customer attribution** | Customers are tagged with how they were acquired (ad channel, referral code, walk-in...) and linked back to the campaign that brought them in |
| **Campaign ROI** | Spend, revenue attributed, cost-per-acquisition and full funnel (impressions → clicks → leads → customers) per campaign |
| **Analytics** | Top performers, department stats, attendance report, monthly revenue trend — all via MongoDB aggregation pipelines |
| **Auth** | JWT-based login, bcrypt-hashed passwords, admin-only routes, and both a global and a stricter login-specific rate limiter |

## Architecture

```mermaid
flowchart TD
    Client[Client / Postman] -->|JWT Bearer token| MW[protect middleware]
    MW --> Routes

    subgraph Routes
      EMP[Employee routes]
      PERF[Performance routes]
      COMM[Commission routes]
      ANA[Analytics routes]
      CAMP[Campaign routes]
      CUST[Customer routes]
      AUTH[Auth routes]
    end

    PERF -->|logs feed into| CALC[commissionCalculator.js<br/>pure function, unit tested]
    COMM --> CALC
    CUST -->|acquisition.campaign_id| CAMP

    Routes --> DB[(MongoDB<br/>Employee · User · PerformanceLog ·<br/>CommissionRule · CommissionPayment ·<br/>Campaign · Customer)]
```

`app.js` builds the Express app (middleware + routes) with no side effects; `server.js` is the thin entrypoint that connects to MongoDB and starts listening. This split is what lets the test suite exercise real routes without a live database.

## Project structure

```
├── app.js                       # Express app (no DB connection, no listen — importable for tests)
├── server.js                    # Entrypoint: connects to MongoDB, then app.listen()
├── config/db.js                 # Mongoose connection
├── middleware/
│   ├── auth.js                  # protect (JWT) and adminOnly
│   ├── validate.js               # express-validator error formatting
│   └── pagination.js             # page/limit/sort query parsing + paginated query helper
├── models/                      # Employee, User, PerformanceLog, CommissionRule,
│                                 # CommissionPayment, Campaign, Customer (Mongoose schemas)
├── routes/                      # employeeRoutes, performanceRoutes, commissionRoutes,
│                                 # analyticsRoutes, campaignRoutes, customerRoutes, authRoutes
├── utils/commissionCalculator.js # Pure commission-math function (shared, unit tested)
├── tests/
│   ├── commissionCalculator.test.js  # Unit tests for the commission math
│   └── app.test.js                   # Supertest tests: auth gating, validation, 404, health
├── seed.js                      # Demo data: employees, users, campaigns, customers, 2 months of logs
└── .env.example
```

## Getting started

```bash
git clone https://github.com/meeenaxi/Lead-Management-.git
cd Lead-Management-
npm install
cp .env.example .env        # then fill in MONGODB_URI and JWT_SECRET
```

You need a MongoDB instance — either local or a free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster.

```bash
node seed.js         # idempotent: safe to re-run, skips what already exists
                      # use `node seed.js --reset` to wipe and reseed from scratch
npm start             # or: npm run dev (nodemon, auto-restart)
```

The API is now at `http://localhost:5000`. Check `GET /api/health` to confirm it's connected to MongoDB.

### Run the tests

```bash
npm test
```

22 tests covering the commission calculator (pure math — tiers, bonuses, min/max caps, TDS) and the app's auth gating, input validation, health check and 404 handling. These don't require a database connection (see `app.js` / `server.js` split above).

## Demo data

`node seed.js` creates:

- **5 commission rules**, one per role
- **10 employees** (2 per role) at a fictional company, "Nova Cabs"
- **2 login users** — `admin@novacabs.com` and `vikram.sharma@novacabs.com`, both with password `Password123!`
- **4 marketing campaigns**, including a referral campaign (`FRIEND2025`)
- **12 customers**, attributed across ad channels, the referral campaign, and walk-ins
- **~860 performance logs**: 2 months of weekday logs per employee, with realistic per-employee performance variation

## Trying the API

```bash
# Log in
curl -s -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@novacabs.com","password":"Password123!"}'
# -> { "token": "...", ... }

TOKEN="<paste the token here>"

# List employees
curl -s http://localhost:5000/api/employees -H "Authorization: Bearer $TOKEN"

# Monthly performance summary for one employee
curl -s "http://localhost:5000/api/performance/summary/EMP005?month=2025-01" \
  -H "Authorization: Bearer $TOKEN"

# Calculate commission for everyone for last month
curl -s -X POST http://localhost:5000/api/commission/calculate-all \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"month":"2025-01"}'

# Campaign ROI (find a campaign's _id first via GET /api/campaigns)
curl -s "http://localhost:5000/api/campaigns/<campaign_id>/roi" -H "Authorization: Bearer $TOKEN"

# Top performers this month
curl -s "http://localhost:5000/api/analytics/top-performers?month=2025-01&limit=5" \
  -H "Authorization: Bearer $TOKEN"
```

## API reference

All endpoints are prefixed with `/api` and require `Authorization: Bearer <token>` unless noted. Responses are `{ success, data, ... }` / `{ success: false, message, ... }`.

### Auth (`/api/auth`)
| Method | Path | Access | Description |
|---|---|---|---|
| POST | `/register` | public | Create a login user |
| POST | `/login` | public | Get a JWT (10 attempts / 15 min) |
| GET | `/me` | auth | Current user's profile |
| PUT | `/change-password` | auth | Change own password |
| GET | `/users` | admin | List all users |

### Employees (`/api/employees`)
| Method | Path | Access |
|---|---|---|
| POST | `/` | auth |
| GET | `/`, `/:id` | auth |
| PUT | `/:id` | auth |
| DELETE | `/:id` | admin |

### Performance (`/api/performance`)
| Method | Path | Description |
|---|---|---|
| POST | `/` | Log a day's performance (auto-fills name/role/department from the employee) |
| GET | `/` | All logs, filterable by `emp_id`, `role`, `department`, `date`, `shift` |
| GET | `/employee/:emp_id` | All logs for one employee |
| GET | `/summary/:emp_id?month=YYYY-MM` | Role-aware monthly summary |
| GET/PUT/DELETE | `/:id` | Single log |

### Commission (`/api/commission`)
| Method | Path | Description |
|---|---|---|
| POST/GET/PUT | `/rules`, `/rules/:role` | Manage per-role commission rules |
| POST | `/calculate` | `{ emp_id, month }` → calculates and upserts |
| POST | `/calculate-all` | `{ month }` → calculates for every active employee |
| GET | `/:emp_id` | An employee's full commission history |
| GET | `/month/:month` | Everyone's commission for one month |
| PUT | `/status/:id` | `calculated → approved → paid` |

### Campaigns (`/api/campaigns`) & Customers (`/api/customers`)
| Method | Path | Description |
|---|---|---|
| POST/GET/PUT/DELETE | `/campaigns`, `/campaigns/:id` | Campaign CRUD |
| GET | `/campaigns/:id/roi` | ROI, CPA, revenue/customer, full funnel |
| POST/GET/PUT | `/customers`, `/customers/:customer_id` | Customer CRUD, auto-attributes referral codes to campaigns |
| GET | `/customers/by-source/stats` | Customers/revenue/rides grouped by acquisition source |

### Analytics (`/api/analytics`)
`/top-performers`, `/department-stats`, `/attendance-report`, `/revenue-trend` — all accept a `month` (or `year`) query param and are built on MongoDB aggregation pipelines.

### Health
`GET /api/health` — reports server uptime and whether MongoDB is actually connected.

## Design notes

- **Commission math lives in one place.** `utils/commissionCalculator.js` is a pure function used by both `/calculate` and `/calculate-all`, so the two can never drift apart, and it's unit-tested without needing a database.
- **Two-tier commission model.** Each role has a below-target rate (tier 1) and an at/above-target rate (tier 2, triggered at 100% average achievement), a flat bonus for hitting target, and a multiplier for exceptional performance (≥110%), all before a configurable TDS deduction and min/max guardrails.
- **Attribution is first-class.** A customer's `acquisition` field records the channel or referral code they came in through; registering a customer with a known referral code automatically links them to that campaign and increments its lead count.
- **Testable by construction.** `app.js` has no side effects (no DB connection, no open port), so the test suite can hit real Express routes with supertest.

## Known limitations

- `PerformanceLog` doesn't enforce one log per employee per day — the same day can be logged twice. A unique compound index on `(emp_id, date)` would be a natural next step.
- Pagination (`middleware/pagination.js`) is built but only `GET /api/customers` and `GET /api/performance` make full use of page/limit; a few list endpoints return everything in one response.
- No automated integration tests against a live MongoDB in CI (the test suite covers the pure commission logic and everything in the HTTP layer that doesn't require a database — see `tests/app.test.js` for why). Adding `mongodb-memory-server` would close this gap in an environment with normal internet access to download the MongoDB binary.
- Role-based access is binary (`admin` vs `manager`) — most mutating routes only require being logged in, not a specific role.

## Tech stack

**Node.js · Express 5 · MongoDB · Mongoose · JWT · bcrypt · express-validator · express-rate-limit · Jest · Supertest**
