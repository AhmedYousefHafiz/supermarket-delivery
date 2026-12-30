const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const json = (schema: object) => ({ 'application/json': { schema } });
const errorResponse = (description: string) => ({
  description,
  content: json(ref('ErrorResponse')),
});
const ok = (description: string, data: object, paginated = false) => ({
  description,
  content: json({
    type: 'object',
    properties: {
      success: { type: 'boolean', example: true },
      data,
      ...(paginated ? { meta: ref('PaginationMeta') } : {}),
    },
  }),
});
const body = (schema: object) => ({ required: true, content: json(schema) });
const bearer = [{ bearerAuth: [] }];
const idParam = (name: string) => ({
  name,
  in: 'path',
  required: true,
  schema: { type: 'string', pattern: '^[a-f\\d]{24}$' },
});
const pageParams = [
  { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1, default: 1 } },
  {
    name: 'limit',
    in: 'query',
    schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
  },
];
const query = (name: string, schema: object = { type: 'string' }) => ({
  name,
  in: 'query',
  schema,
});
const common = { '401': errorResponse('Not authenticated'), '403': errorResponse('Forbidden') };
const list = (name: string) => ({ type: 'array', items: ref(name) });

/** Hand-maintained OpenAPI 3 document; add a path entry whenever a module exposes a route. */
export const openApiDocument = {
  openapi: '3.0.3',
  info: {
    title: 'Supermarket Delivery API',
    version: '0.2.0',
    description:
      'REST API for the Supermarket Delivery Management System. Employees log in with email/mobile + password; customers with an SMS OTP. Access tokens are short-lived JWTs; refresh tokens are opaque and rotated on every use.',
  },
  servers: [{ url: '/api/v1' }],
  tags: [
    { name: 'Health' },
    { name: 'Auth' },
    { name: 'Users', description: 'Employee accounts (admin; managers within their branches)' },
    { name: 'Customers' },
    { name: 'Addresses' },
    { name: 'Branches' },
    { name: 'Offers', description: 'Best-offer banners on the customer screen' },
  ],
  paths: {
    '/health': {
      get: {
        tags: ['Health'],
        summary: 'Service health check',
        responses: {
          '200': ok('Service and database are healthy', ref('Health')),
          '503': { description: 'Service is degraded (database unavailable)' },
        },
      },
    },
    '/auth/employee/login': {
      post: {
        tags: ['Auth'],
        summary: 'Employee login with email or mobile number',
        requestBody: body(ref('EmployeeLoginRequest')),
        responses: {
          '200': ok('Tokens and profile', ref('AuthSession')),
          '401': errorResponse('Invalid credentials (also inactive or locked accounts)'),
          '422': errorResponse('Validation error'),
        },
      },
    },
    '/auth/customer/send-otp': {
      post: {
        tags: ['Auth'],
        summary: 'Send a login/registration OTP by SMS',
        requestBody: body(ref('SendOtpRequest')),
        responses: {
          '200': ok('OTP dispatched (identical response for unknown numbers)', {
            type: 'object',
            properties: {
              expiresInSeconds: { type: 'integer' },
              resendAfterSeconds: { type: 'integer' },
            },
          }),
          '422': errorResponse('Invalid mobile number'),
          '429': errorResponse('OTP_RESEND_COOLDOWN or OTP_SEND_LIMIT (see Retry-After)'),
        },
      },
    },
    '/auth/config': {
      get: {
        tags: ['Auth'],
        summary: 'Public sign-in settings (whether customers need an SMS code)',
        responses: { '200': ok('Settings', { type: 'object' }) },
      },
    },
    '/auth/customer/login': {
      post: {
        tags: ['Auth'],
        summary: 'Customer sign-in with mobile only; 403 unless CUSTOMER_OTP_REQUIRED=false',
        requestBody: body({
          type: 'object',
          required: ['mobile'],
          properties: { mobile: { type: 'string' }, fullName: { type: 'string' } },
        }),
        responses: {
          '200': ok('Session', { type: 'object' }),
          '403': errorResponse('Disabled or inactive account'),
          '422': errorResponse('FULL_NAME_REQUIRED for a new number'),
        },
      },
    },
    '/auth/customer/verify-otp': {
      post: {
        tags: ['Auth'],
        summary: 'Verify an OTP; registers the customer on first success',
        requestBody: body(ref('VerifyOtpRequest')),
        responses: {
          '200': ok('Tokens and profile', ref('AuthSession')),
          '400': errorResponse('OTP_INVALID or OTP_EXPIRED'),
          '422': errorResponse('Validation error or FULL_NAME_REQUIRED for new customers'),
          '429': errorResponse('OTP_ATTEMPTS_EXCEEDED'),
        },
      },
    },
    '/auth/refresh': {
      post: {
        tags: ['Auth'],
        summary: 'Rotate the refresh token and obtain a new access token',
        description:
          'Re-presenting an already-used refresh token revokes the whole session family.',
        requestBody: body(ref('RefreshRequest')),
        responses: {
          '200': ok('New token pair', ref('AuthTokens')),
          '401': errorResponse('Invalid, expired or revoked token'),
        },
      },
    },
    '/auth/logout': {
      post: {
        tags: ['Auth'],
        summary: 'Revoke the session of the supplied refresh token',
        requestBody: body(ref('RefreshRequest')),
        responses: {
          '200': ok('Logged out (idempotent)', {
            type: 'object',
            properties: { loggedOut: { type: 'boolean' } },
          }),
          '422': errorResponse('Validation error'),
        },
      },
    },
    '/auth/me': {
      get: {
        tags: ['Auth'],
        summary: 'Current authenticated principal',
        security: bearer,
        responses: {
          '200': ok('Profile', { type: 'object' }),
          '401': errorResponse('Not authenticated'),
        },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Auth'],
        deprecated: true,
        summary: 'Legacy Phase 1 login (email + password); use /auth/employee/login',
        requestBody: body({
          type: 'object',
          required: ['email', 'password'],
          properties: { email: { type: 'string' }, password: { type: 'string' } },
        }),
        responses: {
          '200': ok('Tokens and legacy user shape', { type: 'object' }),
          '401': errorResponse('Invalid credentials'),
        },
      },
    },
    '/users': {
      post: {
        tags: ['Users'],
        summary: 'Create an employee (admin; manager only sales/delivery in own branches)',
        security: bearer,
        requestBody: body(ref('CreateUserRequest')),
        responses: {
          '201': ok('Created', ref('User')),
          '409': errorResponse('Duplicate email/mobile'),
          '422': errorResponse('Validation error'),
          ...common,
        },
      },
      get: {
        tags: ['Users'],
        summary: 'List employees (managers see only their branches)',
        security: bearer,
        parameters: [
          ...pageParams,
          query('role', { type: 'string', enum: ['admin', 'manager', 'sales', 'delivery'] }),
          query('isActive', { type: 'boolean' }),
          query('branchId'),
          query('q'),
        ],
        responses: { '200': ok('Page of users', list('User'), true), ...common },
      },
    },
    '/users/{id}': {
      parameters: [idParam('id')],
      get: {
        tags: ['Users'],
        summary: 'Get an employee',
        security: bearer,
        responses: {
          '200': ok('User', ref('User')),
          '404': errorResponse('Not found or out of scope'),
          ...common,
        },
      },
      patch: {
        tags: ['Users'],
        summary: 'Update an employee (role/branch changes are admin only)',
        security: bearer,
        requestBody: body(ref('UpdateUserRequest')),
        responses: {
          '200': ok('Updated', ref('User')),
          '404': errorResponse('Not found'),
          '422': errorResponse('Validation error'),
          ...common,
        },
      },
    },
    '/users/{id}/status': {
      parameters: [idParam('id')],
      patch: {
        tags: ['Users'],
        summary: 'Activate or deactivate an employee (revokes sessions on deactivation)',
        security: bearer,
        requestBody: body({
          type: 'object',
          required: ['isActive'],
          properties: { isActive: { type: 'boolean' } },
        }),
        responses: {
          '200': ok('Updated', ref('User')),
          '404': errorResponse('Not found'),
          ...common,
        },
      },
    },
    '/orders/{id}/assignment': {
      patch: {
        tags: ['Orders'],
        summary: 'Assign an order to a delivery person, or null to unassign (admin, manager)',
        security: bearer,
        parameters: [idParam('id')],
        responses: { '200': ok('Updated order', { type: 'object' }), ...common },
      },
    },
    '/orders/overview': {
      get: {
        tags: ['Orders'],
        summary:
          'Dashboard figures: today KPIs, last 7 days, low stock, recent orders (admin, manager)',
        security: bearer,
        responses: { '200': ok('Overview', { type: 'object' }), ...common },
      },
    },
    '/catalog/images': {
      post: {
        tags: ['Catalog'],
        summary:
          'Upload a product image (admin, manager, sales); raw PNG/JPEG/WebP body up to 2 MB',
        security: bearer,
        requestBody: {
          required: true,
          content: { 'image/png': { schema: { type: 'string', format: 'binary' } } },
        },
        responses: {
          '201': ok('Stored; use the returned url as imageUrl', { type: 'object' }),
          '422': errorResponse('Not a PNG/JPEG/WebP image'),
          ...common,
        },
      },
    },
    '/catalog/images/{file}': {
      get: {
        tags: ['Catalog'],
        summary: 'Fetch an uploaded image (public)',
        parameters: [idParam('file')],
        responses: { '200': { description: 'Image bytes' }, '404': errorResponse('Not found') },
      },
    },
    '/offers': {
      get: {
        tags: ['Offers'],
        summary: 'Best-offer banners (customers see active, unexpired ones only)',
        security: bearer,
        responses: { '200': ok('Offers', list('Offer')), ...common },
      },
      post: {
        tags: ['Offers'],
        summary: 'Create a best-offer banner (admin, manager, sales)',
        security: bearer,
        requestBody: body(ref('Offer')),
        responses: { '201': ok('Created', ref('Offer')), ...common },
      },
    },
    '/offers/{id}': {
      patch: {
        tags: ['Offers'],
        summary: 'Update a best-offer banner (null clears optional fields)',
        security: bearer,
        parameters: [idParam('id')],
        requestBody: body(ref('Offer')),
        responses: {
          '200': ok('Updated', ref('Offer')),
          '404': errorResponse('Not found'),
          ...common,
        },
      },
      delete: {
        tags: ['Offers'],
        summary: 'Delete a best-offer banner (admin, manager, sales)',
        security: bearer,
        parameters: [idParam('id')],
        responses: {
          '204': { description: 'Deleted' },
          '404': errorResponse('Not found'),
          ...common,
        },
      },
    },
    '/catalog/categories': {
      get: {
        tags: ['Catalog'],
        summary: 'List categories (customers see active ones only)',
        security: bearer,
        responses: { '200': ok('Categories', list('Category')), ...common },
      },
      post: {
        tags: ['Catalog'],
        summary: 'Create a category (admin, manager, sales)',
        security: bearer,
        requestBody: body(ref('Category')),
        responses: {
          '201': ok('Created', ref('Category')),
          '409': errorResponse('Duplicate slug'),
          ...common,
        },
      },
    },
    '/catalog/categories/{id}': {
      delete: {
        tags: ['Catalog'],
        summary: 'Delete an empty category (admin, manager, sales)',
        security: bearer,
        parameters: [idParam('id')],
        responses: {
          '204': { description: 'Deleted' },
          '409': errorResponse('Category still has products'),
          ...common,
        },
      },
      patch: {
        tags: ['Catalog'],
        summary: 'Update a category (admin, manager, sales)',
        security: bearer,
        parameters: [idParam('id')],
        requestBody: body(ref('Category')),
        responses: { '200': ok('Updated', ref('Category')), ...common },
      },
    },
    '/catalog/products': {
      get: {
        tags: ['Catalog'],
        summary: 'List products (customers see active ones only)',
        security: bearer,
        parameters: [
          ...pageParams,
          query('q'),
          query('categoryId'),
          query('offers', { type: 'boolean' }),
          query('isActive', { type: 'boolean' }),
        ],
        responses: { '200': ok('Page of products', list('Product'), true), ...common },
      },
      post: {
        tags: ['Catalog'],
        summary: 'Create a product (admin, manager, sales)',
        security: bearer,
        requestBody: body(ref('Product')),
        responses: {
          '201': ok('Created', ref('Product')),
          '422': errorResponse('Validation error'),
          ...common,
        },
      },
    },
    '/catalog/products/{id}': {
      delete: {
        tags: ['Catalog'],
        summary: 'Delete a product that is in no order (admin, manager, sales)',
        security: bearer,
        parameters: [idParam('id')],
        responses: {
          '204': { description: 'Deleted' },
          '409': errorResponse('Product is in existing orders'),
          ...common,
        },
      },
      get: {
        tags: ['Catalog'],
        summary: 'Get a product',
        security: bearer,
        parameters: [idParam('id')],
        responses: {
          '200': ok('Product', ref('Product')),
          '404': errorResponse('Not found'),
          ...common,
        },
      },
      patch: {
        tags: ['Catalog'],
        summary: 'Update a product; null clears optional fields (admin, manager, sales)',
        security: bearer,
        parameters: [idParam('id')],
        requestBody: body(ref('Product')),
        responses: { '200': ok('Updated', ref('Product')), ...common },
      },
    },
    '/orders': {
      post: {
        tags: ['Orders'],
        summary:
          'Customer checkout: prices are set server-side and stock is deducted (409 if short)',
        security: bearer,
        requestBody: body({
          type: 'object',
          required: ['items'],
          properties: {
            items: {
              type: 'array',
              items: {
                type: 'object',
                required: ['productId', 'quantity'],
                properties: {
                  productId: { type: 'string' },
                  quantity: { type: 'integer', minimum: 1, maximum: 99 },
                },
              },
            },
            addressId: { type: 'string', description: "One of the customer's own addresses" },
            addressText: { type: 'string', description: 'Used when no addressId is given' },
          },
        }),
        responses: { '201': ok('Order created', ref('Order')), ...common },
      },
      get: {
        tags: ['Orders'],
        summary: 'List orders (admin, manager, sales, delivery)',
        security: bearer,
        parameters: [
          ...pageParams,
          query('q'),
          query('status', {
            type: 'string',
            enum: ['pending', 'preparing', 'out_for_delivery', 'delivered', 'cancelled'],
          }),
        ],
        responses: { '200': ok('Page of orders', list('Order'), true), ...common },
      },
    },
    '/orders/staff': {
      post: {
        tags: ['Orders'],
        summary: 'Place an order on behalf of any customer (admin, manager)',
        security: bearer,
        requestBody: body({
          type: 'object',
          required: ['customerId', 'items'],
          properties: {
            customerId: { type: 'string' },
            items: {
              type: 'array',
              items: {
                type: 'object',
                required: ['productId', 'quantity'],
                properties: {
                  productId: { type: 'string' },
                  quantity: { type: 'integer', minimum: 1, maximum: 99 },
                },
              },
            },
            addressId: { type: 'string', description: "One of the customer's saved addresses" },
            addressText: { type: 'string' },
          },
        }),
        responses: { '201': ok('Order created', ref('Order')), ...common },
      },
    },
    '/orders/mine': {
      get: {
        tags: ['Orders'],
        summary: "The signed-in customer's 10 most recent orders",
        security: bearer,
        responses: { '200': ok('Orders', list('Order')), ...common },
      },
    },
    '/orders/{id}': {
      patch: {
        tags: ['Orders'],
        summary:
          'Edit an open order: replace its items (stock is re-reserved) and/or address (admin, manager)',
        security: bearer,
        parameters: [idParam('id')],
        requestBody: body({
          type: 'object',
          properties: {
            items: {
              type: 'array',
              items: {
                type: 'object',
                required: ['productId', 'quantity'],
                properties: {
                  productId: { type: 'string' },
                  quantity: { type: 'integer', minimum: 1, maximum: 99 },
                },
              },
            },
            addressId: { type: 'string' },
            addressText: { type: 'string' },
          },
        }),
        responses: {
          '200': ok('Order', ref('Order')),
          '400': errorResponse('Order is delivered or cancelled'),
          '409': errorResponse('Not enough stock'),
          ...common,
        },
      },
      get: {
        tags: ['Orders'],
        summary: 'Get an order',
        security: bearer,
        parameters: [idParam('id')],
        responses: {
          '200': ok('Order', ref('Order')),
          '404': errorResponse('Not found'),
          ...common,
        },
      },
    },
    '/orders/{id}/status': {
      patch: {
        tags: ['Orders'],
        summary: 'Change order status (admin, manager, sales; delivered/cancelled are final)',
        security: bearer,
        parameters: [idParam('id')],
        requestBody: body({
          type: 'object',
          required: ['status'],
          properties: {
            status: {
              type: 'string',
              enum: ['pending', 'preparing', 'out_for_delivery', 'delivered', 'cancelled'],
            },
          },
        }),
        responses: {
          '200': ok('Updated', ref('Order')),
          '400': errorResponse('Order is already final'),
          '404': errorResponse('Not found'),
          ...common,
        },
      },
    },
    '/bot/lookup': {
      post: {
        tags: ['Bot'],
        summary: 'WhatsApp bot: find a customer and saved addresses by mobile (x-bot-key)',
        requestBody: body({
          type: 'object',
          required: ['mobile'],
          properties: { mobile: { type: 'string' } },
        }),
        responses: {
          '200': ok('Customer (or null) and addresses', { type: 'object' }),
          '401': errorResponse('Bad bot key'),
          '503': errorResponse('Bot disabled'),
        },
      },
    },
    '/bot/orders': {
      post: {
        tags: ['Bot'],
        summary:
          'WhatsApp bot: create an order for the customer owning the mobile (registers new customers; idempotent on messageId)',
        requestBody: body({
          type: 'object',
          required: ['mobile', 'itemsText', 'messageId'],
          properties: {
            mobile: { type: 'string' },
            profileName: { type: 'string' },
            itemsText: { type: 'string' },
            addressId: { type: 'string' },
            addressText: { type: 'string' },
            messageId: { type: 'string' },
          },
        }),
        responses: {
          '201': ok('Created', { type: 'object' }),
          '200': ok('Already created for this messageId', { type: 'object' }),
          '403': errorResponse('Customer blocked/inactive'),
          '404': errorResponse('Address not found'),
          '422': errorResponse('Validation error'),
          '401': errorResponse('Bad bot key'),
        },
      },
    },
    '/customers': {
      post: {
        tags: ['Customers'],
        summary: 'Create a customer (admin, manager, sales)',
        security: bearer,
        requestBody: body(ref('CreateCustomerRequest')),
        responses: {
          '201': ok('Created', ref('Customer')),
          '409': errorResponse('Duplicate mobile/email'),
          '422': errorResponse('Validation error'),
          ...common,
        },
      },
    },
    '/customers/search': {
      get: {
        tags: ['Customers'],
        summary: 'Search customers by name, mobile or code',
        security: bearer,
        parameters: [
          ...pageParams,
          query('q'),
          query('status', { type: 'string', enum: ['active', 'inactive', 'blocked'] }),
        ],
        responses: { '200': ok('Page of customers', list('Customer'), true), ...common },
      },
    },
    '/customers/{id}': {
      parameters: [idParam('id')],
      get: {
        tags: ['Customers'],
        summary: 'Get a customer (staff, or the customer themself)',
        security: bearer,
        responses: {
          '200': ok('Customer', ref('Customer')),
          '404': errorResponse('Not found'),
          ...common,
        },
      },
      patch: {
        tags: ['Customers'],
        summary:
          'Update a customer. Customers: fullName/email/alternativeMobile only; mobile and status need manager/admin',
        security: bearer,
        requestBody: body(ref('UpdateCustomerRequest')),
        responses: {
          '200': ok('Updated', ref('Customer')),
          '404': errorResponse('Not found'),
          '409': errorResponse('Duplicate'),
          ...common,
        },
      },
    },
    '/customers/{id}/addresses': {
      parameters: [idParam('id')],
      post: {
        tags: ['Addresses'],
        summary: 'Add an address (max 10; first becomes default)',
        security: bearer,
        requestBody: body(ref('AddressInput')),
        responses: {
          '201': ok('Created', ref('Address')),
          '400': errorResponse('Address limit reached'),
          '404': errorResponse('Customer not found'),
          '422': errorResponse('Validation error'),
          ...common,
        },
      },
      get: {
        tags: ['Addresses'],
        summary: "List a customer's addresses",
        security: bearer,
        responses: { '200': ok('Addresses', list('Address')), ...common },
      },
    },
    '/addresses/{addressId}': {
      parameters: [idParam('addressId')],
      patch: {
        tags: ['Addresses'],
        summary: 'Update an address (owner or sales/manager/admin)',
        security: bearer,
        requestBody: body(ref('AddressInput')),
        responses: {
          '200': ok('Updated', ref('Address')),
          '404': errorResponse('Not found'),
          ...common,
        },
      },
      delete: {
        tags: ['Addresses'],
        summary: 'Delete an address (default is promoted automatically)',
        security: bearer,
        responses: {
          '204': { description: 'Deleted' },
          '404': errorResponse('Not found'),
          ...common,
        },
      },
    },
    '/branches': {
      post: {
        tags: ['Branches'],
        summary: 'Create a branch (admin)',
        security: bearer,
        requestBody: body(ref('BranchInput')),
        responses: {
          '201': ok('Created', ref('Branch')),
          '409': errorResponse('Duplicate code'),
          '422': errorResponse('Validation error'),
          ...common,
        },
      },
      get: {
        tags: ['Branches'],
        summary: 'List branches (non-admins see only their own)',
        security: bearer,
        parameters: [...pageParams, query('isActive', { type: 'boolean' }), query('q')],
        responses: { '200': ok('Page of branches', list('Branch'), true), ...common },
      },
    },
    '/branches/{id}': {
      parameters: [idParam('id')],
      get: {
        tags: ['Branches'],
        summary: 'Get a branch (requires access to it)',
        security: bearer,
        responses: {
          '200': ok('Branch', ref('Branch')),
          '404': errorResponse('Not found'),
          ...common,
        },
      },
    },
  },
  components: {
    securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
    schemas: {
      Health: {
        type: 'object',
        properties: {
          status: { type: 'string', enum: ['ok', 'degraded'] },
          uptimeSeconds: { type: 'integer' },
          timestamp: { type: 'string', format: 'date-time' },
          checks: {
            type: 'object',
            properties: { database: { type: 'string', enum: ['up', 'down'] } },
          },
        },
      },
      PaginationMeta: {
        type: 'object',
        properties: {
          page: { type: 'integer' },
          limit: { type: 'integer' },
          total: { type: 'integer' },
          totalPages: { type: 'integer' },
        },
      },
      ErrorResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          error: {
            type: 'object',
            properties: {
              code: { type: 'string', example: 'VALIDATION_ERROR' },
              message: { type: 'string' },
              details: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: { field: { type: 'string' }, message: { type: 'string' } },
                },
              },
            },
          },
        },
      },
      AuthTokens: {
        type: 'object',
        properties: { accessToken: { type: 'string' }, refreshToken: { type: 'string' } },
      },
      AuthSession: {
        type: 'object',
        properties: {
          accessToken: { type: 'string' },
          refreshToken: { type: 'string' },
          user: { type: 'object', description: 'Employee (User) or customer profile' },
        },
      },
      EmployeeLoginRequest: {
        type: 'object',
        required: ['identifier', 'password'],
        properties: {
          identifier: {
            type: 'string',
            description: 'Email or Egyptian mobile number',
            example: 'admin@example.com',
          },
          password: { type: 'string', format: 'password' },
        },
      },
      SendOtpRequest: {
        type: 'object',
        required: ['mobile'],
        properties: { mobile: { type: 'string', example: '01012345678' } },
      },
      VerifyOtpRequest: {
        type: 'object',
        required: ['mobile', 'code'],
        properties: {
          mobile: { type: 'string' },
          code: { type: 'string', pattern: '^\\d{6}$' },
          fullName: { type: 'string', description: 'Required when registering a new customer' },
        },
      },
      RefreshRequest: {
        type: 'object',
        required: ['refreshToken'],
        properties: { refreshToken: { type: 'string' } },
      },
      User: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          email: { type: 'string', format: 'email' },
          mobile: { type: 'string', example: '+201012345678' },
          fullName: { type: 'string' },
          role: { type: 'string', enum: ['admin', 'manager', 'sales', 'delivery'] },
          branchIds: { type: 'array', items: { type: 'string' } },
          isActive: { type: 'boolean' },
          lastLoginAt: { type: 'string', format: 'date-time' },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },
      CreateUserRequest: {
        type: 'object',
        required: ['email', 'fullName', 'role', 'password'],
        properties: {
          email: { type: 'string', format: 'email' },
          mobile: { type: 'string' },
          fullName: { type: 'string' },
          role: { type: 'string', enum: ['admin', 'manager', 'sales', 'delivery'] },
          branchIds: { type: 'array', items: { type: 'string' } },
          password: { type: 'string', minLength: 10, format: 'password' },
        },
      },
      UpdateUserRequest: {
        type: 'object',
        properties: {
          email: { type: 'string', format: 'email' },
          mobile: { type: 'string' },
          fullName: { type: 'string' },
          role: { type: 'string', enum: ['admin', 'manager', 'sales', 'delivery'] },
          branchIds: { type: 'array', items: { type: 'string' } },
        },
      },
      Customer: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          code: { type: 'string', example: 'CUS-7K2M9QXA' },
          fullName: { type: 'string' },
          mobile: { type: 'string', example: '+201012345678' },
          alternativeMobile: { type: 'string' },
          email: { type: 'string', format: 'email' },
          isMobileVerified: { type: 'boolean' },
          status: { type: 'string', enum: ['active', 'inactive', 'blocked'] },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },
      CreateCustomerRequest: {
        type: 'object',
        required: ['mobile', 'fullName'],
        properties: {
          mobile: { type: 'string', example: '010 1234 5678' },
          fullName: { type: 'string' },
          email: { type: 'string', format: 'email' },
          alternativeMobile: { type: 'string' },
        },
      },
      UpdateCustomerRequest: {
        type: 'object',
        properties: {
          fullName: { type: 'string' },
          email: { type: 'string', format: 'email' },
          alternativeMobile: { type: 'string' },
          mobile: { type: 'string', description: 'Manager/admin only' },
          status: {
            type: 'string',
            enum: ['active', 'inactive', 'blocked'],
            description: 'Manager/admin only',
          },
        },
      },
      GeoPoint: {
        type: 'object',
        required: ['type', 'coordinates'],
        properties: {
          type: { type: 'string', enum: ['Point'] },
          coordinates: {
            type: 'array',
            items: { type: 'number' },
            minItems: 2,
            maxItems: 2,
            description: '[longitude, latitude]',
          },
        },
      },
      AddressInput: {
        type: 'object',
        required: ['city', 'area', 'street'],
        properties: {
          label: { type: 'string' },
          country: { type: 'string', default: 'Egypt' },
          city: { type: 'string' },
          area: { type: 'string' },
          street: { type: 'string' },
          building: { type: 'string' },
          floor: { type: 'string' },
          apartment: { type: 'string' },
          landmark: { type: 'string' },
          location: ref('GeoPoint'),
          isDefault: {
            type: 'boolean',
            description: 'Can only be set to true; the default moves to this address',
          },
        },
      },
      Address: {
        allOf: [
          ref('AddressInput'),
          {
            type: 'object',
            properties: {
              id: { type: 'string' },
              customerId: { type: 'string' },
              isDefault: { type: 'boolean' },
            },
          },
        ],
      },
      BranchInput: {
        type: 'object',
        required: ['code', 'name'],
        properties: {
          code: { type: 'string', example: 'MAIN' },
          name: { type: 'string' },
          address: {
            type: 'object',
            required: ['city', 'area', 'street'],
            properties: {
              city: { type: 'string' },
              area: { type: 'string' },
              street: { type: 'string' },
            },
          },
          phone: { type: 'string' },
          location: ref('GeoPoint'),
          isActive: { type: 'boolean' },
        },
      },
      Category: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          slug: { type: 'string', example: 'cheese-dairy' },
          nameAr: { type: 'string' },
          nameEn: { type: 'string' },
          sortOrder: { type: 'integer' },
          isActive: { type: 'boolean' },
        },
      },
      Product: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          nameAr: { type: 'string' },
          nameEn: { type: 'string' },
          categoryId: { type: 'string' },
          price: { type: 'number', description: 'EGP' },
          compareAtPrice: { type: 'number', description: 'Price before the offer' },
          offerEndsAt: {
            type: 'string',
            format: 'date-time',
            description: 'Offer expiry; afterwards the price reverts to the pre-offer price',
          },
          onOffer: { type: 'boolean' },
          unit: { type: 'string' },
          imageUrl: { type: 'string' },
          stock: {
            type: 'integer',
            description: 'Units on hand; orders deduct, cancellations restore',
          },
          isActive: { type: 'boolean' },
        },
      },
      Order: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          code: { type: 'string', example: 'ORD-7K2M9Q' },
          status: {
            type: 'string',
            enum: ['pending', 'preparing', 'out_for_delivery', 'delivered', 'cancelled'],
          },
          statusHistory: {
            type: 'array',
            description: 'When the order entered each status, oldest first',
            items: {
              type: 'object',
              properties: {
                status: { type: 'string' },
                at: { type: 'string', format: 'date-time' },
              },
            },
          },
          source: { type: 'string', enum: ['whatsapp', 'staff', 'app'] },
          itemsText: { type: 'string' },
          items: {
            type: 'array',
            description: 'Catalogue lines of app orders (stock was deducted)',
            items: { type: 'object' },
          },
          address: { type: 'object' },
          customer: { type: 'object' },
          createdAt: { type: 'string', format: 'date-time' },
        },
      },
      Offer: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          titleAr: { type: 'string' },
          titleEn: { type: 'string' },
          descriptionAr: { type: 'string' },
          descriptionEn: { type: 'string' },
          imageUrl: { type: 'string', description: 'External URL or /catalog/images upload' },
          endsAt: { type: 'string', format: 'date-time' },
          sortOrder: { type: 'integer' },
          isActive: { type: 'boolean' },
        },
      },
      Branch: {
        allOf: [ref('BranchInput'), { type: 'object', properties: { id: { type: 'string' } } }],
      },
    },
  },
};
