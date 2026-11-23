# Features

- F1: Authentication & Identity
- F2: Item Tracking
- F3: Inventory Management
- F4: Overdue Handling
- F5: Safety Compliance

---

# Requirements

- **R01 (C)**- The system allows sign-ups only with an ID of a type listed in P1 | **F1**
- **R02 (FR)**- The system records the university ID of a signed-in user on every reservation and borrow request | **F1**
- **R03 (NFR)**- The system denies any and every attempt to use a function that is not permitted to it as per P5 | **F1**
- **R04 (FR)**- The system lets IT Admins assign a role from P5 to each signed up staff-ID, defaulting to a student otherwise | **F1**
- **R05 (FR)**- The system lets Loan Desk workers record an item check-out and return against the borrower's university ID, and update the item's status | - **F2**
- **R06 (FR)**- The system shows every user the status of an item listed in P2 | **F2**
- **R07 (FR)**- The system shows if an item requires safety briefing on the item's detail page | **F2**
- **R08 (FR)**- The system lets a borrower request an available item for a period not exceeding the item's maximum borrow period | **F3**
- **R09 (NFR)**- The system updates an item's details page in at most 5 seconds of a check-out or return being processed | **F3**
- **R10 (FR)**- The system lets Loan Desk workers approve or deny a borrow request and notifies the user of the decision | **F3**
- **R11 (FR)**- The system sends reminder to borrowers at each offset mentioned in P3 before the return deadline | **F4**
- **R12 (FR)**- The system marks unreturned items past deadlines as overdue and blocks the borrower from new requests until a fine payment is recorded | **F4**
- **R13 (FR)**- The system calculates each overdue fine using the timetable in P4 | **F4**
- **R14 (FR)**- The system lets Safety Officers record a user's completed safety training | **F5**
- **R15 (FR)**- THe system rejects a borrow request if an item requires safety briefing, but the user has no recorded safety training | **F5**

## Bonus / Backlog

- F6 - Financial Reporting

- B01- The system lets staff import items from a .csv / .xlsx file in the defined template and reject any invalid rows. | F2
- B02- The system lets a lecturer reserve a quantity of items for a lecture date, with priority over other requests of the same date | F3
- B03- The system tracks if each item can be taken home, or exclusive to makerspace as input by the Loan Desk workers| F2
- B04- The system allows budget owners and finance staff to generate a report of inventory costs and fines collected between selected dates | F6
- B05- The system lets budget owners and finance staff to record fine payments as an amount, a currency, and a date for an overdue borrower. | F6

# Appendix (Tables):

| ID | Parameter | Value |
| --- | --- | --- |
| P1 | Allowed ID types | Student ID, staff ID |
| P2 | Item statuses | Available, borrowed, reserved |
| P3 | Reminder offsets | 4 days and 12 hours before the return deadline |
| P4 | Fine timetable | 100 EGP for the first late day, plus 50 EGP for each additional late day |
| P5 | Roles | Student (default), Loan-Desk Worker, Safety Officer, IT-Admin |

## Permissions:

| Role | Notes |
| --- | --- |
| Student | Default role |
| Loan-Desk Worker | A student assistant |
| Lecturer | Finance Officer |
| Safety Officer | The only role that can see an item's GPS location |
| IT Admin | All permissions |
