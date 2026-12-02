import assert from 'node:assert/strict';
import test from 'node:test';
import { FeedbackModel } from './feedback.model.js';

test('Feedback schema accepts a valid analyzed feedback record', () => {
  const feedback = new FeedbackModel({
    text: 'শিক্ষক খুব ভালো পড়ান।',
    language: 'Bangla',
    sentimentLabel: 'Positive',
    confidenceScore: 0.98,
    courseName: 'CSE 320',
    teacherId: 'teacher-123',
  });
  assert.equal(feedback.validateSync(), undefined);
});

test('Feedback schema rejects confidence outside zero to one', () => {
  const feedback = new FeedbackModel({
    text: 'Bad course', language: 'English', sentimentLabel: 'Negative',
    confidenceScore: 1.2, courseName: 'CSE 321', teacherId: 'teacher-123',
  });
  assert.ok(feedback.validateSync()?.errors.confidenceScore);
});
