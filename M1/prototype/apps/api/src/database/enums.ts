export enum IdType {
  STUDENT_ID = 'STUDENT_ID',
  STAFF_ID = 'STAFF_ID',
}

export enum Role {
  STUDENT = 'STUDENT',
  LOAN_DESK = 'LOAN_DESK',
  SAFETY_OFFICER = 'SAFETY_OFFICER',
  FINANCE_OFFICER = 'FINANCE_OFFICER',
  IT_ADMIN = 'IT_ADMIN',
}

export enum ItemStatus {
  AVAILABLE = 'AVAILABLE',
  BORROWED = 'BORROWED',
  RESERVED = 'RESERVED',
}

export enum RequestStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  DENIED = 'DENIED',
  CANCELLED = 'CANCELLED',
  FULFILLED = 'FULFILLED',
}

export enum LoanStatus {
  ACTIVE = 'ACTIVE',
  RETURNED = 'RETURNED',
  OVERDUE = 'OVERDUE',
}

export enum Reminder {
  FOUR_DAYS = '4D',
  TWELVE_HOURS = '12H',
}
