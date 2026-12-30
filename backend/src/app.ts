import cors from 'cors';
import express from 'express';
import type { Express } from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env.js';
import { isDatabaseConnected } from './config/database.js';
import { openApiDocument } from './docs/openapi.js';
import { errorHandler, notFoundHandler } from './core/middleware/errorHandler.js';
import { createSmsProvider } from './core/sms/smsProvider.js';
import type { SmsProvider } from './core/sms/smsProvider.js';
import { AddressController } from './modules/addresses/address.controller.js';
import { AddressRepository } from './modules/addresses/address.repository.js';
import { createAddressRouter } from './modules/addresses/address.routes.js';
import { AddressService } from './modules/addresses/address.service.js';
import { AuditService } from './modules/audit/audit.service.js';
import { AuthController } from './modules/auth/auth.controller.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { AuthService } from './modules/auth/auth.service.js';
import { CustomerAuthService } from './modules/auth/customerAuth.service.js';
import { SessionService } from './modules/auth/session.service.js';
import { CatalogController } from './modules/catalog/catalog.controller.js';
import { OfferController } from './modules/offers/offer.controller.js';
import { createOfferRouter } from './modules/offers/offer.routes.js';
import { OfferService } from './modules/offers/offer.service.js';
import { createCatalogRouter } from './modules/catalog/catalog.routes.js';
import { CatalogService } from './modules/catalog/catalog.service.js';
import { BranchController } from './modules/branches/branch.controller.js';
import { BranchRepository } from './modules/branches/branch.repository.js';
import { createBranchRouter } from './modules/branches/branch.routes.js';
import { BranchService } from './modules/branches/branch.service.js';
import { CustomerController } from './modules/customers/customer.controller.js';
import { CustomerRepository } from './modules/customers/customer.repository.js';
import { createCustomerRouter } from './modules/customers/customer.routes.js';
import { CustomerService } from './modules/customers/customer.service.js';
import { BotController } from './modules/bot/bot.controller.js';
import { createBotRouter } from './modules/bot/bot.routes.js';
import { BotService } from './modules/bot/bot.service.js';
import { OrderController } from './modules/orders/order.controller.js';
import { OrderRepository } from './modules/orders/order.repository.js';
import { createOrderRouter } from './modules/orders/order.routes.js';
import { OrderService } from './modules/orders/order.service.js';
import { HealthController } from './modules/health/health.controller.js';
import { createHealthRouter } from './modules/health/health.routes.js';
import { HealthService } from './modules/health/health.service.js';
import { UserController } from './modules/users/user.controller.js';
import { UserRepository } from './modules/users/user.repository.js';
import { createUserRouter } from './modules/users/user.routes.js';
import { UserService } from './modules/users/user.service.js';

export interface AppDependencies {
  isDatabaseUp?: () => boolean;
  smsProvider?: SmsProvider;
}

/** Composition root: wires modules together. Dependencies are injectable for tests. */
export function createApp(deps: AppDependencies = {}): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(
    helmet({
      // Swagger UI needs inline scripts/styles.
      contentSecurityPolicy: false,
    }),
  );
  app.set('trust proxy', 1);
  app.use(cors({ origin: env.CORS_ORIGINS }));
  app.use(express.json({ limit: '1mb' }));
  if (env.NODE_ENV !== 'test') app.use(morgan('tiny'));

  const healthController = new HealthController(
    new HealthService(deps.isDatabaseUp ?? isDatabaseConnected),
  );
  const audit = new AuditService();
  const userRepository = new UserRepository();
  const customerRepository = new CustomerRepository();
  const branchRepository = new BranchRepository();
  const addressRepository = new AddressRepository();
  const orderRepository = new OrderRepository();
  const sessions = new SessionService(userRepository, customerRepository, audit);

  const authController = new AuthController(
    new AuthService(userRepository, customerRepository, sessions, audit),
    new CustomerAuthService(
      customerRepository,
      sessions,
      deps.smsProvider ?? createSmsProvider(),
      audit,
    ),
  );
  const userController = new UserController(
    new UserService(userRepository, branchRepository, sessions, audit),
  );
  const branchController = new BranchController(new BranchService(branchRepository));
  const addressController = new AddressController(
    new AddressService(addressRepository, customerRepository),
  );
  const customerController = new CustomerController(
    new CustomerService(customerRepository, sessions, audit),
  );

  const orderController = new OrderController(new OrderService(orderRepository, audit));
  const botController = new BotController(
    new BotService(customerRepository, addressRepository, orderRepository, audit),
  );

  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiDocument));
  app.get('/api/docs.json', (_req, res) => res.json(openApiDocument));

  const api = express.Router();
  api.use('/health', createHealthRouter(healthController));
  api.use('/auth', createAuthRouter(authController));
  api.use('/users', createUserRouter(userController));
  api.use('/branches', createBranchRouter(branchController));
  api.use('/customers', createCustomerRouter(customerController, addressController));
  api.use('/addresses', createAddressRouter(addressController));
  api.use('/catalog', createCatalogRouter(new CatalogController(new CatalogService())));
  api.use('/offers', createOfferRouter(new OfferController(new OfferService())));
  api.use('/orders', createOrderRouter(orderController));
  api.use('/bot', createBotRouter(botController));
  app.use('/api/v1', api);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
