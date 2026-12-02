import assert from 'node:assert/strict';
import test from 'node:test';
import { analyzeSingleFeedback } from './sentiment.controller.js';

test('single analysis controller rejects a request without text before loading a model', async () => {
  const req = { body: {} } as Parameters<typeof analyzeSingleFeedback>[0];
  const res = {} as Parameters<typeof analyzeSingleFeedback>[1];
  await assert.rejects(() => Promise.resolve(
    analyzeSingleFeedback(req, res, (() => undefined) as Parameters<typeof analyzeSingleFeedback>[2]),
  ), {
    code: 'VALIDATION_ERROR',
  });
});
