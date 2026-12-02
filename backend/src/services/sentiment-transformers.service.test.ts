import assert from 'node:assert/strict';
import test from 'node:test';
import { aggregatePredictions, normalizeSentimentLabel } from './sentiment-transformers.service.js';

test('maps 1–5 star labels to three sentiment labels', () => {
  assert.equal(normalizeSentimentLabel('1 star'), 'Negative');
  assert.equal(normalizeSentimentLabel('3 stars'), 'Neutral');
  assert.equal(normalizeSentimentLabel('5 stars'), 'Positive');
});

test('aggregates five-class probabilities into a three-class result', () => {
  const result = aggregatePredictions([
    { label: '1 star', score: 0.1 },
    { label: '2 stars', score: 0.15 },
    { label: '3 stars', score: 0.2 },
    { label: '4 stars', score: 0.25 },
    { label: '5 stars', score: 0.3 },
  ]);
  assert.deepEqual(result, { label: 'Positive', confidence: 0.55 });
});
