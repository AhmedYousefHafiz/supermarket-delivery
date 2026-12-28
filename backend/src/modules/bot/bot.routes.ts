import { Router } from 'express';
import { validate } from '../../core/middleware/validate.js';
import type { BotController } from './bot.controller.js';
import { botAuth } from './botAuth.js';
import { botCreateOrderSchema, botLookupSchema } from './bot.schema.js';

export function createBotRouter(controller: BotController): Router {
  const router = Router();
  router.use(botAuth);
  router.post('/lookup', validate({ body: botLookupSchema }), controller.lookup);
  router.post('/orders', validate({ body: botCreateOrderSchema }), controller.createOrder);
  return router;
}
