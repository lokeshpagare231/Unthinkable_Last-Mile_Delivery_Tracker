# RouteFlow — Last-Mile Delivery Tracker

RouteFlow is a complete delivery-management platform for customers, delivery agents, and logistics administrators. It uses configurable zone, area, and rate-card data to quote orders accurately, assigns the best available agent, keeps an immutable tracking timeline, and notifies customers on every delivery event.

## What is included

- Customer registration, JWT login, quote-first order creation, delivery tracking, and failed-delivery rescheduling.
- Admin control room with order filters, lifecycle overrides, zone/area mapping, directional B2B/B2C rate-card management, COD surcharges, agent coverage/capacity management, and manual or automatic assignment.
- Agent field console with GPS location sync, assigned route view, and guarded delivery-status updates.
- PostgreSQL/Prisma data model, seed data, OpenAPI specification, pricing unit tests, Docker/Render deployment configuration, and notification adapters for Resend and Twilio.

## Architecture

```mermaid
flowchart LR
  Web[React + Vite dashboards] -->|JWT REST| API[Express API]
  API --> Price[Rate calculation engine]
  API --> Assign[Assignment engine]
  API --> DB[(PostgreSQL via Prisma)]
  API --> Notify[Notification service]
  Notify --> Email[Resend email]
  Notify --> SMS[Twilio SMS]
  Price --> DB
  Assign --> DB
```

## Quick start

**Prerequisites:** Node.js 20+ and Docker Desktop (or a reachable PostgreSQL 16+ database).

```bash
git clone <your-repository-url>
cd Unthinkable_Last-Mile_Delivery_Tracker
docker compose up -d
npm install
copy apps\api\.env.example apps\api\.env
copy apps\web\.env.example apps\web\.env
npm run db:push
npm run db:seed
npm run dev
```

On macOS/Linux, replace `copy` with `cp`. Open `http://localhost:5173`; the API health endpoint is `http://localhost:4000/health`.

Demo password for all accounts is `Demo@12345`:

| Role | Email |
| --- | --- |
| Admin | `admin@routeflow.test` |
| Customer | `customer@routeflow.test` |
| Delivery agent | `agent@routeflow.test` |

The seed creates North/South Mumbai zones, nested postal-prefix areas, B2B/B2C intra/inter-zone cards, and a rider that covers both zones. Use PIN `400001` for the seeded South zone; another `4000*` PIN maps to North unless overridden by the longer prefix.

## Environment variables

Copy [apps/api/.env.example](apps/api/.env.example) and [apps/web/.env.example](apps/web/.env.example). Required variables are `DATABASE_URL` and `JWT_SECRET`; the web app needs `VITE_API_URL` only when the API is not on localhost. Set the optional provider values below to send real notifications:

| Variable | Purpose |
| --- | --- |
| `RESEND_API_KEY`, `EMAIL_FROM` | Email via Resend's free tier |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` | SMS via Twilio trial/free tier |
| `WEB_ORIGIN` | Allowed frontend origin for CORS |

When provider credentials are omitted, notification records are stored with `SKIPPED` status; delivery actions remain operational and fully auditable.

## Rate calculation logic

1. Normalize pickup/drop postal codes and choose the longest active matching `Area.postalCodePrefix` for each address.
2. Resolve the exact pickup-zone → drop-zone pair. Same-zone pairs use an intra-zone card; different-zone pairs use an inter-zone card.
3. Calculate `volumetricWeightKg = L × B × H ÷ 5000`.
4. Choose `chargeableWeightKg = max(actualWeightKg, volumetricWeightKg)`.
5. Select the active, effective B2B/B2C weight-band `RateCard` for the zone pair.
6. Calculate `baseCharge + (chargeableWeightKg × perKgCharge)`, then add the card's COD surcharge only for COD orders.
7. Persist the entire selected rate and breakdown as `quoteSnapshot` when the order is confirmed.

There are no price, zone, or surcharge constants in business logic. Admin updates apply to all **new** quotes; previously confirmed orders retain their pricing evidence.

## Assignment and lifecycle

Auto-assignment considers only agents who are `AVAILABLE`, cover the pickup zone, and are below their active-order limit. Candidates receive a score based on Haversine distance from their fresh GPS location (or a centroid fallback), current workload, and stale-location penalty. The lowest score wins. Manual, automatic, and post-failure assignments each produce an assignment audit event.

Allowed normal status flow is:

```text
Created → Assigned → Picked Up → In Transit → Out for Delivery → Delivered
                                                      └→ Failed → Rescheduled → Assigned
```

Every status transition writes a `StatusHistory` record with timestamp, actor, role, note, and override metadata in the same transaction as the order state. The API exposes no update/delete operation for history. Admins can override a status deliberately; the override is itself recorded. Customers can reschedule only a failed delivery; a reschedule request is persisted, the attempt number increases, and assignment runs again.

## Database schema

```mermaid
erDiagram
  USER ||--o| AGENT_PROFILE : "may be"
  USER ||--o{ ORDER : customer
  USER ||--o{ STATUS_HISTORY : acts_on
  ZONE ||--o{ AREA : contains
  ZONE ||--o{ RATE_CARD : pickup_or_drop
  AGENT_PROFILE }o--o{ ZONE : covers
  ORDER }o--|| RATE_CARD : priced_by
  ORDER ||--o{ STATUS_HISTORY : has
  ORDER ||--o{ ASSIGNMENT_EVENT : has
  ORDER ||--o{ RESCHEDULE_REQUEST : has
  AGENT_PROFILE ||--o{ ORDER : assigned_to
  USER ||--o{ NOTIFICATION : receives
```

The authoritative Prisma schema is [apps/api/prisma/schema.prisma](apps/api/prisma/schema.prisma). Important indexes support `status + zone`, `agent + status`, customer history, and chronological tracking retrieval.

## API documentation

The endpoint contract is available in [docs/openapi.yaml](docs/openapi.yaml). The core paths are:

| Area | Endpoints |
| --- | --- |
| Auth | `POST /auth/register`, `POST /auth/login`, `GET /auth/me` |
| Order | `POST /orders/quote`, `POST /orders`, `GET /orders`, `GET /orders/:id`, `PATCH /orders/:id/status`, `POST /orders/:id/reschedule` |
| Assignment | `POST /orders/:id/assign`, `POST /orders/:id/auto-assign` |
| Admin configuration | `/admin/overview`, `/admin/zones`, `/admin/areas`, `/admin/rate-cards`, `/admin/agents`, `/admin/customers` |
| Agent field API | `GET /agents/me`, `PATCH /agents/me/location` |

All non-auth endpoints require `Authorization: Bearer <jwt>`. Requests are validated with Zod and each route applies role authorization.

## Verification

```bash
npm run test
npm run build
```

The included test verifies actual-vs-volumetric billing and COD application. For a complete smoke test: sign in as customer, use seeded postal prefixes, calculate a quote, confirm with auto-assignment, sign in as agent to drive the status chain, and finally sign in as admin to inspect the immutable tracking history.

## Deployment

[render.yaml](render.yaml) defines a Render Blueprint with PostgreSQL, API, and static web service. Create a new Blueprint from the repository, set `VITE_API_URL` on the static service to `https://<your-api>.onrender.com/api/v1`, and set the API's `WEB_ORIGIN` to the generated static-site URL. Add notification credentials in Render environment settings if desired. This workspace includes deployment configuration; publishing to a hosted URL requires the repository owner’s Render/Vercel/Railway account credentials.

See [docs/system-design.md](docs/system-design.md) for the requested design write-up (under 800 words).
