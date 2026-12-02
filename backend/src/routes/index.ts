import { Router } from 'express';
import { healthRouter } from './health.routes.js';
import { sentimentRouter } from './sentiment.routes.js';

export const apiRouter = Router();

apiRouter.use('/health', healthRouter);
apiRouter.use('/sentiment', sentimentRouter);
