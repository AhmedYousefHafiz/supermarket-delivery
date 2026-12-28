# Database schema (MongoDB / Mongoose)

All collections have `createdAt`/`updatedAt` timestamps. Indexes are created on startup by
`initializeDatabase()` (`backend/src/config/database.ts`); `autoIndex` is off.
Mobile numbers are stored in E.164 (`+20XXXXXXXXXX`) via `core/utils/phone.ts`.

| Collection | Key fields | Indexes |
| --- | --- | --- |
| `users` (employees) | email, mobile?, fullName, passwordHash, role (`admin\|manager\|sales\|delivery`), branchIds[], isActive, failedLoginAttempts, lockedUntil, lastLoginAt | unique `email`; partial unique `mobile` (strings only) |
| `customers` | code (`CUS-XXXXXXXX`), fullName, mobile, alternativeMobile?, email?, isMobileVerified, status (`active\|inactive\|blocked`) | unique `mobile`; unique `code`; partial unique `email` |
| `addresses` | customerId, label?, country, city, area, street, building?, floor?, apartment?, landmark?, location (GeoJSON Point `[lng, lat]`), isDefault | `2dsphere` `location`; `customerId`; partial unique `{customerId}` where `isDefault` (one default per customer) |
| `branches` | code (unique, upper-case), name, phone?, address{city,area,street}, location?, isActive | unique `code`; `2dsphere` `location` |
| `refreshtokens` | subjectKind (`employee\|customer`), subjectId, tokenHash (SHA-256), familyId, expiresAt, revokedAt?, replacedBy? | unique `tokenHash`; `familyId`; `{subjectId}`; TTL on `expiresAt` |
| `otpchallenges` | mobile, codeHash (HMAC-SHA256), expiresAt, attempts, lastSentAt, sendCount, sendWindowStartedAt | unique `mobile`; TTL (1h) on `sendWindowStartedAt` |
| `auditlogs` | action, actorKind/actorId, targetType/targetId, metadata (sanitised), ip, userAgent | `createdAt`; `actorId`; `{targetType,targetId}` |

Audit actions: `employee.login`, `employee.login_failed`, `employee.logout`, `customer.registered`, `customer.login`,
`customer.otp_failed`, `customer.created`, `customer.profile_updated`, `customer.status_changed`, `user.created`,
`user.updated`, `user.role_changed`, `user.activated`, `user.deactivated`, `token.reuse_detected`.
Passwords, OTPs, tokens and similar keys are stripped from metadata.

Rules: max 10 addresses per customer; the first becomes default; deleting the default promotes the latest
remaining one. Customers can only access their own record and addresses; delivery staff have no customer access.

## `orders`

| Field | Notes |
| --- | --- |
| `code` | `ORD-XXXXXX`, unique, immutable |
| `customerId` | ref `Customer` (indexed with `createdAt`) |
| `itemsText` | free text as written by the customer, 1–2000 chars |
| `address` | `{ addressId?, text, location? }` snapshot at order time |
| `status` | `pending → preparing → out_for_delivery → delivered \| cancelled` (delivered/cancelled are final) |
| `source` | `whatsapp` \| `staff` |
| `externalId` | WhatsApp message id; partial unique index makes bot retries idempotent |

Orders are not branch-scoped yet; all staff roles can read them, admin/manager/sales can change status.
Customers created by the bot have `registeredVia: 'whatsapp'`.

## `categories` and `products`

`categories`: `slug` (unique), `nameAr`, `nameEn`, `sortOrder`, `isActive`. Seeded idempotently by `npm run seed`
with the 10 categories from the Makkah Market site (legumes & spices, cheese & dairy, detergents, frozen,
juices & drinks, bread, sweets & biscuits, frozen meals, canned food, chips).

`products`: `nameAr`, `nameEn?`, `categoryId`, `price` (EGP), `compareAtPrice?` (above `price` = on offer),
`unit?`, `imageUrl?`, `isActive`. Customers only see active items; admin/manager/sales manage them
(`/api/v1/catalog/*`). Orders still use free text; linking order lines to products is a later step.

### Stock and order lines

- `products.stock` (integer, default 0) is the units on hand. Seeded site products start at 100.
- App orders store structured `items` (`productId`, `nameAr`, `unit`, `price`, `quantity` snapshots) alongside the generated `itemsText`.
  Placing an order deducts stock atomically per product (409 if short); cancelling restores it. WhatsApp orders are free text and do not touch stock.
- A category can only be deleted when empty, and a product only when no order references it (deactivate it instead).
