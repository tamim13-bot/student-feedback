import type { ErrorRequestHandler } from 'express';
import { env } from '../config/env.js';
import type { ApiErrorResponse } from '../types/api.js';
import { AppError } from '../utils/app-error.js';

export const errorMiddleware: ErrorRequestHandler = (error, req, res, _next) => {
  const appError = error instanceof AppError
    ? error
    : new AppError('An unexpected error occurred.', 500, 'INTERNAL_SERVER_ERROR');

  if (env.nodeEnv !== 'test') {
    console.error({
      code: appError.code,
      method: req.method,
      path: req.originalUrl,
      message: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });
  }

  const body: ApiErrorResponse = {
    success: false,
    error: {
      code: appError.code,
      message: appError.statusCode >= 500 && env.nodeEnv === 'production'
        ? 'Internal server error.'
        : appError.message,
      ...(appError.details === undefined ? {} : { details: appError.details }),
    },
  };

  res.status(appError.statusCode).json(body);
};
