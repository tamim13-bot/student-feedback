import { Readable } from 'node:stream';
import csv from 'csv-parser';
import { AppError } from '../utils/app-error.js';
import type { SentimentResult } from './sentiment-transformers.service.js';
import { analyzeSentiment } from './sentiment-transformers.service.js';

const FEEDBACK_COLUMNS = ['feedback', 'comment', 'comments', 'text', 'feedback_text'];

export interface CsvSentimentOptions {
  batchSize?: number;
  maxRows?: number;
}

export interface CsvSentimentItem {
  row: number;
  text: string;
  result?: SentimentResult;
  error?: string;
}

export interface CsvSentimentOutcome {
  totalRows: number;
  processed: number;
  failed: number;
  summary: {
    Positive: number;
    Negative: number;
    Neutral: number;
  };
  items: CsvSentimentItem[];
}

type SentimentAnalyzer = (feedbackText: unknown) => Promise<SentimentResult>;

function normalizeHeader(header: string): string {
  return header.replace(/^\uFEFF/, '').trim().toLowerCase().replace(/[\s-]+/g, '_');
}

async function parseFeedbackCsv(fileBuffer: Buffer, maxRows: number): Promise<{ row: number; text: string }[]> {
  if (!fileBuffer.length) {
    throw new AppError('Uploaded CSV file is empty.', 400, 'CSV_FILE_EMPTY');
  }

  const rows: { row: number; text: string }[] = [];
  let feedbackColumn: string | undefined;
  let dataRow = 1;
  let rowLimitExceeded = false;

  await new Promise<void>((resolve, reject) => {
    Readable.from(fileBuffer)
      .pipe(csv({
        mapHeaders: ({ header }) => normalizeHeader(header),
        skipComments: true,
      }))
      .on('headers', (headers: string[]) => {
        feedbackColumn = FEEDBACK_COLUMNS.find((column) => headers.includes(column));
        if (!feedbackColumn) {
          reject(new AppError(
            `CSV must contain one feedback column: ${FEEDBACK_COLUMNS.join(', ')}.`,
            400,
            'CSV_FEEDBACK_COLUMN_MISSING',
          ));
        }
      })
      .on('data', (record: Record<string, unknown>) => {
        dataRow += 1;
        const value = feedbackColumn ? record[feedbackColumn] : undefined;
        if (typeof value === 'string' && value.trim()) {
          if (rows.length >= maxRows) {
            rowLimitExceeded = true;
            return;
          }
          rows.push({ row: dataRow, text: value });
        }
      })
      .on('error', (error: Error) => reject(new AppError(error.message, 400, 'CSV_PARSE_FAILED')))
      .on('end', () => resolve());
  });

  if (rowLimitExceeded) {
    throw new AppError(`CSV exceeds the maximum supported ${maxRows} non-empty feedback rows.`, 413, 'CSV_ROW_LIMIT_EXCEEDED');
  }
  if (!feedbackColumn) {
    throw new AppError('CSV header could not be read.', 400, 'CSV_HEADER_MISSING');
  }
  if (!rows.length) {
    throw new AppError('No non-empty feedback comments were found in the CSV.', 400, 'CSV_FEEDBACK_EMPTY');
  }
  return rows;
}

/** Parses a CSV and processes each feedback row in bounded parallel batches. */
export class CsvSentimentService {
  private readonly analyzer: SentimentAnalyzer;
  private readonly batchSize: number;
  private readonly maxRows: number;

  constructor(analyzer: SentimentAnalyzer = analyzeSentiment, options: CsvSentimentOptions = {}) {
    this.analyzer = analyzer;
    this.batchSize = options.batchSize ?? 10;
    this.maxRows = options.maxRows ?? 5_000;
    if (!Number.isInteger(this.batchSize) || this.batchSize < 1 || this.batchSize > 100) {
      throw new Error('batchSize must be an integer from 1 to 100.');
    }
    if (!Number.isInteger(this.maxRows) || this.maxRows < 1) {
      throw new Error('maxRows must be a positive integer.');
    }
  }

  async analyzeCsv(fileBuffer: Buffer): Promise<CsvSentimentOutcome> {
    const rows = await parseFeedbackCsv(fileBuffer, this.maxRows);
    const items: CsvSentimentItem[] = [];
    const summary: CsvSentimentOutcome['summary'] = { Positive: 0, Negative: 0, Neutral: 0 };

    for (let start = 0; start < rows.length; start += this.batchSize) {
      const batch = rows.slice(start, start + this.batchSize);
      const batchResults = await Promise.all(batch.map(async ({ row, text }): Promise<CsvSentimentItem> => {
        try {
          const result = await this.analyzer(text);
          return { row, text: result.text, result };
        } catch (error) {
          return {
            row,
            text,
            error: error instanceof Error ? error.message : 'Sentiment analysis failed.',
          };
        }
      }));
      for (const item of batchResults) {
        items.push(item);
        if (item.result) summary[item.result.label] += 1;
      }
    }

    const processed = items.filter((item) => item.result).length;
    return {
      totalRows: rows.length,
      processed,
      failed: rows.length - processed,
      summary,
      items,
    };
  }
}

export const csvSentimentService = new CsvSentimentService();
