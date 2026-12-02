import { InferSchemaType, Schema, model } from 'mongoose';
import type { SentimentLabel } from '../services/sentiment-transformers.service.js';

export const FEEDBACK_LANGUAGES = ['Bangla', 'English', 'Mixed', 'Unknown'] as const;

const feedbackSchema = new Schema(
  {
    text: {
      type: String,
      required: [true, 'Feedback text is required.'],
      trim: true,
      minlength: 1,
      maxlength: 2_000,
    },
    language: {
      type: String,
      enum: FEEDBACK_LANGUAGES,
      default: 'Unknown',
      required: true,
    },
    sentimentLabel: {
      type: String,
      enum: ['Positive', 'Negative', 'Neutral'] satisfies SentimentLabel[],
      required: true,
    },
    confidenceScore: {
      type: Number,
      required: true,
      min: 0,
      max: 1,
    },
    courseName: {
      type: String,
      required: [true, 'Course name is required.'],
      trim: true,
      maxlength: 200,
    },
    teacherId: {
      type: String,
      required: [true, 'Teacher ID is required.'],
      trim: true,
      maxlength: 100,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

feedbackSchema.index({ teacherId: 1, createdAt: -1 });
feedbackSchema.index({ courseName: 1, createdAt: -1 });
feedbackSchema.index({ sentimentLabel: 1, createdAt: -1 });

export type FeedbackDocument = InferSchemaType<typeof feedbackSchema>;
export const FeedbackModel = model<FeedbackDocument>('Feedback', feedbackSchema);
