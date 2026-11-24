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

## Demo clock (disabled when `NODE_ENV=production`, returns 404 there)

| Endpoint                                                   | Public | Student | Loan Desk | Safety Officer | Finance Officer | IT Admin |
| ---------------------------------------------------------- | :----: | :-----: | :-------: | :------------: | :-------------: | :------: |
| `GET /demo/clock`                                          |   ✔    |    ✔    |     ✔     |       ✔        |        ✔        |    ✔     |
| `POST /demo/advance-time {hours}`, `POST /demo/reset-time` |        |    ✔    |     ✔     |       ✔        |        ✔        |    ✔     |
