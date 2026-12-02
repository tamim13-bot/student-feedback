import { PDFParse } from 'pdf-parse';
import { AppError } from '../utils/app-error.js';
import type { CsvSentimentOutcome } from './csv-sentiment.service.js';
import { CsvSentimentService } from './csv-sentiment.service.js';

const MAX_PDF_PAGES = 100;
const MAX_PDF_CHARACTERS = 200_000;

/**
 * Extracts text feedback from a text-based PDF. Paragraphs become individual
 * feedback items; each non-empty text line is used when paragraph boundaries
 * are not preserved by the PDF. A document with no line breaks is analyzed as one item.
 * Scanned/image-only PDFs need OCR before they can be analyzed.
 */
export class PdfSentimentService {
  private readonly csvStyleAnalyzer = new CsvSentimentService();

  async analyzePdf(fileBuffer: Buffer): Promise<CsvSentimentOutcome> {
    if (!fileBuffer.length) {
      throw new AppError('Uploaded PDF file is empty.', 400, 'PDF_FILE_EMPTY');
    }

    let parser: PDFParse | undefined;
    try {
      parser = new PDFParse({ data: fileBuffer });
      const info = await parser.getInfo();
      if (info.total > MAX_PDF_PAGES) {
        throw new AppError(`PDF exceeds the ${MAX_PDF_PAGES}-page limit.`, 413, 'PDF_PAGE_LIMIT_EXCEEDED');
      }
      const extracted = await parser.getText();
      const text = extracted.text.trim();
      if (!text) {
        throw new AppError('No selectable text was found in this PDF. Upload a text-based PDF or use OCR first.', 400, 'PDF_TEXT_EMPTY');
      }
      if (text.length > MAX_PDF_CHARACTERS) {
        throw new AppError(`PDF text exceeds the ${MAX_PDF_CHARACTERS.toLocaleString()}-character limit.`, 413, 'PDF_TEXT_LIMIT_EXCEEDED');
      }

      const feedbackItems = text
        .split(/\r?\n+/)
        .map((item) => item.replace(/\s+/g, ' ').trim())
        .filter((item) => Boolean(item) && !/^-- \d+ of \d+ --$/.test(item));
      const rows = feedbackItems.length ? feedbackItems : [text.replace(/\s+/g, ' ').trim()];
      const csv = Buffer.from(`feedback\n${rows.map((row) => `"${row.replaceAll('"', '""')}"`).join('\n')}\n`, 'utf8');
      return this.csvStyleAnalyzer.analyzeCsv(csv);
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError('The uploaded file could not be read as a valid PDF.', 400, 'PDF_PARSE_FAILED');
    } finally {
      await parser?.destroy();
    }
  }
}

export const pdfSentimentService = new PdfSentimentService();
