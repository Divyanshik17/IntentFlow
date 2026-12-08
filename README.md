# IntentFlow OS
### WebIntentOS — Intent-Based Web Navigation

**Challenge:** SNH-WD-05 | Web Development  
**Participant:** Divyanshi Kushwaha, MCA, NIT Patna

IntentFlow OS converts a user's natural-language objective into a permission-aware workflow, executes real application actions, verifies the resulting state, and records an audit trail. Rather than returning a text-only chatbot answer, it queries a SQLite database, produces real CSV files, updates support tickets, and displays the resulting data.

## Quick start

Requirements: **Node.js 22.13+ (Node 24 recommended)** and npm. No external packages, accounts, or API keys are needed.

```bash
npm start
```

Open **http://localhost:3000**. The application creates and seeds `data/intentflow.sqlite` automatically.

```bash
npm test
```

## Demo for the jury

| Intent | Role | Expected outcome |
|---|---|---|
| Compare Atlas, Nova and Pulse | Viewer | Selected products appear in a comparison table |
| Find why payments failed last month | Viewer | Matching payments and reasons appear |
| Export last month's failed payments | Analyst | Actual persisted CSV report is generated |
| Export last month's failed payments | Viewer | Workflow denied before execution |
| Resolve ticket T-101 | Admin | Ticket status changes in SQLite and the support view |
| Compare Atlas | Any | Clarification asks for another product |

Select a demo role in the sidebar. Enter the command, click **Generate plan**, review the steps, then click **Execute workflow**. Open **Action history** to see recorded actions. To show recovery, use the export command with the analyst role and check **Simulate direct API failure** before executing. The planner excludes the failed direct-query action and finds an alternative path through the payment-page and filter actions.

The seeded transactions are relative to the current month. A result with zero matching records is valid.

## Architecture

```mermaid
flowchart TD
  A[Browser intent studio] --> B[REST endpoint]
  B --> C[Intent parser]
  C --> D{Required details present?}
  D -- No --> A
  D -- Yes --> E[BFS action-graph planner]
  E --> F[Role permission validation]
  F --> G[Executor]
  G --> H[(SQLite application state)]
  H --> I[Postcondition verification]
  I -- Failure --> J[Safe recovery or error]
  J --> E
  I -- Success --> K[Verified result and CSV]
  G --> L[(Audit log)]
  K --> A
```

The action registry in `src/engine.js` declares each action's prerequisites, resulting state, allowed goals and required capability. Breadth-first search finds the minimum number of available actions for the supported goal and current role. Failed direct queries are excluded from the graph during the recovery demonstration. A plan is bound to its creating session, expires in five minutes, and can be executed only once.

## Technology stack

| Layer | Implementation |
|---|---|
| Frontend | HTML5, CSS3, vanilla JavaScript (responsive dashboard) |
| Backend | Node.js native HTTP server |
| Database | SQLite via node:sqlite |
| Intent interpretation | Deterministic keyword/entity/date extraction, clarification |
| Planner | Breadth-first graph search over registered actions |
| Authentication | Temporary demo bearer session |
| Authorization | Server-side role/capability validation |
| API | Same-origin JSON REST and CSV download |
| Deployment | Node-compatible host or Docker; persistent data directory |
| Tests | Node test runner, API integration tests |
| CI | GitHub Actions |

**Important:** role selection is intentionally a demo mechanism, not production authentication. Do not use real payment/customer data or publicly expose sensitive operations. For production, replace demo login with SSO/credentials, enforce per-user tenancy and ownership, rate-limit requests, and use HTTPS. The deterministic parser covers the four demonstrated goals; it is not a general-purpose LLM or arbitrary website automation agent. The recovery switch deliberately simulates a timeout and demonstrates replanning rather than causing a real outage.

## REST endpoints

All API requests except login require the `Authorization: Bearer <token>` header.

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /api/login | Start a demo session with a role |
| POST | /api/plan | Parse intent and generate an authorized plan |
| POST | /api/execute | Execute a plan by ID, verify, and log |
| GET | /api/state | Return live application records and role audit |
| GET | /api/reports/:id | Download a role-owned CSV |

## Repository structure

```
IntentFlow-OS/
  public/             Responsive browser interface
  src/engine.js       Intent parser, action registry, graph planner
  src/db.js           SQLite schema and seed data
  src/server.js       REST API, sessions, execution and audit
  test/engine.test.js Unit and integration tests
  .github/workflows/  GitHub CI
  Dockerfile          Container build
  README.md           Setup and jury walkthrough
```

## Push to GitHub

Create a new empty repository named `IntentFlow-OS` on GitHub (do not initialize a README). From the extracted project directory:

```bash
git init
git add .
git commit -m "Initial commit: IntentFlow OS"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/IntentFlow-OS.git
git push -u origin main
```

Replace YOUR_USERNAME with your GitHub username. If there is already a remote repository, use its URL instead.

## Optional deployment

```bash
docker build -t intentflow-os .
docker run --rm -p 3000:3000 -v intentflow-data:/app/data intentflow-os
```

A Node-compatible hosting service can run `npm start`; set `PORT` if required and attach persistent storage for the `data/` directory. This project is not yet deployed to a public URL.

## Impact and limitations

Expected impact: reduce repetitive navigation, improve traceability and avoid unauthorized actions. No measured business time savings are claimed. Automated tests cover the supported demo workflows, permissions, state verification, recovery, and audit logging.

This source package was prepared after the stated SNH'26 build phase. Confirm organizer eligibility before submitting it as hackathon work.
