# Permission matrix (R03)

Deny by default: every endpoint needs a signed-in user unless it is marked **public**. Endpoints with `@Roles(...)` allow only the listed roles. **IT Admin passes every check.** Not permitted → `403`; not signed in → `401`.

Roles (P5 + team decision): `STUDENT` (default), `LOAN_DESK`, `SAFETY_OFFICER`, `FINANCE_OFFICER`, `IT_ADMIN`.

| Endpoint              | Public | Student | Loan Desk | Safety Officer | Finance Officer | IT Admin |
| --------------------- | :----: | :-----: | :-------: | :------------: | :-------------: | :------: |
| `POST /auth/register` |   ✔    |    ✔    |     ✔     |       ✔        |        ✔        |    ✔     |
| `POST /auth/login`    |   ✔    |    ✔    |     ✔     |       ✔        |        ✔        |    ✔     |
| `GET /auth/me`        |        |    ✔    |     ✔     |       ✔        |        ✔        |    ✔     |

Keep this table current: add a row whenever you add an endpoint.

## How to use (for every member)

```ts
import { CurrentUser, Public, Roles } from '../auth/decorators';
import { AuthUser } from '../auth/auth.service';
import { Role } from '../database/enums';

@Roles(Role.LOAN_DESK)               // only Loan Desk (+ IT Admin)
@Post(':id/approve')
approve(@CurrentUser() user: AuthUser) { /* user.id, user.universityId (R02), user.role */ }

@Public()                             // no sign-in needed; user may still be set if a token is sent
@Get()
list(@CurrentUser() user?: AuthUser) {}
```

## Items

| Endpoint                                                                               | Public | Student | Loan Desk | Safety Officer | Finance Officer | IT Admin |
| -------------------------------------------------------------------------------------- | :----: | :-----: | :-------: | :------------: | :-------------: | :------: |
| `GET /items`, `GET /items/categories`, `GET /items/:id`, `GET /items/:id/stream` (SSE) |   ✔    |    ✔    |     ✔     |       ✔        |        ✔        |    ✔     |
| ↳ `gpsLat` / `gpsLng` fields in those responses                                        |        |         |           |       ✔        |                 |    ✔     |
| `POST /items`, `PATCH /items/:id`                                                      |        |         |     ✔     |                |                 |    ✔     |

## Loans

| Endpoint                                                                                     | Public | Student | Loan Desk | Safety Officer | Finance Officer | IT Admin |
| -------------------------------------------------------------------------------------------- | :----: | :-----: | :-------: | :------------: | :-------------: | :------: |
| `POST /loans/checkout`, `POST /loans/:id/return`, `GET /loans?status=&borrowerUniversityId=` |        |         |     ✔     |                |                 |    ✔     |

## Users

| Endpoint                                            | Public | Student | Loan Desk | Safety Officer | Finance Officer | IT Admin |
| --------------------------------------------------- | :----: | :-----: | :-------: | :------------: | :-------------: | :------: |
| `GET /users?universityId=`, `PATCH /users/:id/role` |        |         |           |                |                 |    ✔     |

Elevated roles (`LOAN_DESK`, `SAFETY_OFFICER`, `FINANCE_OFFICER`, `IT_ADMIN`) can only be given to `STAFF_ID` accounts. A new role takes effect at the user's next login.

## Fines (F4)

| Endpoint                                                           | Public | Student | Loan Desk | Safety Officer | Finance Officer | IT Admin |
| ------------------------------------------------------------------ | :----: | :-----: | :-------: | :------------: | :-------------: | :------: |
| `GET /fines/mine`                                                  |        |    ✔    |     ✔     |       ✔        |        ✔        |    ✔     |
| `GET /fines?borrowerId=&borrowerUniversityId=&status=unpaid\|paid` |        |         |     ✔     |                |        ✔        |    ✔     |
| `POST /fines/:id/pay {amount, currency, date}`                     |        |         |           |                |        ✔        |    ✔     |

A borrower with any fine that has no payment recorded is blocked from new borrow requests (`FinesService.assertCanRequest`, used by `POST /requests`).

## Notifications (P4-02)

| Endpoint                                                                                                                               | Public | Student | Loan Desk | Safety Officer | Finance Officer | IT Admin |
| -------------------------------------------------------------------------------------------------------------------------------------- | :----: | :-----: | :-------: | :------------: | :-------------: | :------: |
| `GET /notifications`, `GET /notifications/unread-count`, `POST /notifications/:id/read`, `POST /notifications/read-all`, `GET /outbox` |        |    ✔    |     ✔     |       ✔        |        ✔        |    ✔     |

Each user sees and marks only their own notifications and emails; someone else's notification id returns `404`.

## Demo clock (disabled when `NODE_ENV=production`, returns 404 there)

| Endpoint                                                   | Public | Student | Loan Desk | Safety Officer | Finance Officer | IT Admin |
| ---------------------------------------------------------- | :----: | :-----: | :-------: | :------------: | :-------------: | :------: |
| `GET /demo/clock`                                          |   ✔    |    ✔    |     ✔     |       ✔        |        ✔        |    ✔     |
| `POST /demo/advance-time {hours}`, `POST /demo/reset-time` |        |    ✔    |     ✔     |       ✔        |        ✔        |    ✔     |

## Safety (F5, P4-03)

| Endpoint                                        | Public | Student | Loan Desk | Safety Officer | Finance Officer | IT Admin |
| ----------------------------------------------- | :----: | :-----: | :-------: | :------------: | :-------------: | :------: |
| `POST /safety-trainings {universityId, itemId}` |        |         |           |       ✔        |                 |    ✔     |
| `GET /safety-trainings?universityId=&itemId=`   |        |         |           |       ✔        |                 |    ✔     |

Training is recorded per item. A student must have a recorded safety training for an item requiring a safety briefing before requesting it (R15). Non-safety roles receive `403`.

## Borrow Requests (F3)

| Endpoint                                              | Public | Student | Loan Desk | Safety Officer | Finance Officer | IT Admin |
| ----------------------------------------------------- | :----: | :-----: | :-------: | :------------: | :-------------: | :------: |
| `POST /requests {itemId, startDate, endDate}`         |        |    ✔    |     ✔     |       ✔        |        ✔        |    ✔     |
| `GET /requests/mine`                                  |        |    ✔    |     ✔     |       ✔        |        ✔        |    ✔     |
| `GET /requests?status=`                               |        |         |     ✔     |                |                 |    ✔     |
| `POST /requests/:id/approve`                          |        |         |     ✔     |                |                 |    ✔     |
| `POST /requests/:id/deny`                             |        |         |     ✔     |                |                 |    ✔     |
| `POST /requests/:id/cancel` (approved, not picked up) |        |         |     ✔     |                |                 |    ✔     |

## Safety (F5, P4-03)

| Endpoint                                        | Public | Student | Loan Desk | Safety Officer | Finance Officer | IT Admin |
| ----------------------------------------------- | :----: | :-----: | :-------: | :------------: | :-------------: | :------: |
| `POST /safety-trainings {universityId, itemId}` |        |         |           |       ✔        |                 |    ✔     |
| `GET /safety-trainings?universityId=&itemId=`   |        |         |           |       ✔        |                 |    ✔     |

Training is recorded per item. A student must have a recorded safety training for an item requiring a safety briefing before requesting it (R15). Non-safety roles receive `403`.

## Borrow Requests (F3)

| Endpoint                                              | Public | Student | Loan Desk | Safety Officer | Finance Officer | IT Admin |
| ----------------------------------------------------- | :----: | :-----: | :-------: | :------------: | :-------------: | :------: |
| `POST /requests {itemId, startDate, endDate}`         |        |    ✔    |     ✔     |       ✔        |        ✔        |    ✔     |
| `GET /requests/mine`                                  |        |    ✔    |     ✔     |       ✔        |        ✔        |    ✔     |
| `GET /requests?status=`                               |        |         |     ✔     |                |                 |    ✔     |
| `POST /requests/:id/approve`                          |        |         |     ✔     |                |                 |    ✔     |
| `POST /requests/:id/deny`                             |        |         |     ✔     |                |                 |    ✔     |
| `POST /requests/:id/cancel` (approved, not picked up) |        |         |     ✔     |                |                 |    ✔     |
