import type { RequestHandler } from 'express';
import { csvSentimentService } from '../services/csv-sentiment.service.js';
import { pdfSentimentService } from '../services/pdf-sentiment.service.js';
import { feedbackAnalyticsService, type FeedbackAnalyticsFilters } from '../services/feedback-analytics.service.js';
import { feedbackHistoryService } from '../services/feedback-history.service.js';
import { FEEDBACK_LANGUAGES } from '../models/feedback.model.js';
import { saveAnalyzedFeedback, saveManyAnalyzedFeedback, type FeedbackContext } from '../services/feedback.service.js';
import { analyzeSentiment } from '../services/sentiment-transformers.service.js';
import type { ApiResponse } from '../types/api.js';
import { AppError } from '../utils/app-error.js';

function requiredString(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new AppError(`${field} is required.`, 400, 'VALIDATION_ERROR');
  }
  return value.trim();
}

function optionalFeedbackContext(body: Record<string, unknown>): FeedbackContext | undefined {
  const hasCourse = body.courseName !== undefined;
  const hasTeacher = body.teacherId !== undefined;
  if (!hasCourse && !hasTeacher) return undefined;
  if (!hasCourse || !hasTeacher) {
    throw new AppError('courseName and teacherId must be provided together to save feedback.', 400, 'VALIDATION_ERROR');
  }

  const language = body.language === undefined ? undefined : requiredString(body.language, 'language');
  if (language && !(FEEDBACK_LANGUAGES as readonly string[]).includes(language)) {
    throw new AppError(`language must be one of: ${FEEDBACK_LANGUAGES.join(', ')}.`, 400, 'VALIDATION_ERROR');
  }
  return {
    courseName: requiredString(body.courseName, 'courseName'),
    teacherId: requiredString(body.teacherId, 'teacherId'),
    language: language as FeedbackContext['language'],
  };
}

function queryString(value: unknown, field: string): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !value.trim()) {
    throw new AppError(`${field} must be a non-empty string.`, 400, 'INVALID_QUERY_PARAMETER');
  }
  return value.trim();
}

function queryDate(value: unknown, field: string): Date | undefined {
  const dateText = queryString(value, field);
  if (!dateText) return undefined;
  const date = new Date(dateText);
  if (Number.isNaN(date.getTime())) {
    throw new AppError(`${field} must be a valid ISO date.`, 400, 'INVALID_QUERY_PARAMETER');
  }
  return date;
}

function queryLimit(value: unknown): number {
  if (value === undefined) return 100;
  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 1 || limit > 500) {
    throw new AppError('limit must be an integer from 1 to 500.', 400, 'INVALID_QUERY_PARAMETER');
  }
  return limit;
}

function queryFilters(query: Record<string, unknown>): FeedbackAnalyticsFilters {
  const filters: FeedbackAnalyticsFilters = {
    courseName: queryString(query.courseName, 'courseName'),
    teacherId: queryString(query.teacherId, 'teacherId'),
    startDate: queryDate(query.startDate, 'startDate'),
    endDate: queryDate(query.endDate, 'endDate'),
  };
  if (filters.startDate && filters.endDate && filters.startDate > filters.endDate) {
    throw new AppError('startDate must be before or equal to endDate.', 400, 'INVALID_QUERY_PARAMETER');
  }
  return filters;
}

/** POST /api/sentiment/analyze — analyzes one feedback text and optionally saves it. */
export const analyzeSingleFeedback: RequestHandler = async (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const result = await analyzeSentiment(requiredString(body.text, 'text'));
  const context = optionalFeedbackContext(body);
  const savedFeedback = context ? await saveAnalyzedFeedback(result, context) : undefined;

  const response: ApiResponse<typeof result & { stored: boolean; feedbackId?: string }> = {
    success: true,
    data: {
      ...result,
      stored: Boolean(savedFeedback),
      ...(savedFeedback ? { feedbackId: savedFeedback._id.toString() } : {}),
    },
  };
  res.status(200).json(response);
};

/** Handles a CSV or text-based PDF multipart upload in the `file` field. */
export const uploadFeedbackFileForSentiment: RequestHandler = async (req, res) => {
  if (!req.file) {
    throw new AppError('Attach a CSV or PDF file using the multipart field name "file".', 400, 'UPLOAD_FILE_REQUIRED');
  }

  const isPdf = req.file.originalname.toLowerCase().endsWith('.pdf') || req.file.mimetype === 'application/pdf';
  const outcome = isPdf
    ? await pdfSentimentService.analyzePdf(req.file.buffer)
    : await csvSentimentService.analyzeCsv(req.file.buffer);
  const context = optionalFeedbackContext(req.body as Record<string, unknown>);
  const savedCount = context
    ? await saveManyAnalyzedFeedback(outcome.items.flatMap((item) => item.result ? [item.result] : []), context)
    : 0;
  const response: ApiResponse<typeof outcome & { storedCount: number }> = {
    success: true,
    data: { ...outcome, storedCount: savedCount },
  };
  res.status(200).json(response);
};

/** GET /api/sentiment/stats — dashboard analytics, optionally scoped by course, teacher, or date. */
export const getSentimentStats: RequestHandler = async (req, res) => {
  const filters = queryFilters(req.query as Record<string, unknown>);
  const analytics = await feedbackAnalyticsService.getAnalytics(filters);
  const response: ApiResponse<typeof analytics> = { success: true, data: analytics };
  res.status(200).json(response);
};

/** GET /api/sentiment/history — newest saved feedback, optionally filtered by teacher/course/date. */
export const getFeedbackHistory: RequestHandler = async (req, res) => {
  const items = await feedbackHistoryService.list(queryFilters(req.query as Record<string, unknown>), queryLimit(req.query.limit));
  res.status(200).json({ success: true, data: { items } });
};

/** DELETE /api/sentiment/history/:id — deletes one saved feedback record. */
export const deleteFeedbackHistoryItem: RequestHandler = async (req, res) => {
  await feedbackHistoryService.deleteOne(requiredString(req.params.id, 'id'));
  res.status(200).json({ success: true, data: { deleted: 1 } });
};

/** Deletes history for exactly one teacher and course; prevents accidental global deletion. */
export const deleteTeacherCourseHistory: RequestHandler = async (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const deleted = await feedbackHistoryService.deleteForTeacherCourse(
    requiredString(body.teacherId, 'teacherId'),
    requiredString(body.courseName, 'courseName'),
  );
  res.status(200).json({ success: true, data: { deleted } });
};
