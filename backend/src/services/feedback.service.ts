import { FeedbackModel, FEEDBACK_LANGUAGES } from '../models/feedback.model.js';
import type { SentimentResult } from './sentiment-transformers.service.js';

export interface FeedbackContext {
  courseName: string;
  teacherId: string;
  language?: (typeof FEEDBACK_LANGUAGES)[number];
}

export async function saveAnalyzedFeedback(result: SentimentResult, context: FeedbackContext) {
  return FeedbackModel.create({
    text: result.text,
    language: context.language ?? 'Unknown',
    sentimentLabel: result.label,
    confidenceScore: result.confidence,
    courseName: context.courseName,
    teacherId: context.teacherId,
  });
}

export async function saveManyAnalyzedFeedback(
  results: SentimentResult[],
  context: FeedbackContext,
): Promise<number> {
  if (!results.length) return 0;
  const documents = results.map((result) => ({
    text: result.text,
    language: context.language ?? 'Unknown',
    sentimentLabel: result.label,
    confidenceScore: result.confidence,
    courseName: context.courseName,
    teacherId: context.teacherId,
  }));
  const inserted = await FeedbackModel.insertMany(documents, { ordered: true });
  return inserted.length;
}
