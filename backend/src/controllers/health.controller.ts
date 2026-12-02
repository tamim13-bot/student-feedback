import type { RequestHandler } from 'express';
import { healthService } from '../services/health.service.js';
import type { ApiResponse } from '../types/api.js';

export const getHealth: RequestHandler = (_req, res) => {
  const response: ApiResponse<ReturnType<typeof healthService.getStatus>> = {
    success: true,
    data: healthService.getStatus(),
  };
  res.status(200).json(response);
};
