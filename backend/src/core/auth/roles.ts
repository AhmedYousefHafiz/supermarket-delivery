export const EMPLOYEE_ROLES = ['admin', 'manager', 'sales', 'delivery'] as const;
export type EmployeeRole = (typeof EMPLOYEE_ROLES)[number];

export const USER_ROLES = [...EMPLOYEE_ROLES, 'customer'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export type PrincipalKind = 'employee' | 'customer';

/** Staff who work with customer records (delivery staff get no direct customer access yet). */
export const CUSTOMER_STAFF_ROLES: EmployeeRole[] = ['admin', 'manager', 'sales'];
