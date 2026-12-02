import assert from 'node:assert/strict';
import test from 'node:test';
import { CsvSentimentService } from './csv-sentiment.service.js';

test('processes feedback CSV rows in batches and aggregates labels', async () => {
  const calls: string[] = [];
  const service = new CsvSentimentService(async (text) => {
    const normalizedText = String(text);
    calls.push(normalizedText);
    return {
      text: normalizedText,
      label: normalizedText.includes('bad') ? 'Negative' : 'Positive',
      confidence: 0.9,
      model: 'test-model',
    };
  }, { batchSize: 2 });

  const csv = Buffer.from('Student ID,Feedback\n1,good teacher\n2,bad course\n3,excellent class\n');
  const outcome = await service.analyzeCsv(csv);

  assert.equal(outcome.processed, 3);
  assert.equal(outcome.failed, 0);
  assert.deepEqual(outcome.summary, { Positive: 2, Negative: 1, Neutral: 0 });
  assert.deepEqual(calls, ['good teacher', 'bad course', 'excellent class']);
});

test('rejects a CSV that has no supported feedback column', async () => {
  const service = new CsvSentimentService(async () => {
    throw new Error('not reached');
  });
  await assert.rejects(
    service.analyzeCsv(Buffer.from('student_id,course\n1,CSE 101\n')),
    { code: 'CSV_FEEDBACK_COLUMN_MISSING' },
  );
});

test('allows a CSV exactly at the configured row limit', async () => {
  const service = new CsvSentimentService(async (text) => ({
    text: String(text), label: 'Neutral', confidence: 0.8, model: 'test-model',
  }), { maxRows: 1 });
  const outcome = await service.analyzeCsv(Buffer.from('feedback\nOne row only\n'));
  assert.equal(outcome.processed, 1);
});
