import type { FilterQuery, PipelineStage } from 'mongoose';
import { FeedbackModel, type FeedbackDocument } from '../models/feedback.model.js';
import type { SentimentLabel } from './sentiment-transformers.service.js';

export interface FeedbackAnalyticsFilters {
  courseName?: string;
  teacherId?: string;
  startDate?: Date;
  endDate?: Date;
}

export interface FeedbackAnalytics {
  totalCount: number;
  averageConfidence: number;
  sentimentBreakdown: Record<SentimentLabel, { count: number; percentage: number; averageConfidence: number }>;
  courseBreakdown: Array<{ courseName: string; Positive: number; Negative: number; Neutral: number; totalCount: number }>;
  teacherBreakdown: Array<{ teacherId: string; courseCount: number; Positive: number; Negative: number; Neutral: number; totalCount: number; averageConfidence: number }>;
}

type SentimentGroup = {
  _id: SentimentLabel;
  count: number;
  averageConfidence: number;
};

type AnalyticsAggregationResult = {
  overview: Array<{ totalCount: number; averageConfidence: number }>;
  sentiments: SentimentGroup[];
  courses: Array<{ _id: string; Positive: number; Negative: number; Neutral: number; totalCount: number }>;
  teachers: Array<{ _id: string; courseCount: number; Positive: number; Negative: number; Neutral: number; totalCount: number; averageConfidence: number }>;
};

function toMatchFilter(filters: FeedbackAnalyticsFilters): FilterQuery<FeedbackDocument> {
  const match: FilterQuery<FeedbackDocument> = {};
  if (filters.courseName) match.courseName = filters.courseName;
  if (filters.teacherId) match.teacherId = filters.teacherId;
  if (filters.startDate || filters.endDate) {
    match.createdAt = {
      ...(filters.startDate ? { $gte: filters.startDate } : {}),
      ...(filters.endDate ? { $lte: filters.endDate } : {}),
    };
  }
  return match;
}

/** Aggregation pipeline providing total records, label counts, percentages, and confidence averages. */
export function buildFeedbackAnalyticsPipeline(filters: FeedbackAnalyticsFilters = {}): PipelineStage[] {
  return [
    { $match: toMatchFilter(filters) },
    {
      $facet: {
        overview: [
          {
            $group: {
              _id: null,
              totalCount: { $sum: 1 },
              averageConfidence: { $avg: '$confidenceScore' },
            },
          },
          { $project: { _id: 0, totalCount: 1, averageConfidence: 1 } },
        ],
        sentiments: [
          {
            $group: {
              _id: '$sentimentLabel',
              count: { $sum: 1 },
              averageConfidence: { $avg: '$confidenceScore' },
            },
          },
          { $sort: { _id: 1 } },
        ],
        courses: [
          {
            $group: {
              _id: '$courseName',
              totalCount: { $sum: 1 },
              Positive: { $sum: { $cond: [{ $eq: ['$sentimentLabel', 'Positive'] }, 1, 0] } },
              Negative: { $sum: { $cond: [{ $eq: ['$sentimentLabel', 'Negative'] }, 1, 0] } },
              Neutral: { $sum: { $cond: [{ $eq: ['$sentimentLabel', 'Neutral'] }, 1, 0] } },
            },
          },
          { $sort: { totalCount: -1, _id: 1 } },
          { $limit: 10 },
        ],
        teachers: [
          {
            $group: {
              _id: '$teacherId',
              totalCount: { $sum: 1 },
              courseNames: { $addToSet: '$courseName' },
              Positive: { $sum: { $cond: [{ $eq: ['$sentimentLabel', 'Positive'] }, 1, 0] } },
              Negative: { $sum: { $cond: [{ $eq: ['$sentimentLabel', 'Negative'] }, 1, 0] } },
              Neutral: { $sum: { $cond: [{ $eq: ['$sentimentLabel', 'Neutral'] }, 1, 0] } },
              averageConfidence: { $avg: '$confidenceScore' },
            },
          },
          { $project: { totalCount: 1, courseCount: { $size: '$courseNames' }, Positive: 1, Negative: 1, Neutral: 1, averageConfidence: 1 } },
          { $sort: { totalCount: -1, _id: 1 } },
          { $limit: 50 },
        ],
      },
    },
  ];
}

export class FeedbackAnalyticsService {
  async getAnalytics(filters: FeedbackAnalyticsFilters = {}): Promise<FeedbackAnalytics> {
    const [result] = await FeedbackModel.aggregate<AnalyticsAggregationResult>(
      buildFeedbackAnalyticsPipeline(filters),
    );
    const overview = result?.overview[0];
    const totalCount = overview?.totalCount ?? 0;
    const averageConfidence = Number((overview?.averageConfidence ?? 0).toFixed(4));
    const sentimentBreakdown: FeedbackAnalytics['sentimentBreakdown'] = {
      Positive: { count: 0, percentage: 0, averageConfidence: 0 },
      Negative: { count: 0, percentage: 0, averageConfidence: 0 },
      Neutral: { count: 0, percentage: 0, averageConfidence: 0 },
    };

    for (const group of result?.sentiments ?? []) {
      sentimentBreakdown[group._id] = {
        count: group.count,
        percentage: totalCount ? Number(((group.count / totalCount) * 100).toFixed(2)) : 0,
        averageConfidence: Number(group.averageConfidence.toFixed(4)),
      };
    }

    const courseBreakdown = (result?.courses ?? []).map((course) => ({
      courseName: course._id,
      Positive: course.Positive,
      Negative: course.Negative,
      Neutral: course.Neutral,
      totalCount: course.totalCount,
    }));

    const teacherBreakdown = (result?.teachers ?? []).map((teacher) => ({
      teacherId: teacher._id,
      courseCount: teacher.courseCount,
      Positive: teacher.Positive,
      Negative: teacher.Negative,
      Neutral: teacher.Neutral,
      totalCount: teacher.totalCount,
      averageConfidence: Number(teacher.averageConfidence.toFixed(4)),
    }));

    return { totalCount, averageConfidence, sentimentBreakdown, courseBreakdown, teacherBreakdown };
  }
}

export const feedbackAnalyticsService = new FeedbackAnalyticsService();
