/**
 * Cleans Bangla and English feedback without transliterating or stripping
 * Bangla Unicode letters, vowel signs, conjuncts, or digits.
 */
export interface TextPreprocessOptions {
  /** Keeps punctuation used to preserve sentence boundaries. Default: true. */
  preservePunctuation?: boolean;
  /** Converts English letters to lowercase. Bangla text is unaffected. Default: false. */
  lowercaseEnglish?: boolean;
  /** Maximum output length after cleaning. Omit for no limit. */
  maxLength?: number;
}

const HTML_TAG_PATTERN = /<[^>]*>/g;
// Do not remove ZWJ (U+200D): it can be meaningful in Bangla conjunct characters.
const EMOJI_PATTERN = /\p{Extended_Pictographic}|\p{Emoji_Presentation}|\uFE0F/gu;
const CONTROL_PATTERN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g;
const ZERO_WIDTH_PATTERN = /[\u200B\u200C\u2060\uFEFF]/g;
const URL_PATTERN = /\b(?:https?:\/\/|www\.)[^\s<]+/gi;
// Preserve Bangla letters/marks/digits, Latin text, digits, whitespace and sentence punctuation.
const UNWANTED_SYMBOL_PATTERN = /[^\p{L}\p{M}\p{N}\s\u200D.,!?;:'"()\-\u2014\u2013/]/gu;
const EXTRA_WHITESPACE_PATTERN = /\s+/g;

export function stripHtml(input: string): string {
  return input.replace(HTML_TAG_PATTERN, ' ');
}

/** Returns normalized plain text suitable for sentiment classification. */
export function preprocessText(input: unknown, options: TextPreprocessOptions = {}): string {
  if (typeof input !== 'string') return '';

  const { preservePunctuation = true, lowercaseEnglish = false, maxLength } = options;
  let text = input
    .normalize('NFC')
    .replace(HTML_TAG_PATTERN, ' ')
    .replace(URL_PATTERN, ' ')
    .replace(EMOJI_PATTERN, ' ')
    .replace(ZERO_WIDTH_PATTERN, '')
    .replace(CONTROL_PATTERN, ' ')
    .replace(UNWANTED_SYMBOL_PATTERN, ' ');

  if (!preservePunctuation) {
    text = text.replace(/[.,!?;:'"()\-\u2014\u2013/]/g, ' ');
  }
  if (lowercaseEnglish) {
    text = text.toLowerCase();
  }

  text = text.replace(EXTRA_WHITESPACE_PATTERN, ' ').trim();
  return maxLength === undefined ? text : text.slice(0, Math.max(0, maxLength)).trim();
}

export const cleanFeedbackText = preprocessText;
