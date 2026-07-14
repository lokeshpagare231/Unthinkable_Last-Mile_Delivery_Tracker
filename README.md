# RouteFlow - Last-Mile Delivery Tracker

[![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=111111)](https://react.dev/)
[![MySQL](https://img.shields.io/badge/MySQL-8%2B%20%2F%209%2B-4479A1?logo=mysql&logoColor=white)](https://www.mysql.com/)
[![Prisma](https://img.shields.io/badge/Prisma-ORM-2D3748?logo=prisma&logoColor=white)](https://www.prisma.io/)

RouteFlow is a full-stack last-mile delivery operations platform. Customers obtain a transparent, server-calculated delivery quote before confirming a shipment. Operations administrators configure zones, areas, rate cards, agent coverage, and delivery capacity. Delivery agents receive assigned jobs, share their location, and update delivery progress. Every status event is recorded in an immutable timeline and can trigger email/SMS notification attempts.

The project was designed to demonstrate configurable logistics rules rather than hard-coded demo pricing. Zones, postal-prefix mappings, B2B/B2C rate cards, weight bands, COD surcharges, and agent capacity are all database-backed administration data.

## Table of contents

- [Key capabilities](#key-capabilities)
- [Technology stack](#technology-stack)
- [Architecture](#architecture)
- [Repository layout](#repository-layout)
- [Prerequisites](#prerequisites)
- [Quick start](#quick-start)
- [Environment configuration](#environment-configuration)
- [Demo accounts and seeded data](#demo-accounts-and-seeded-data)
- [How to use the application](#how-to-use-the-application)
- [Rate calculation engine](#rate-calculation-engine)
- [Zone detection](#zone-detection)

https://github.com/user-attachments/assets/af9cc19a-7935-4f3e-bed5-f68372eb5c45


- [Auto-assignment and availability](#auto-assignment-and-availability)
- [Delivery lifecycle and tracking history](#delivery-lifecycle-and-tracking-history)
- [Failed-delivery and rescheduling flow](#failed-delivery-and-rescheduling-flow)
- [Notifications](#notifications)
- [Data model](#data-model)
- [REST API](#rest-api)
- [Security and authorization](#security-and-authorization)
- [Testing and verification](#testing-and-verification)
- [Deployment](#deployment)
- [Troubleshooting](#troubleshooting)
- [Project documentation](#project-documentation)

## Key capabilities

### Customer workspace

- Customer registration and JWT-based login.
- Pickup/drop address capture, parcel dimensions, actual weight, order type, and payment type.
- Quote-first booking: the final charge is shown before an order is confirmed.
- Live order list and complete tracking timeline.
- Failed-delivery rescheduling for a future date.

### Operations control room

- Create customer orders on behalf of an existing customer.
- Review all orders and filter by status, pickup/drop zone, or delivery agent.
- Create and maintain zones and postal-prefix service areas.
- Configure directional intra-zone and inter-zone rate cards independently for B2B and B2C shipments.
- Configure base rates, per-kilogram rates, weight bands, effective dates, and COD surcharge per card.
- Create agents, manage zone coverage, availability, and active-order capacity.
- Manually assign an agent or trigger intelligent auto-assignment.
- Override an order status when necessary; the override is explicitly audited.

### Delivery-agent field console

- View only orders assigned to the logged-in agent.
- Share browser GPS coordinates and availability state.
- Progress an order through the allowed field lifecycle.
- Record a failure reason for a failed delivery attempt.

### Delivery reliability and auditability

- Postal-prefix zone detection with longest-prefix precedence.
- Volumetric billing and actual-vs-volumetric weight comparison.
- Server-side rate-card lookup; the browser never computes the authoritative price.
- Immutable `StatusHistory` rows for every lifecycle event.
- Assignment audit events for automatic, manual, and re-assignment decisions.
- Notification records persisted for email and SMS attempts, including skipped and failed sends.

## Technology stack

| Layer | Technology | Purpose |
| --- | --- | --- |
| Web client | React 18, TypeScript, Vite | Role-aware customer, agent, and admin dashboards |
| API | Node.js, Express 4, TypeScript | REST API, validation, authorization, and business rules |
| Database | MySQL 8+/9+ | Operational data store |
| ORM | Prisma | Type-safe schema access, migrations, and seed workflow |
| Validation | Zod | Validates all request payloads before business logic runs |
| Authentication | JWT + bcrypt | Stateless authentication and password hashing |
| Email | Resend (optional) | Customer status-notification delivery |
| SMS | Twilio (optional) | Customer status-notification delivery |
| Testing | Vitest | Pricing-engine unit tests |
| Deployment | Docker, Render blueprint | Containerized API and static-site deployment starting point |

## Architecture

```mermaid
flowchart LR
  Customer["Customer dashboard"] -->|"JWT REST"| API["Express API"]
  Admin["Admin control room"] -->|"JWT REST"| API
  Agent["Agent field console"] -->|"JWT REST + GPS"| API

  API --> Auth["JWT / RBAC middleware"]
  API --> Pricing["Rate calculation engine"]
  API --> Assignment["Auto-assignment engine"]
  API --> Lifecycle["Lifecycle + audit service"]
  API --> Notifications["Notification service"]

  Pricing --> DB[("MySQL via Prisma")]
  Assignment --> DB
  Lifecycle --> DB
  Notifications --> DB
  Notifications -. optional .-> Resend["Resend email"]
  Notifications -. optional .-> Twilio["Twilio SMS"]
```

### Request flow for a new booking

```mermaid
sequenceDiagram
  participant C as Customer / Admin
  participant W as React web app
  participant A as Express API
  participant D as MySQL
  participant N as Notifications

  C->>W: Enter addresses, parcel, type, payment
  W->>A: POST /orders/quote
  A->>D: Resolve postal prefixes and active rate card
  A-->>W: Zone, weight, and charge breakdown
  C->>W: Confirm shipment
  W->>A: POST /orders (optional autoAssign)
  A->>D: Persist order, quote snapshot, CREATED history
  alt Auto-assignment requested
    A->>D: Rank eligible agents and persist assignment audit
  end
  A->>N: Save/send customer notification attempts
  A-->>W: Confirmed order and assignment result
```

## Repository layout

```text
.
|-- apps/
|   |-- api/                         # Express API and Prisma schema
|   |   |-- prisma/
|   |   |   |-- schema.prisma        # MySQL data model
|   |   |   `-- seed.ts              # Demo zones, cards, users, and agent
|   |   `-- src/
|   |       |-- routes/              # Auth, orders, admin, and agent routes
|   |       |-- services/            # Pricing, lifecycle, assignment, notifications
|   |       `-- middleware/          # JWT and request validation
|   `-- web/                         # React + Vite application
|       `-- src/
|-- docs/
|   |-- openapi.yaml                 # OpenAPI 3.0 endpoint contract
|   `-- system-design.md             # Concise system design write-up
|-- docker-compose.yml               # Local MySQL container option
|-- render.yaml                      # Render API + static-site blueprint
|-- .env.example                     # API and web environment reference
`-- package.json                     # npm workspaces and root commands
```

## Prerequisites

Install the following before running the project locally:

- **Node.js 20 or later** (includes npm).
- **MySQL 8+ or MySQL 9+**, either installed locally or supplied through Docker.
- **Git** if cloning from GitHub.
- Optional: **Docker Desktop** if you want the included MySQL container instead of a local MySQL server.
- Optional: Resend and Twilio accounts if you want notifications to leave the application.

Verify the key tools:

```bash
node --version
npm --version
mysql --version
```

> On Windows PowerShell, invoke `npm.cmd` if a PowerShell execution policy blocks `npm`. The commands below show the portable `npm` form; replace it with `npm.cmd` only if needed.

## Quick start

### 1. Clone and install packages

```bash
git clone https://github.com/<your-github-user>/Unthinkable_Last-Mile_Delivery_Tracker.git
cd Unthinkable_Last-Mile_Delivery_Tracker
npm install
```

### 2. Start or prepare MySQL

Choose **one** option below.

#### Option A - Existing local MySQL server

Create an empty database once:

```sql
CREATE DATABASE routeflow CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

Then set `DATABASE_URL` in `apps/api/.env` to your local credentials. Example shape only:

```dotenv
DATABASE_URL="mysql://<user>:<password>@127.0.0.1:3306/routeflow"
```

If the password contains reserved URI characters such as `@`, `:`, `/`, `?`, or `#`, URL-encode it before using it in `DATABASE_URL`.

#### Option B - Docker MySQL container

```bash
docker compose up -d
```

The provided compose file starts MySQL on `127.0.0.1:3306` and creates the `routeflow` database. It is intended for local development. Before exposing any database outside your machine, replace the sample root password in `docker-compose.yml` with a strong secret and use a non-root application user.

Check that the container is ready:

```bash
docker compose ps
docker compose logs mysql
```

### 3. Create local environment files

Copy both templates. Do **not** commit the resulting `.env` files.

**Windows PowerShell**

```powershell
Copy-Item apps\api\.env.example apps\api\.env
Copy-Item apps\web\.env.example apps\web\.env
```

**macOS/Linux/Git Bash**

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
```

Edit `apps/api/.env` and replace `YOUR_MYSQL_PASSWORD` with the password for the MySQL user you selected. Keep `apps/web/.env` as-is for local development unless your API runs at a different address.

### 4. Generate Prisma Client, create tables, and seed data

```bash
npm run db:generate
npm run db:push
npm run db:seed
```

`db:push` synchronizes the Prisma schema with the configured development database. For a controlled production schema history, use `npm run db:migrate` to create and apply Prisma migrations before deploying.

### 5. Start the full application

```bash
npm run dev
```

This starts both workspace applications:

| Service | Local URL |
| --- | --- |
| React web application | `http://localhost:5173` |
| Express API | `http://localhost:4000` |
| API health check | `http://localhost:4000/health` |
| API base path | `http://localhost:4000/api/v1` |

Open `http://localhost:5173` and sign in using one of the seeded accounts below.

### Run frontend and backend separately

Use two terminals if you prefer independent logs:

```bash
npm run dev -w @routeflow/api
```

```bash
npm run dev -w @routeflow/web
```

## Environment configuration

The API reads `apps/api/.env`; the Vite app reads `apps/web/.env` at build/start time. Template files are included in the repository and actual `.env` files are ignored by Git.

### API variables - `apps/api/.env`

| Variable | Required | Example / purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | MySQL Prisma URL: `mysql://user:password@host:3306/routeflow` |
| `JWT_SECRET` | Yes in production | Long random secret used to sign access tokens |
| `PORT` | No | API port; defaults to `4000` |
| `WEB_ORIGIN` | Recommended | Allowed web origin for CORS, e.g. `https://routeflow-web.onrender.com` |
| `RESEND_API_KEY` | No | Enables email notifications through Resend |
| `EMAIL_FROM` | No | Sender approved in Resend, e.g. `RouteFlow <updates@example.com>` |
| `TWILIO_ACCOUNT_SID` | No | Twilio account identifier |
| `TWILIO_AUTH_TOKEN` | No | Twilio authentication token |
| `TWILIO_FROM_NUMBER` | No | Twilio SMS-capable sender number |

Generate a suitable JWT secret, for example:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

### Web variables - `apps/web/.env`

| Variable | Required | Purpose |
| --- | --- | --- |
| `VITE_API_URL` | Yes when not local | Public API base URL, including `/api/v1` |

Local default:

```dotenv
VITE_API_URL="http://localhost:4000/api/v1"
```

Production example:

```dotenv
VITE_API_URL="https://routeflow-api.onrender.com/api/v1"
```

> Vite variables are compiled into the frontend bundle. Never place private keys, database URLs, or tokens in `apps/web/.env`.

## Demo accounts and seeded data

After `npm run db:seed`, use the following accounts:

| Role | Email | Password | What it demonstrates |
| --- | --- | --- | --- |
| Administrator | `admin@routeflow.test` | `Demo@12345` | Zones, rate cards, agents, filters, assignment, and status override |
| Customer | `customer@routeflow.test` | `Demo@12345` | Quote-first booking, tracking, and rescheduling |
| Delivery agent | `agent@routeflow.test` | `Demo@12345` | Location sharing, route list, and delivery execution |

Seed data also includes:

- `NORTH` / **North Mumbai** and `SOUTH` / **South Mumbai** zones, each with a zone centroid.
- Postal prefixes `4000` (North) and the more specific `40000` (South). Longest-prefix matching means a postal code beginning `40000` resolves to South.
- Eight active rate cards: two order types (B2B/B2C) across North->North, North->South, South->North, and South->South directions.
- One available delivery agent, **Ravi Rider**, covering both seeded zones with an initial GPS location and an active-order limit of three.

The seeded credentials are for local demonstration only. Replace or remove them in a publicly accessible deployment.

## How to use the application

### Customer booking journey

1. Sign in as the seeded customer or register a new account.
2. Choose **New shipment**.
3. Enter a pickup address and drop address that use a configured postal prefix.
4. Enter package length, breadth, height in centimetres and actual weight in kilograms.
5. Select **B2B** or **B2C**, then **Prepaid** or **COD**.
6. Request the quote. The UI displays source/destination zones, actual weight, volumetric weight, chargeable weight, selected rate card, and charge breakdown.
7. Confirm the order. Optionally request auto-assignment.
8. Open **My deliveries** to view the current state, full timeline, price, assigned agent, and any failed-delivery action.

### Administrator operations journey

1. Sign in as `admin@routeflow.test`.
2. Open **Zones & rates** to add a zone, map a postal prefix, or add/change a rate card.
3. Open **Delivery agents** to create an agent account, assign zone coverage, configure capacity, or change availability.
4. Open **All orders** to filter orders and inspect their tracking/assignment records.
5. Use manual assignment when a dispatcher chooses a particular rider, or auto-assignment to select the best eligible rider.
6. Use a status override only for exception handling. It is permanently identified as an override in the timeline metadata.

### Agent delivery journey

1. Sign in as `agent@routeflow.test`.
2. Choose **Share current location** and grant browser location permission. The API records the coordinate, timestamp, and availability.
3. Open **My route** to inspect assigned orders.
4. Update each assigned order in sequence: `PICKED_UP`, `IN_TRANSIT`, `OUT_FOR_DELIVERY`, then `DELIVERED` or `FAILED`.
5. A `FAILED` status should include the reason. This releases capacity and lets the customer request a new delivery attempt.

## Rate calculation engine

The pricing service is the single authoritative source for both quote previews and confirmed bookings. The client sends shipment inputs; it does not send a calculated price to be trusted.

### Calculation formula

```text
volumetricWeightKg = (lengthCm x breadthCm x heightCm) / 5000
chargeableWeightKg = max(actualWeightKg, volumetricWeightKg)
weightCharge = chargeableWeightKg x perKgCharge
COD surcharge = configured card surcharge only when paymentType = COD
total = baseCharge + weightCharge + COD surcharge
```

Weights are rounded to three decimal places; monetary totals are rounded to two decimal places.

### Example

For a B2C COD parcel sized **30 x 20 x 15 cm**, with actual weight **2 kg**, travelling from seeded North to seeded South:

```text
Volumetric weight = (30 x 20 x 15) / 5000 = 1.800 kg
Chargeable weight = max(2.000, 1.800) = 2.000 kg
Seeded North -> South B2C card:
  Base charge = 70
  Per kg charge = 18
  COD surcharge = 30
Total = 70 + (2 x 18) + 30 = 136.00
```

### Rate-card selection rules

1. Resolve pickup and drop zones from active postal-prefix areas.
2. Find a card matching the **exact direction**: `pickupZone -> dropZone`. North->South and South->North are separate configurable records.
3. Match the selected `orderType` (`B2B` or `B2C`).
4. Match an active card whose `activeFrom`/`activeTo` period includes the current time.
5. Match the chargeable weight against the configured minimum and optional maximum weight band.
6. Use the highest matching `minWeightKg` card if bands overlap.

An intra-zone shipment is represented by a card where pickup zone and drop zone are the same. An inter-zone shipment uses distinct zone IDs. No zone, amount, or COD surcharge is hard-coded in the pricing logic.

### Quote evidence

On order confirmation, RouteFlow stores:

- Actual, volumetric, and chargeable weights.
- Selected rate-card ID.
- Final quoted charge.
- A complete `quoteSnapshot` containing zones, applied card values, and calculated breakdown.

Future rate-card edits affect only future quotes. The historical order retains the commercial evidence used to price it.

## Zone detection

Each `Area` maps one active `postalCodePrefix` to one active `Zone`.

1. The API removes whitespace and normalizes the submitted postal code.
2. It loads active area prefixes belonging to active zones.
3. It keeps the prefixes that match the beginning of the postal code.
4. It selects the longest matching prefix.

For example, an administrator can map `4000` to a city-wide zone and map `400001` to a more specific sub-zone. A shipment to `400001` resolves to the latter because it is the longer match. If no active prefix matches, the API returns HTTP `422` and does not generate a price.

## Auto-assignment and availability

Auto-assignment is intentionally explainable and uses operational data already collected by the platform.

### Eligible candidates

An agent is eligible only when all of these are true:

- Availability is `AVAILABLE`.
- The agent covers the order's **pickup zone**.
- Their active order count is below `maxActiveOrders`.

Active workload includes orders in `ASSIGNED`, `PICKED_UP`, `IN_TRANSIT`, and `OUT_FOR_DELIVERY`.

### Candidate score

For each eligible candidate, RouteFlow calculates:

```text
score = haversineDistanceToPickupZoneCentroidKm
      + (activeOrderCount x 15)
      + staleLocationPenalty
```

- The Haversine formula estimates distance between the agent's current GPS coordinate and the pickup-zone centroid.
- If coordinates or a centroid are unavailable, a neutral proximity fallback is used.
- A location older than 30 minutes adds a `10` point freshness penalty.
- The candidate with the lowest score is selected.

The selected score and reason are retained in an `AssignmentEvent`. When an agent reaches capacity, they become `BUSY`; when an assigned order reaches a terminal state, availability is refreshed. If no eligible agent exists, the order remains unassigned and the API returns an actionable conflict instead of making a false assignment.

## Delivery lifecycle and tracking history

### Standard transitions

```mermaid
stateDiagram-v2
  [*] --> CREATED
  CREATED --> ASSIGNED
  CREATED --> CANCELLED
  ASSIGNED --> PICKED_UP
  ASSIGNED --> CANCELLED
  PICKED_UP --> IN_TRANSIT
  IN_TRANSIT --> OUT_FOR_DELIVERY
  OUT_FOR_DELIVERY --> DELIVERED
  OUT_FOR_DELIVERY --> FAILED
  FAILED --> RESCHEDULED
  RESCHEDULED --> ASSIGNED
  RESCHEDULED --> CANCELLED
```

Field agents may set only the delivery-execution statuses: `PICKED_UP`, `IN_TRANSIT`, `OUT_FOR_DELIVERY`, `DELIVERED`, and `FAILED`, and only for orders assigned to them. Administrators may set any state with the explicit `override: true` flag if a legitimate operational exception requires it.

### Immutable tracking design

Every status update is written in the same database transaction as a new `StatusHistory` row. A history record stores:

- Order ID and resulting status.
- Timestamp.
- Actor user ID and role, where available.
- Optional operational note.
- Metadata marking an administrator override.

The HTTP API has no route that edits or deletes status-history records. For stronger production defense in depth, use a database role that has only `SELECT` and `INSERT` rights on the history table for the application path.

## Failed-delivery and rescheduling flow

1. The assigned agent marks an `OUT_FOR_DELIVERY` order as `FAILED` and records a reason.
2. RouteFlow writes the failed history event, stores the reason, releases/refreshes the agent's capacity, and records notification attempts.
3. The customer sees the failure on the tracking screen and submits a future `requestedFor` date.
4. The API creates a `RescheduleRequest`, increments `attemptNumber`, clears the prior agent link, and appends `RESCHEDULED` to the immutable timeline.
5. The assignment engine runs again with method `REASSIGNMENT`.
6. The newly assigned rider and `ASSIGNED` state become distinct audit events.

This preserves every delivery attempt while supporting a clean new attempt for the customer.

## Notifications

RouteFlow calls the notification service for newly created orders, assignments, every status change, and post-reschedule assignment.

For each customer update it creates two database records:

- **Email** through Resend when `RESEND_API_KEY` is configured.
- **SMS** through Twilio when all Twilio variables and a customer phone number are configured.

Notification states are `QUEUED`, `SENT`, `FAILED`, or `SKIPPED`.

- Missing provider credentials result in auditable `SKIPPED` rows, not a broken delivery workflow.
- A provider exception changes only the notification record to `FAILED`; it never rolls back a status change.
- A production enhancement can run a worker that safely retries queued/failed notifications by record ID.

### Enable Resend email

1. Create a Resend account and an API key.
2. Verify a sending domain, or use the provider's permitted test sender during development.
3. Set `RESEND_API_KEY` and `EMAIL_FROM` in the API environment.

### Enable Twilio SMS

1. Create a Twilio account and obtain an SMS-capable sender number.
2. Set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_FROM_NUMBER` in the API environment.
3. On trial accounts, verify recipient numbers as required by Twilio.

## Data model

```mermaid
erDiagram
  USER ||--o| AGENT_PROFILE : "may have"
  USER ||--o{ ORDER : "places"
  USER ||--o{ ORDER : "creates"
  USER ||--o{ STATUS_HISTORY : "acts on"
  USER ||--o{ NOTIFICATION : "receives"
  ZONE ||--o{ AREA : "contains"
  ZONE ||--o{ RATE_CARD : "pickup/drop"
  AGENT_PROFILE }o--o{ ZONE : "covers via AgentZone"
  AGENT_PROFILE ||--o{ ORDER : "assigned to"
  ORDER }o--|| RATE_CARD : "priced by"
  ORDER ||--o{ STATUS_HISTORY : "has"
  ORDER ||--o{ ASSIGNMENT_EVENT : "has"
  ORDER ||--o{ RESCHEDULE_REQUEST : "has"
```

| Model | Responsibility |
| --- | --- |
| `User` | Identity, credentials, role, contact information |
| `AgentProfile` | Availability, last location, capacity, and zone coverage |
| `Zone` | Operational zone and optional geographic centroid |
| `Area` | Postal-prefix-to-zone mapping used for deterministic routing |
| `RateCard` | Directional B2B/B2C rate rule with bands, effective dates, and COD surcharge |
| `Order` | Shipment, addresses, price evidence, lifecycle state, assignment, and attempts |
| `StatusHistory` | Append-only lifecycle timeline and actor audit trail |
| `AssignmentEvent` | Manual/automatic/re-assignment decision record and score |
| `RescheduleRequest` | Customer's failed-delivery reattempt request |
| `Notification` | Email/SMS payload, provider result, and failure information |
| `AgentZone` | Many-to-many delivery-agent coverage configuration |

The authoritative schema is [apps/api/prisma/schema.prisma](apps/api/prisma/schema.prisma). Key indexes support order listing by status/zone, agent workload, customer history, and chronological timeline retrieval.

## REST API

The full OpenAPI 3.0 contract is available at [docs/openapi.yaml](docs/openapi.yaml). All routes below are relative to:

```text
http://localhost:4000/api/v1
```

Except for registration and login, send:

```http
Authorization: Bearer <jwt>
Content-Type: application/json
```

### Endpoint summary

| Area | Method | Endpoint | Roles |
| --- | --- | --- | --- |
| Health | `GET` | `/health` | Public; outside `/api/v1` |
| Auth | `POST` | `/auth/register` | Public; creates customer |
| Auth | `POST` | `/auth/login` | Public |
| Auth | `GET` | `/auth/me` | Any authenticated role |
| Quote | `POST` | `/orders/quote` | Any authenticated role |
| Orders | `POST` | `/orders` | Customer or admin |
| Orders | `GET` | `/orders` | Scoped by role |
| Orders | `GET` | `/orders/:id` | Order customer, assigned agent, or admin |
| Assignment | `POST` | `/orders/:id/assign` | Admin |
| Assignment | `POST` | `/orders/:id/auto-assign` | Admin |
| Lifecycle | `PATCH` | `/orders/:id/status` | Assigned agent or admin |
| Reschedule | `POST` | `/orders/:id/reschedule` | Order customer |
| Admin | `GET` | `/admin/overview` | Admin |
| Admin | `GET/POST/PATCH` | `/admin/zones` and `/admin/zones/:id` | Admin |
| Admin | `GET/POST/PATCH` | `/admin/areas` and `/admin/areas/:id` | Admin |
| Admin | `GET/POST/PATCH` | `/admin/rate-cards` and `/admin/rate-cards/:id` | Admin |
| Admin | `GET/POST/PATCH` | `/admin/agents`, `/admin/agents/:id` | Admin |
| Admin | `GET` | `/admin/customers` | Admin |
| Agent | `GET` | `/agents/me` | Agent |
| Agent | `PATCH` | `/agents/me/location` | Agent |

### Register a customer

```bash
curl -X POST http://localhost:4000/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Aisha Khan",
    "email": "aisha@example.com",
    "phone": "+919876543210",
    "password": "ChangeThisPassword123!"
  }'
```

### Log in

```bash
curl -X POST http://localhost:4000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "customer@routeflow.test",
    "password": "Demo@12345"
  }'
```

The response includes `user` and `token`. Store the token only in a secure client context for real deployments.

### Request a delivery quote

```bash
curl -X POST http://localhost:4000/api/v1/orders/quote \
  -H "Authorization: Bearer <jwt>" \
  -H "Content-Type: application/json" \
  -d '{
    "pickupAddress": {
      "line1": "12 North Avenue",
      "city": "Mumbai",
      "state": "Maharashtra",
      "postalCode": "400012",
      "contactName": "Pickup Contact",
      "contactPhone": "+919876543210"
    },
    "dropAddress": {
      "line1": "8 South Street",
      "city": "Mumbai",
      "state": "Maharashtra",
      "postalCode": "400001",
      "contactName": "Drop Contact",
      "contactPhone": "+919876543211"
    },
    "package": {
      "lengthCm": 30,
      "breadthCm": 20,
      "heightCm": 15,
      "actualWeightKg": 2
    },
    "orderType": "B2C",
    "paymentType": "COD"
  }'
```

### Confirm a shipment and request auto-assignment

Use the same quote body, then add `autoAssign`. An administrator may additionally include the target `customerId` to create on a customer's behalf.

```bash
curl -X POST http://localhost:4000/api/v1/orders \
  -H "Authorization: Bearer <jwt>" \
  -H "Content-Type: application/json" \
  -d '{
    "pickupAddress": { "line1": "12 North Avenue", "city": "Mumbai", "state": "Maharashtra", "postalCode": "400012", "contactName": "Pickup Contact", "contactPhone": "+919876543210" },
    "dropAddress": { "line1": "8 South Street", "city": "Mumbai", "state": "Maharashtra", "postalCode": "400001", "contactName": "Drop Contact", "contactPhone": "+919876543211" },
    "package": { "lengthCm": 30, "breadthCm": 20, "heightCm": 15, "actualWeightKg": 2 },
    "orderType": "B2C",
    "paymentType": "COD",
    "autoAssign": true
  }'
```

### Update delivery status

An agent performs valid next transitions on their own assigned order. An admin can include `"override": true` for an audited exception.

```bash
curl -X PATCH http://localhost:4000/api/v1/orders/<order-id>/status \
  -H "Authorization: Bearer <jwt>" \
  -H "Content-Type: application/json" \
  -d '{
    "status": "OUT_FOR_DELIVERY",
    "note": "Courier is heading to the destination"
  }'
```

### Record a failed delivery

```bash
curl -X PATCH http://localhost:4000/api/v1/orders/<order-id>/status \
  -H "Authorization: Bearer <agent-jwt>" \
  -H "Content-Type: application/json" \
  -d '{
    "status": "FAILED",
    "note": "Recipient requested a new delivery date"
  }'
```

### Reschedule a failed delivery

```bash
curl -X POST http://localhost:4000/api/v1/orders/<order-id>/reschedule \
  -H "Authorization: Bearer <customer-jwt>" \
  -H "Content-Type: application/json" \
  -d '{
    "requestedFor": "2027-01-15T10:00:00.000Z",
    "note": "Please attempt delivery after 10 AM"
  }'
```

### Sync agent location

```bash
curl -X PATCH http://localhost:4000/api/v1/agents/me/location \
  -H "Authorization: Bearer <agent-jwt>" \
  -H "Content-Type: application/json" \
  -d '{
    "latitude": 19.0896,
    "longitude": 72.8656,
    "availability": "AVAILABLE"
  }'
```

### API responses and validation

- Invalid request input returns a validation error before it reaches business logic.
- A missing postal mapping or matching rate card returns HTTP `422`.
- Invalid lifecycle transitions and unavailable assignment candidates return HTTP `409`.
- Unauthorized access returns HTTP `401`; authenticated but disallowed actions return HTTP `403`.
- The API uses a consistent JSON error handler for unexpected failures.

## Security and authorization

| Concern | Implementation |
| --- | --- |
| Password storage | `bcryptjs` with a work factor of 12 |
| Authentication | Signed JWT returned from registration/login |
| Role control | `CUSTOMER`, `AGENT`, and `ADMIN` guards at route level |
| Order access | Customers see their own orders; agents see assigned work; admins see all orders |
| Input safety | Zod schemas validate type, bounds, and required fields |
| HTTP hardening | Helmet security headers and CORS origin configuration |
| Pricing integrity | Quote is calculated again on confirmation; client totals are never trusted |
| Auditability | Status and assignment changes produce historical records |
| Secret management | `.env` files are ignored by Git; use platform secret settings in deployment |

Before a public production release, also consider refresh-token rotation, rate limiting, password-reset flows, structured audit-log export, a database user with least privilege, secrets rotation, a background notification retry worker, and observability/alerting.

## Testing and verification

Run automated tests:

```bash
npm run test
```

The included pricing test verifies volumetric-vs-actual weight selection and COD surcharge application.

Build both TypeScript workspaces:

```bash
npm run build
```

Generate the Prisma client after schema changes:

```bash
npm run db:generate
```

### Suggested end-to-end smoke test

1. Run `npm run db:seed` and start the app.
2. Sign in as customer and quote a B2C COD shipment from postal code `400012` to `400001`.
3. Confirm with auto-assignment. Verify that an `ASSIGNED` event appears and Ravi Rider is selected.
4. Sign in as agent, optionally share location, and progress the order through `PICKED_UP`, `IN_TRANSIT`, and `OUT_FOR_DELIVERY`.
5. Mark it `FAILED` with a reason. Verify that the customer view exposes rescheduling and that notification rows exist in MySQL.
6. Sign in as the customer, reschedule for a future date, and verify the incremented attempt plus re-assignment event.
7. Sign in as admin and confirm filters, tracking history, rate cards, and agent capacity data.

## Deployment

The repository includes [render.yaml](render.yaml), which defines:

- A Docker-based Render web service for the Express API.
- A Render static site for the Vite frontend.

Because this application uses MySQL, provide a managed external MySQL-compatible database. A practical free/demo stack is **Render** for the API and static site plus **TiDB Cloud Starter** for a MySQL-compatible managed database. Render free services can sleep after inactivity, so expect a cold start for demo workloads.

### Deploy with Render

1. Push this repository to GitHub. Confirm that `.env` files were not committed.
2. Create a managed MySQL-compatible database and obtain its connection string. TiDB Cloud Starter is one option; ensure its connection options match Prisma/MySQL requirements.
3. In Render, choose **New +** -> **Blueprint** and select the repository. Render detects `render.yaml`.
4. Configure API environment variables:
   - `DATABASE_URL`: production database URL.
   - `JWT_SECRET`: use Render's generated value or enter a strong secret.
   - `WEB_ORIGIN`: the final Render static-site URL, with no trailing slash.
   - Optional: `RESEND_API_KEY`, `EMAIL_FROM`, and Twilio values.
5. Configure static-site build variable:
   - `VITE_API_URL=https://<your-api-service>.onrender.com/api/v1`
6. Deploy the API first, then deploy/rebuild the static site after `VITE_API_URL` is correct.
7. Visit `<api-url>/health`, then test registration, login, quote, order creation, and a status update from the deployed site.

### Production notes

- The current container command runs `prisma db push` on startup. For production change control, introduce reviewed Prisma migration files and use `prisma migrate deploy` instead.
- Set `WEB_ORIGIN` to the exact frontend URL; the API intentionally permits only that CORS origin.
- Use a dedicated MySQL application account instead of root.
- Use hosted provider secret settings rather than committed files.
- Configure a verified `EMAIL_FROM` before expecting external email delivery.
- Keep notification credentials and MySQL URLs private; rotate them if accidentally exposed.

## Troubleshooting

### `npm` is blocked in PowerShell

Run the commands with `npm.cmd`:

```powershell
npm.cmd install
npm.cmd run dev
```

### Prisma cannot connect to MySQL

- Confirm MySQL is running and listening on the host/port in `DATABASE_URL`.
- Confirm the `routeflow` database exists.
- Verify username/password and URL-encode special password characters.
- For Docker, run `docker compose ps` and wait until the MySQL health check is healthy.
- Run `npm run db:generate` again after changing the Prisma provider or dependencies.

### The quote returns `No active service area covers postal code ...`

Create an active `Area` whose `postalCodePrefix` matches the beginning of the submitted postal code, and ensure its parent zone is active.

### The quote returns `No active ... rate card matches ...`

Create an active rate card for the exact pickup-zone/drop-zone direction, order type, current date, and chargeable-weight band. Remember that B2B and B2C are independent cards.

### Auto-assignment reports no eligible agent

Verify that at least one agent is:

- `AVAILABLE` rather than `BUSY` or `OFFLINE`.
- Covered for the order pickup zone.
- Below the configured `maxActiveOrders` limit.

### The web app cannot call the API

- Confirm `VITE_API_URL` ends with `/api/v1`.
- Confirm the backend is running and `GET /health` succeeds.
- Set API `WEB_ORIGIN` to the exact web-app URL.
- Restart/rebuild Vite after changing `apps/web/.env`, because Vite replaces environment values at build time.

### Email/SMS is marked skipped

This is expected in local demo mode without provider credentials. Configure the relevant Resend or Twilio environment variables to send real notifications. Check the `Notification` table for the saved reason.

## Project documentation

- [OpenAPI contract](docs/openapi.yaml)
- [System design write-up](docs/system-design.md) - rate calculation, zone detection, auto-assignment, and failed delivery flow in under 800 words
- [Prisma database schema](apps/api/prisma/schema.prisma)
- [Render deployment blueprint](render.yaml)
- [API environment template](apps/api/.env.example)
- [Frontend environment template](apps/web/.env.example)

## License

This project is provided as a delivery-management platform implementation and portfolio/evaluation submission. Add a license file that matches your intended reuse policy before making the repository public.

