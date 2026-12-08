# Permission matrix (R03)

Deny by default: every endpoint needs a signed-in user unless it is marked **public**. Endpoints with `@Roles(...)` allow only the listed roles. **IT Admin passes every check.** Not permitted → `403`; not signed in → `401`.

IT Admin can assign the four P5 roles: `STUDENT` (default), `LOAN_DESK`, `SAFETY_OFFICER` and `IT_ADMIN`. Existing Finance Officers can acknowledge fine payments under R12.

| Endpoint              | Public | Student | Loan Desk | Safety Officer | Finance Officer | IT Admin |
| --------------------- | :----: | :-----: | :-------: | :------------: | :-------------: | :------: |
| `POST /auth/register` |   ✔    |    ✔    |     ✔     |       ✔        |        ✔        |    ✔     |
| `POST /auth/login`    |   ✔    |    ✔    |     ✔     |       ✔        |        ✔        |    ✔     |
| `GET /auth/me`        |        |    ✔    |     ✔     |       ✔        |        ✔        |    ✔     |

Keep this table current: add a row whenever you add an endpoint.

## Items

| Endpoint                                                                               | Public | Student | Loan Desk | Safety Officer | Finance Officer | IT Admin |
| -------------------------------------------------------------------------------------- | :----: | :-----: | :-------: | :------------: | :-------------: | :------: |
| `GET /items`, `GET /items/categories`, `GET /items/:id`, `GET /items/:id/stream` (SSE) |   ✔    |    ✔    |     ✔     |       ✔        |        ✔        |    ✔     |
| ↳ `gpsLat` / `gpsLng` fields in those responses                                        |        |         |           |       ✔        |                 |    ✔     |

## Loans

| Endpoint                                                                                     | Public | Student | Loan Desk | Safety Officer | Finance Officer | IT Admin |
| -------------------------------------------------------------------------------------------- | :----: | :-----: | :-------: | :------------: | :-------------: | :------: |
| `POST /loans/checkout`, `POST /loans/:id/return`, `GET /loans?status=&borrowerUniversityId=` |        |         |     ✔     |                |                 |    ✔     |

## Users

| Endpoint                                            | Public | Student | Loan Desk | Safety Officer | Finance Officer | IT Admin |
| --------------------------------------------------- | :----: | :-----: | :-------: | :------------: | :-------------: | :------: |
| `GET /users?universityId=`, `PATCH /users/:id/role` |        |         |           |                |                 |    ✔     |

Only staff accounts can be assigned an elevated role. The API checks the account's current role on each authenticated request. Refresh the page after a role change to update the navigation.

## Fines (F4)

| Endpoint                                                           | Public | Student | Loan Desk | Safety Officer | Finance Officer | IT Admin |
| ------------------------------------------------------------------ | :----: | :-----: | :-------: | :------------: | :-------------: | :------: |
| `GET /fines/mine`                                                  |        |    ✔    |     ✔     |       ✔        |        ✔        |    ✔     |
| `GET /fines?borrowerId=&borrowerUniversityId=&status=unpaid\|paid` |        |         |     ✔     |                |        ✔        |    ✔     |
| `POST /fines/:id/pay`                                              |        |         |           |                |        ✔        |    ✔     |

A borrower with any fine that has no payment recorded is blocked from new borrow requests (`FinesService.assertCanRequest`, used by `POST /requests`).

## Notifications

| Endpoint                                                                                                                               | Public | Student | Loan Desk | Safety Officer | Finance Officer | IT Admin |
| -------------------------------------------------------------------------------------------------------------------------------------- | :----: | :-----: | :-------: | :------------: | :-------------: | :------: |
| `GET /notifications`, `GET /notifications/unread-count`, `POST /notifications/:id/read`, `POST /notifications/read-all`, `GET /outbox` |        |    ✔    |     ✔     |       ✔        |        ✔        |    ✔     |

Each user sees and marks only their own notifications and emails; someone else's notification id returns `404`.

## Demo clock (disabled when `NODE_ENV=production`, returns 404 there)

| Endpoint                                                   | Public | Student | Loan Desk | Safety Officer | Finance Officer | IT Admin |
| ---------------------------------------------------------- | :----: | :-----: | :-------: | :------------: | :-------------: | :------: |
| `GET /demo/clock`                                          |   ✔    |    ✔    |     ✔     |       ✔        |        ✔        |    ✔     |
| `POST /demo/advance-time {hours}`, `POST /demo/reset-time` |        |    ✔    |     ✔     |       ✔        |        ✔        |    ✔     |

## Safety (F5)

| Endpoint                                               | Public | Student | Loan Desk | Safety Officer | Finance Officer | IT Admin |
| ------------------------------------------------------ | :----: | :-----: | :-------: | :------------: | :-------------: | :------: |
| `POST /safety-trainings {universityId, itemId}`        |        |         |           |       ✔        |                 |    ✔     |
| `GET /safety-trainings?universityId=&itemId=`          |        |         |           |       ✔        |                 |    ✔     |
| `GET /safety-trainings/lookup?universityId=`           |        |         |           |       ✔        |                 |    ✔     |

Training is recorded per item. A student must have a recorded safety training for an item requiring a safety briefing before requesting or checking it out (R15, SRS 5.2/5.5). Non-safety roles receive `403`.

## Borrow Requests (F3)

| Endpoint                                      | Public | Student | Loan Desk | Safety Officer | Finance Officer | IT Admin |
| --------------------------------------------- | :----: | :-----: | :-------: | :------------: | :-------------: | :------: |
| `POST /requests {itemId, startDate, endDate}` |        |    ✔    |     ✔     |       ✔        |        ✔        |    ✔     |
| `GET /requests/mine`                          |        |    ✔    |     ✔     |       ✔        |        ✔        |    ✔     |
| `GET /requests?status=`                       |        |         |     ✔     |                |                 |    ✔     |
| `POST /requests/:id/approve`                  |        |         |     ✔     |                |                 |    ✔     |
| `POST /requests/:id/deny {reason}`            |        |         |     ✔     |                |                 |    ✔     |
