import { isValidObjectId } from 'mongoose';
import { FeedbackModel, type FeedbackDocument } from '../models/feedback.model.js';
import type { FeedbackAnalyticsFilters } from './feedback-analytics.service.js';
import { AppError } from '../utils/app-error.js';

export interface FeedbackHistoryItem {
  id: string;
  text: string;
  language: string;
  sentimentLabel: string;
  confidenceScore: number;
  courseName: string;
  teacherId: string;
  createdAt: Date;
}

function toMatch(filters: FeedbackAnalyticsFilters) {
  return {
    ...(filters.courseName ? { courseName: filters.courseName } : {}),
    ...(filters.teacherId ? { teacherId: filters.teacherId } : {}),
    ...(filters.startDate || filters.endDate ? { createdAt: { ...(filters.startDate ? { $gte: filters.startDate } : {}), ...(filters.endDate ? { $lte: filters.endDate } : {}) } } : {}),
  };
}

function historyItem(document: FeedbackDocument & { _id: { toString(): string } }): FeedbackHistoryItem {
  return {
    id: document._id.toString(), text: document.text, language: document.language,
    sentimentLabel: document.sentimentLabel, confidenceScore: document.confidenceScore,
    courseName: document.courseName, teacherId: document.teacherId, createdAt: document.createdAt,
  };
}

export class FeedbackHistoryService {
  async list(filters: FeedbackAnalyticsFilters = {}, limit = 100): Promise<FeedbackHistoryItem[]> {
    const documents = await FeedbackModel.find(toMatch(filters)).sort({ createdAt: -1 }).limit(limit).lean();
    return documents.map((document) => historyItem(document));
  }

  async deleteOne(id: string): Promise<void> {
    if (!isValidObjectId(id)) throw new AppError('Invalid feedback history ID.', 400, 'INVALID_FEEDBACK_ID');
    const deleted = await FeedbackModel.findByIdAndDelete(id);
    if (!deleted) throw new AppError('Feedback history item was not found.', 404, 'FEEDBACK_NOT_FOUND');
  }

  async deleteForTeacherCourse(teacherId: string, courseName: string): Promise<number> {
    const result = await FeedbackModel.deleteMany({ teacherId, courseName });
    return result.deletedCount;
  }
}

export const feedbackHistoryService = new FeedbackHistoryService();
