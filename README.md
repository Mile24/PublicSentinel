# PublicSentinel Technical Documentation

Last updated: February 22, 2026

This document explains PublicSentinel from basics to advanced internals and reflects the current implementation in this repository.

## 1. Product Overview

PublicSentinel is a full-stack civic reporting and enforcement workflow platform.

Core personas:
- `citizen`: submits reports and tracks outcomes.
- `authority`: reviews reports, creates operational tasks, and executes enforcement workflows.
- `admin`: governance role with full authority powers plus account/routing/department management.

Implemented capabilities:
- JWT authentication and role-based access control.
- Citizen report submission with media upload and geolocation.
- Deterministic AI stub processing (classification + duplicate checks).
- Authority review statuses (`pending`, `accepted`, `rejected`, `more_info`).
- Reporter trust/reward updates on decision outcomes.
- Fine liability model (liable offender, not reporter).
- Manual collection workflow with proof validation.
- Department-aware task routing and assignment.
- Authority specialization and workload-aware auto assignment.
- Admin governance for authorities, departments, routing rules, and account visibility.
- Automated backend/frontend tests.

## 2. Architecture and Repository Layout

Top-level:
- `backend/`: Express + MongoDB API.
- `frontend/`: React + Vite SPA.
- `Colour.txt`: design token source.
- `Logo.png`: brand asset.

Backend key folders:
- `backend/src/models/`: Mongoose schemas (`User`, `Report`, `Reward`, `Fine`, `Department`, `RoutingRule`, `CaseTask`, `CaseEvent`).
- `backend/src/controllers/`: route handlers and business rules.
- `backend/src/routes/`: API route groups.
- `backend/src/services/`: assignment engine, task orchestration, event logging, AI service.
- `backend/src/middleware/`: auth, role checks, upload handling.
- `backend/src/seed/`: baseline and core seed scripts.
- `backend/tests/`: integration tests.

Frontend key folders:
- `frontend/src/app/components/`: role dashboards and panels.
- `frontend/src/app/contexts/`: auth state.
- `frontend/src/app/types/`: shared domain types.
- `frontend/src/app/utils/`: API client.
- `frontend/src/styles/`: theme tokens and global styles.

## 3. Quick Start

### 3.1 Backend
```powershell
cd backend
npm install
npm run seed:users
npm run seed:core
npm run dev
```

### 3.2 Frontend
```powershell
cd frontend
npm install
npm run dev
```

## 4. Environment Variables

Use `backend/.env.example` as template.

Required:
- `PORT`
- `MONGO_URI`
- `JWT_SECRET`
- `JWT_EXPIRES`

Optional seed credentials:
- `SEED_ADMIN_PASSWORD`
- `SEED_AUTHORITY_PASSWORD`
- `SEED_CITIZEN_PASSWORD`

Notes:
- Seed scripts explicitly load `backend/.env`.
- Backend startup and seed scripts fail fast if `MONGO_URI` is missing.

## 5. Domain Model (MongoDB)

## 5.1 User (`backend/src/models/User.js`)
Fields:
- identity: `name`, `email`, `password`
- role: `citizen | authority | admin`
- status: `isActive`, `lastLoginAt`
- reporter metrics: `trustScore`, `rewardPoints`, `badges`
- authority profile (for authority users):
  - `departmentId`
  - `specializations`: `investigation | manual_collection | field_verification`
  - `capacityLimit`
  - `isAssignable`

## 5.2 Report (`backend/src/models/Report.js`)
Fields:
- ownership: `userId`
- evidence: `mediaURL`, `description`
- location: `lat`, `lng`
- classification: `violationType`
- review state: `status`, `authorityComment`, `reviewedBy`, `reviewedAt`
- AI metadata: provider, confidence, summary, duplicate linkage

Status contract (authoritative):
- `pending`
- `accepted`
- `rejected`
- `more_info`

## 5.3 Reward (`backend/src/models/Reward.js`)
Event-style reward records:
- `type`: `points | badge`
- `value`
- `description`
- linked `userId`, optional `reportId`

## 5.4 Fine (`backend/src/models/Fine.js`)
Liability-centered fine model:
- `reportId` (unique per report)
- `liablePartyType`: `platform_user | external_offender`
- `liableUserId` (nullable)
- `offenderReference`: hashed/masked identifier payload
- monetary: `amount`, `currency`
- lifecycle status:
  - `draft`
  - `pending`
  - `paid`
  - `waived`
  - `cancelled`
  - `overdue`
- collection:
  - `collectionMode`: `online | manual`
  - `collectionTaskId` (optional `CaseTask` link)
  - `paymentEvidence[]`

## 5.5 Department (`backend/src/models/Department.js`)
- `name`, `code`, `slaHours`, `active`, `routingRules[]`

## 5.6 RoutingRule (`backend/src/models/RoutingRule.js`)
Controls task routing:
- `taskType`
- `violationType` (`*` wildcard supported)
- `departmentId`
- `priority`
- `active`

## 5.7 CaseTask (`backend/src/models/CaseTask.js`)
Operational work unit for investigation/manual collection:
- `caseId` (currently points to `Report`; report acts as case entity)
- `fineId` (optional)
- `taskType`
- `status`: `open | in_progress | waiting_external | completed | cancelled`
- `priority`: `low | medium | high | critical`
- `assignedTo`, `assignedDepartmentId`
- `dueAt`, `externalRef`, `closureNote`
- `checkpoints[]`, `proofAttachments[]`, `metadata`

## 5.8 CaseEvent (`backend/src/models/CaseEvent.js`)
Immutable audit trail for report/task/fine actions:
- `caseId`, optional `taskId`, optional `fineId`
- `eventType`, `message`, `actorId`, `payload`

## 6. Role and Permission Model

`citizen`:
- register/login/me
- submit report
- view own reports, rewards, leaderboard, and liable fines
- pay eligible online fines

`authority`:
- all authority report review APIs
- department/my task queues
- case task creation and updates
- manual collection initiation/proof validation

`admin`:
- all authority capabilities
- full account visibility
- create/update authority accounts
- create/update departments
- create/update routing rules

## 7. API Surface

Base URL: `/api`

## 7.1 Auth
- `POST /auth/register`
- `POST /auth/login`
- `GET /auth/me`

## 7.2 Reports
- `POST /reports` (multipart with `media`)
- `GET /reports/my-reports`

## 7.3 Authority
- `GET /authority/reports/priority`
- `GET /authority/analytics/heatmap`
- `GET /authority/reports`
- `GET /authority/reports/:reportId/history`
- `GET /authority/reports/:reportId`
- `PUT /authority/reports/:reportId/status`
- `GET /authority/users/:userId/trust-score`
- `GET /authority/tasks/my`
- `GET /authority/tasks/department/:departmentId`

## 7.4 Admin
- `GET /admin/accounts`
- `GET /admin/authorities`
- `POST /admin/authorities`
- `PATCH /admin/authorities/:id`
- `GET /admin/routing-rules`
- `POST /admin/routing-rules`
- `GET /admin/departments`
- `POST /admin/departments`
- `PATCH /admin/departments/:id`

## 7.5 Case Tasks
- `POST /cases/:caseId/tasks`
- `GET /cases/:caseId/tasks`
- `PATCH /tasks/:taskId/status`
- `PATCH /tasks/:taskId/reassign`
- `POST /tasks/:taskId/proof`

## 7.6 Fines
- `GET /fines/my-fines`
- `POST /fines/:fineId/pay`
- `POST /fines/:fineId/manual-collect`
- `POST /fines/:fineId/validate-payment-proof`

## 7.7 Departments (read-only shared endpoint)
- `GET /departments`

## 7.8 Rewards
- `GET /rewards/my-rewards`
- `GET /rewards/leaderboard`

## 7.9 AI
- `GET /ai/providers`
- `POST /ai/classify-report`
- `POST /ai/check-duplicate`
- `POST /ai/process-report`

## 7.10 Trust Utility
- `POST /trust/update`

## 8. Core Workflow Logic

## 8.1 Report Submission
1. Citizen submits description, coordinates, media.
2. Backend validates payload and file constraints.
3. Duplicate check runs via AI service.
4. Report saved in `pending`.
5. Deterministic AI processing enriches violation metadata.
6. `CaseEvent` entry created (`REPORT_SUBMITTED`).

## 8.2 Authority Decision
1. Authority sets report status (`accepted`, `rejected`, `more_info`).
2. Reporter trust/reward effects are applied.
3. On `accepted`, fine is ensured for liable party:
   - `liableUserId` provided -> `platform_user` fine (`pending` by default).
   - no `liableUserId` -> `external_offender` fine (`draft` by default).
4. Status reversions from accepted cancel open fine states.
5. Decision is logged as `REPORT_STATUS_UPDATED`.

## 8.3 Task Creation and Assignment
Task creation (`createCaseTask`) behavior:
1. Determine department via routing rules (exact violation match, then wildcard).
2. If manual assignee provided, validate specialization + department eligibility.
3. Else auto-select lowest active workload authority under capacity.
4. Compute SLA-based due date from department.
5. Create task checkpoint and `TASK_CREATED` event.

## 8.4 Manual Collection
1. Authority starts manual collection from fine endpoint.
2. System creates/links `manual_collection` task and updates fine mode.
3. Collection officers attach proof/checkpoints.
4. Authority/admin validates proof:
   - evidence appended to `paymentEvidence`
   - optionally marks fine `paid`
   - collection task auto-completes when validated paid
5. Events logged for each key transition.

## 8.5 Online Fine Payment
Allowed only when:
- requester is the fine `liableUserId`
- fine is `pending` or `overdue`
- `collectionMode` is not `manual`

On success:
- `status = paid`
- deterministic transaction reference generated
- `FINE_PAID_ONLINE` event logged

## 9. Assignment Engine Internals

Relevant files:
- `backend/src/services/assignmentService.js`
- `backend/src/services/taskService.js`

Key behavior:
- Rule sorting prefers exact `violationType` over wildcard.
- Within same match quality, lower numeric `priority` wins.
- Eligible assignees filtered by:
  - role `authority`
  - active, assignable
  - matching department
  - specialization compatibility
  - open task count below capacity
- Selection strategy: least open active tasks, then oldest account as tie-break.

## 10. Frontend Architecture and UX

Role-based app entry (`frontend/src/app/App.tsx`):
- unauthenticated -> `LoginPage`
- authenticated admin -> `AdminDashboard`
- authenticated authority -> `AuthorityDashboard`
- authenticated citizen -> `CitizenDashboard`

UI behavior:
- Admin dashboard: authority accounts, departments, routing rules, performance, account listing.
- Authority dashboard:
  - report review tab
  - investigation queue
  - manual collection queue
  - my assigned tasks
- Citizen dashboard: reports, rewards, fines, analytics.

Branding/styling:
- `Logo.png` and `PublicSentinel` branding used in headers/login.
- palette tokens from `Colour.txt`.
- liquid/glass visual treatment in global CSS.

## 11. Seed System

`npm run seed:users`:
- creates baseline admin/authority/citizen.
- creates default `TRAFFIC` department.
- authority seeded with department + specialization profile.

`npm run seed:core`:
- ensures default departments/routing rules.
- seeds baseline users and one known offender account.
- seeds one accepted report + reward + offender-linked fine.

## 12. Automated Testing

Backend stack:
- `vitest`
- `supertest`
- `mongodb-memory-server`

Backend tests:
- `backend/tests/auth-and-report.test.js`
- `backend/tests/authority-and-fines.test.js`
- `backend/tests/admin-and-tasks.test.js`

Frontend stack:
- `vitest`
- `@testing-library/react`
- `jsdom`

Frontend tests:
- `frontend/src/app/__tests__/domain.test.ts`
- `frontend/src/app/__tests__/login-page.test.tsx`
- `frontend/src/app/__tests__/analytics-panel.test.tsx`

Run tests:
```powershell
cd backend
npm test

cd ../frontend
npm test
```

## 13. Useful Commands

Backend:
```powershell
cd backend
npm run dev
npm run seed:users
npm run seed:core
npm test
```

Frontend:
```powershell
cd frontend
npm run dev
npm run build
npm test
```

## 14. Troubleshooting

- `MONGO_URI is not configured`:
  - verify `backend/.env` exists and contains `MONGO_URI`.
- `401/403` on protected routes:
  - verify `Authorization: Bearer <token>`, role permissions, and account `isActive`.
- no task assignment:
  - verify department exists, routing rules active, and eligible authorities have matching specializations.
- manual collection validation fails:
  - ensure fine `collectionMode` is `manual` and proof `url` is provided.
- route not found:
  - check `/api` prefix and exact endpoint path.

## 15. Extension Points

- Add new task types:
  - update `backend/src/constants/workflow.js`
  - update model enums and assignment specialization mapping.
- Add advanced offender identity policies:
  - extend `offenderReference` schema and validation.
- Add richer analytics:
  - aggregate over `CaseTask`, `CaseEvent`, `Fine`, and `Report`.
- Replace AI stubs:
  - swap provider logic in `backend/src/ai/providers` and `backend/src/services/aiService.js`.

## 16. Glossary

- `RBAC`: role-based access control.
- `SLA`: service-level target duration (used for task due dates).
- `CaseTask`: actionable unit for investigation/collection linked to a report-case.
- `RoutingRule`: declarative mapping from task context to department destination.
- `CaseEvent`: append-only audit log of workflow actions.
- `Deterministic Stub`: predictable mock AI behavior without randomness.
