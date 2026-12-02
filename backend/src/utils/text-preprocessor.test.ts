import assert from 'node:assert/strict';
import test from 'node:test';
import { preprocessText } from './text-preprocessor.js';

test('cleans HTML, emojis, URLs and extra whitespace while preserving Bangla text', () => {
  const input = '  <p>স্যার খুব ভালো পড়ান! 😊</p>   Visit https://example.com  ';
  assert.equal(preprocessText(input), 'স্যার খুব ভালো পড়ান! Visit'.normalize('NFC'));
});

test('removes non-text symbols and lowercases English when requested', () => {
  assert.equal(
    preprocessText('Course #101 was AWESOME!!! $$$', { lowercaseEnglish: true }),
    'course 101 was awesome!!!',
  );
});

test('keeps Bangla joiners required for conjunct letters and returns empty for non-strings', () => {
  const banglaText = 'শিক্ষা ও ক্‍ষমতা';
  assert.equal(preprocessText(banglaText), banglaText.normalize('NFC'));
  assert.equal(preprocessText(null), '');
});
