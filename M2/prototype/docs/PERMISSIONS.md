# Permission matrix (R03)

Deny by default: every endpoint needs a signed-in user unless it is marked **public**. Endpoints with `@Roles(...)` allow only the listed roles. **IT Admin passes every check.** Not permitted → `403`; not signed in → `401`.

IT Admin can assign the four P5 roles: `STUDENT` (default), `LOAN_DESK`, `FINANCE_OFFICER` and `IT_ADMIN`. The Safety Officer role was removed in Milestone 2. Finance Officers record fine payments (R19) and manage costs and reports (F6).

| Endpoint              | Public | Student | Loan Desk | Finance Officer | IT Admin |
| --------------------- | :----: | :-----: | :-------: | :-------------: | :------: |
| `POST /auth/register` |   ✔    |    ✔    |     ✔     |        ✔        |    ✔     |
| `POST /auth/login`    |   ✔    |    ✔    |     ✔     |        ✔        |    ✔     |
| `GET /auth/me`        |        |    ✔    |     ✔     |        ✔        |    ✔     |

Keep this table current: add a row whenever you add an endpoint.

## Items

| Endpoint                                                                               | Public | Student | Loan Desk | Finance Officer | IT Admin |
| -------------------------------------------------------------------------------------- | :----: | :-----: | :-------: | :-------------: | :------: |
| `GET /items`, `GET /items/categories`, `GET /items/:id`, `GET /items/:id/stream` (SSE) |   ✔    |    ✔    |     ✔     |        ✔        |    ✔     |
| ↳ `gpsLat` / `gpsLng` fields in those responses                                        |        |         |           |                 |    ✔     |
| ↳ `purchaseCostEgp` / `purchaseDate` / `replacementCostEgp` fields (R16)               |        |         |           |        ✔        |    ✔     |
| `PATCH /items/:id/costs {purchaseCostEgp?, purchaseDate?, replacementCostEgp?}` (R16)  |        |         |           |        ✔        |    ✔     |

## Loans

| Endpoint                                                                                     | Public | Student | Loan Desk | Finance Officer | IT Admin |
| -------------------------------------------------------------------------------------------- | :----: | :-----: | :-------: | :-------------: | :------: |
| `POST /loans/checkout`, `POST /loans/:id/return`, `GET /loans?status=&borrowerUniversityId=` |        |         |     ✔     |                 |    ✔     |

## Users

| Endpoint                                            | Public | Student | Loan Desk | Finance Officer | IT Admin |
| --------------------------------------------------- | :----: | :-----: | :-------: | :-------------: | :------: |
| `GET /users?universityId=`, `PATCH /users/:id/role` |        |         |           |                 |    ✔     |

Only staff accounts can be assigned an elevated role. The API checks the account's current role on each authenticated request. Refresh the page after a role change to update the navigation.

## Fines (F4)

| Endpoint                                                                               | Public | Student | Loan Desk | Finance Officer | IT Admin |
| -------------------------------------------------------------------------------------- | :----: | :-----: | :-------: | :-------------: | :------: |
| `GET /fines/mine`                                                                      |        |    ✔    |     ✔     |        ✔        |    ✔     |
| `GET /fines?borrowerId=&borrowerUniversityId=&status=unpaid\|paid`                     |        |         |     ✔     |        ✔        |    ✔     |
| `POST /fines/:id/pay {amountEgp, paidAt}` (R19: full amount only; R20 lifts the block) |        |         |           |        ✔        |    ✔     |
| `GET /fines/payments?from=&to=` (R17 report)                                           |        |         |           |        ✔        |    ✔     |
| `GET /fines/payments/export?from=&to=` (R18 CSV)                                       |        |         |           |        ✔        |    ✔     |

A borrower with any fine that has no payment recorded is blocked from new borrow requests (`FinesService.assertCanRequest`, used by `POST /requests`) until every outstanding fine is paid in full.

## Notifications

| Endpoint                                                                                                                               | Public | Student | Loan Desk | Finance Officer | IT Admin |
| -------------------------------------------------------------------------------------------------------------------------------------- | :----: | :-----: | :-------: | :-------------: | :------: |
| `GET /notifications`, `GET /notifications/unread-count`, `POST /notifications/:id/read`, `POST /notifications/read-all`, `GET /outbox` |        |    ✔    |     ✔     |        ✔        |    ✔     |

Each user sees and marks only their own notifications and emails; someone else's notification id returns `404`.

## Demo clock (disabled when `NODE_ENV=production`, returns 404 there)

| Endpoint                                                   | Public | Student | Loan Desk | Finance Officer | IT Admin |
| ---------------------------------------------------------- | :----: | :-----: | :-------: | :-------------: | :------: |
| `GET /demo/clock`                                          |   ✔    |    ✔    |     ✔     |        ✔        |    ✔     |
| `POST /demo/advance-time {hours}`, `POST /demo/reset-time` |        |    ✔    |     ✔     |        ✔        |    ✔     |

## Borrow Requests (F3)

| Endpoint                                      | Public | Student | Loan Desk | Finance Officer | IT Admin |
| --------------------------------------------- | :----: | :-----: | :-------: | :-------------: | :------: |
| `POST /requests {itemId, startDate, endDate}` |        |    ✔    |     ✔     |        ✔        |    ✔     |
| `GET /requests/mine`                          |        |    ✔    |     ✔     |        ✔        |    ✔     |
| `GET /requests?status=`                       |        |         |     ✔     |                 |    ✔     |
| `POST /requests/:id/approve`                  |        |         |     ✔     |                 |    ✔     |
| `POST /requests/:id/deny {reason}`            |        |         |     ✔     |                 |    ✔     |
