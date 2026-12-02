import assert from 'node:assert/strict';
import test from 'node:test';
import { classifyLogits, softmax } from './sentiment-onnx.service.js';

test('softmax creates a probability distribution', () => {
  const probabilities = softmax([1, 2, 3]);
  assert.equal(Number(probabilities.reduce((total, value) => total + value, 0).toFixed(8)), 1);
  assert.ok(probabilities[2] > probabilities[1]);
});

test('three logits map to Negative, Neutral, Positive in order', () => {
  assert.deepEqual(classifyLogits([0.1, 0.2, 3.5]), { label: 'Positive', confidence: 0.9344 });
  assert.equal(classifyLogits([4, 0, -1]).label, 'Negative');
});
