import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { analyzeSingleFeedback, deleteFeedbackHistoryItem, deleteTeacherCourseHistory, getFeedbackHistory, getSentimentStats, uploadFeedbackFileForSentiment } from '../controllers/sentiment.controller.js';
import { asyncHandler } from '../utils/async-handler.js';
import { AppError } from '../utils/app-error.js';

const MAX_UPLOAD_FILE_BYTES = 10 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_FILE_BYTES, files: 1 },
  fileFilter: (_req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    const isCsv = extension === '.csv' || ['text/csv', 'application/csv', 'application/vnd.ms-excel', 'text/plain'].includes(file.mimetype);
    const isPdf = extension === '.pdf' || file.mimetype === 'application/pdf';
    if (!isCsv && !isPdf) {
      callback(new AppError('Only CSV and PDF files are accepted.', 415, 'UPLOAD_FILE_TYPE_INVALID'));
      return;
    }
    callback(null, true);
  },
});

export const sentimentRouter = Router();

sentimentRouter.post('/analyze', asyncHandler(analyzeSingleFeedback));
sentimentRouter.post('/upload-file', upload.single('file'), asyncHandler(uploadFeedbackFileForSentiment));
// Kept for existing clients; it now accepts either CSV or PDF as well.
sentimentRouter.post('/upload-csv', upload.single('file'), asyncHandler(uploadFeedbackFileForSentiment));
sentimentRouter.get('/stats', asyncHandler(getSentimentStats));
sentimentRouter.get('/history', asyncHandler(getFeedbackHistory));
sentimentRouter.delete('/history/:id', asyncHandler(deleteFeedbackHistoryItem));
sentimentRouter.delete('/history', asyncHandler(deleteTeacherCourseHistory));
