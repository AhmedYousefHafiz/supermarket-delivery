import { randomBytes } from 'node:crypto';
import { disconnectDatabase, initializeDatabase } from '../config/database.js';
import { env } from '../config/env.js';
import { hashPassword } from '../core/utils/crypto.js';
import { normalizeEgyptianMobile } from '../core/utils/phone.js';
import { BranchModel } from '../modules/branches/branch.model.js';
import { seedDefaultCategories } from '../modules/catalog/catalog.model.js';
import { seedSiteProducts } from '../modules/catalog/catalogSeed.js';
import { CustomerModel } from '../modules/customers/customer.model.js';
import { generateCustomerCode } from '../modules/customers/customer.repository.js';
import { UserModel } from '../modules/users/user.model.js';
import type { EmployeeRole } from '../core/auth/roles.js';

/**
 * Idempotent seed. Credentials come from the environment only:
 *   SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD (required), SEED_STAFF_PASSWORD (optional, dev only).
 * `--admin-only` (or NODE_ENV=production) creates just the branch and the admin.
 */
async function main(): Promise<void> {
  const adminEmail = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  if (!adminEmail || !adminPassword || adminPassword.length < 10) {
    throw new Error('Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD (min 10 chars)');
  }
  const adminOnly = process.argv.includes('--admin-only') || env.NODE_ENV === 'production';

  await initializeDatabase();
  try {
    const branch = await BranchModel.findOneAndUpdate(
      { code: 'MAIN' },
      {
        $setOnInsert: {
          code: 'MAIN',
          name: 'Main Branch - Nasr City',
          phone: '+20225550100',
          address: { city: 'Cairo', area: 'Nasr City', street: 'Abbas El Akkad St' },
          location: { type: 'Point', coordinates: [31.3446, 30.0626] },
          isActive: true,
        },
      },
      { upsert: true, returnDocument: 'after' },
    );
    console.log(`Branch ${branch.code} ready.`);

    await ensureUser({
      email: adminEmail,
      fullName: 'Administrator',
      role: 'admin',
      password: adminPassword,
    });

    console.log(`Catalog categories added: ${await seedDefaultCategories()}`);
    console.log(`Catalog products added: ${await seedSiteProducts()}`);

    if (adminOnly) return;

    let staffPassword = process.env.SEED_STAFF_PASSWORD;
    const generated = !staffPassword;
    staffPassword ??= `${randomBytes(9).toString('base64url')}a1`;
    const staff: { email: string; fullName: string; role: EmployeeRole; mobile: string }[] = [
      {
        email: 'manager@supermarket.local',
        fullName: 'Mona Manager',
        role: 'manager',
        mobile: '01000000011',
      },
      {
        email: 'sales@supermarket.local',
        fullName: 'Sami Sales',
        role: 'sales',
        mobile: '01000000012',
      },
      {
        email: 'delivery@supermarket.local',
        fullName: 'Dina Delivery',
        role: 'delivery',
        mobile: '01000000013',
      },
    ];
    for (const member of staff) {
      await ensureUser({ ...member, password: staffPassword, branchIds: [branch._id.toString()] });
    }
    if (generated) {
      console.log(
        `Generated staff password (shown once, set SEED_STAFF_PASSWORD to choose): ${staffPassword}`,
      );
    }

    const customers = [
      { mobile: '01012345001', fullName: 'Ahmed Samir' },
      { mobile: '01112345002', fullName: 'Fatma Nabil' },
      { mobile: '01212345003', fullName: 'Youssef Adel' },
    ];
    for (const c of customers) {
      const mobile = normalizeEgyptianMobile(c.mobile)!;
      await CustomerModel.updateOne(
        { mobile },
        {
          $setOnInsert: {
            mobile,
            code: generateCustomerCode(),
            fullName: c.fullName,
            isMobileVerified: true,
            status: 'active',
            registeredVia: 'employee',
          },
        },
        { upsert: true },
      );
    }
    console.log(`Customers ready: ${customers.length}`);
  } finally {
    await disconnectDatabase();
  }
}

async function ensureUser(input: {
  email: string;
  fullName: string;
  role: EmployeeRole;
  password: string;
  mobile?: string;
  branchIds?: string[];
}): Promise<void> {
  if (await UserModel.exists({ email: input.email })) {
    console.log(`User ${input.email} already exists, skipped.`);
    return;
  }
  await UserModel.create({
    email: input.email,
    fullName: input.fullName,
    role: input.role,
    mobile: input.mobile ? (normalizeEgyptianMobile(input.mobile) ?? undefined) : undefined,
    branchIds: input.branchIds ?? [],
    passwordHash: await hashPassword(input.password),
    isActive: true,
  });
  console.log(`User ${input.email} (${input.role}) created.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
