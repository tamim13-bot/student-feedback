import assert from 'node:assert/strict';
import test from 'node:test';
import { buildFeedbackAnalyticsPipeline } from './feedback-analytics.service.js';

test('analytics pipeline filters by teacher and builds summary facets', () => {
  const pipeline = buildFeedbackAnalyticsPipeline({ teacherId: 'teacher-123' });
  assert.deepEqual(pipeline[0], { $match: { teacherId: 'teacher-123' } });
  assert.ok('$facet' in pipeline[1]);
});
