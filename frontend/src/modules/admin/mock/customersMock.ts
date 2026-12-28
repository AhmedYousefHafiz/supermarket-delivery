import { delay } from '../../../shared/types';
import type { Customer, CustomerInput, CustomerPage, CustomerUpdate } from '../api/customersApi';

let customers: Customer[] = [
  {
    id: 'c1',
    code: 'CUS-DEMO0001',
    fullName: 'Mona Hassan',
    mobile: '+201012345678',
    status: 'active',
  },
  {
    id: 'c2',
    code: 'CUS-DEMO0002',
    fullName: 'Omar Khaled',
    mobile: '+201112345678',
    status: 'active',
  },
];

export async function searchMockCustomers(
  q: string,
  page: number,
  size: number,
): Promise<CustomerPage> {
  await delay();
  const term = q.trim().toLowerCase();
  const matches = customers.filter(
    (c) => !term || c.fullName.toLowerCase().includes(term) || c.mobile.includes(term),
  );
  return {
    items: matches.slice((page - 1) * size, page * size),
    total: matches.length,
    totalPages: Math.max(1, Math.ceil(matches.length / size)),
  };
}

export async function createMockCustomer(input: CustomerInput): Promise<Customer> {
  await delay();
  const customer: Customer = {
    ...input,
    id: `c${Date.now()}`,
    code: `CUS-DEMO${customers.length + 1}`,
    status: 'active',
  };
  customers = [customer, ...customers];
  return customer;
}

export async function updateMockCustomer(id: string, input: CustomerUpdate): Promise<Customer> {
  await delay();
  const current = customers.find((c) => c.id === id);
  if (!current) throw new Error('Customer not found');
  const { email, alternativeMobile, ...rest } = input;
  const updated: Customer = {
    ...current,
    ...rest,
    email: email === undefined ? current.email : (email ?? undefined),
    alternativeMobile:
      alternativeMobile === undefined
        ? current.alternativeMobile
        : (alternativeMobile ?? undefined),
  };
  customers = customers.map((c) => (c.id === id ? updated : c));
  return updated;
}
