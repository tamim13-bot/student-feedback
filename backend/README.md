# Student Feedback Sentiment API

## Setup

```bash
cp .env.example .env
npm install
npm run dev
```

The API starts at `http://localhost:5000`. Use `GET /api/health` to verify it.

## Structure

```text
src/
  config/       Environment configuration
  controllers/  HTTP request handlers
  middleware/   Error and 404 handlers
  routes/       API route definitions
  services/     Business logic
  types/        Shared API types
  utils/        Reusable utilities, including text preprocessing
```

## Text preprocessor

`preprocessText` accepts Bangla or English input and removes HTML, links, emojis,
control/special characters, and redundant whitespace. It normalizes text to Unicode NFC,
which preserves Bangla letters, vowel signs, and conjunct characters. It does not translate
or transliterate the text.

```ts
preprocessText('<b>শিক্ষক খুব ভালো! 😊</b> Great course', { lowercaseEnglish: true });
// 'শিক্ষক খুব ভালো! great course'
```

## Local transformer sentiment service

`transformersSentimentService.analyze(feedbackText)` runs the multilingual
`Xenova/bert-base-multilingual-uncased-sentiment` ONNX model through
`@xenova/transformers`. The model's 1–5 star output is grouped as 1–2 = Negative,
3 = Neutral, and 4–5 = Positive; returned confidence is the summed probability for
that three-class group. First use downloads model files to `.cache/transformers`.
For an offline deployment, pre-populate that directory and set
`ALLOW_REMOTE_MODELS=false`.

```ts
import { analyzeSentiment } from './services/sentiment-transformers.service.js';

const result = await analyzeSentiment('স্যার খুব ভালো পড়ান, courseটি helpful ছিল।');
// { text, label: 'Positive', confidence: 0.92, model }
```

## Alternative custom ONNX Runtime service

Use `analyzeSentimentWithOnnx(feedbackText)` from
`src/services/sentiment-onnx.service.ts` when you export a fine-tuned BanglaBERT
or XLM-R model yourself. Copy its `model.onnx` and the matching `tokenizer.json`
to `models/sentiment/`, then configure paths in `.env`. It creates `int64`
`input_ids`, `attention_mask`, and (where accepted by the model) `token_type_ids`
tensors, executes CPU inference with `onnxruntime-node`, applies softmax to the
three output logits, and returns `Negative`, `Neutral`, or `Positive`.

## Bulk CSV and PDF upload

Send a multipart request to `POST /api/sentiment/upload-file` with the file field
named `file`. CSV files need one of these headers: `feedback`, `comment`,
`comments`, `text`, or `feedback_text`. PDF uploads must be text-based (not a
scanned image); each paragraph or extracted text line becomes one feedback item. Files accept up to 10 MB;
CSV files support up to 5,000 non-empty rows and PDF files up to 100 pages.
Processing runs ten feedback items concurrently per batch and returns row-level
results plus Positive/Negative/Neutral totals.

```bash
curl -X POST http://localhost:5000/api/sentiment/upload-file \
  -F "file=@student-feedback.csv"
```

## Sentiment API

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/sentiment/analyze` | Analyze one JSON `{ text }` input. Add `courseName`, `teacherId`, and optional `language` to save it. |
| `POST` | `/api/sentiment/upload-file` | Analyze multipart CSV or text-based PDF field `file`. Add the same optional metadata fields to save successful rows. |
| `GET` | `/api/sentiment/stats` | Dashboard analytics. Optional query: `courseName`, `teacherId`, `startDate`, `endDate`. |
| `GET` | `/api/sentiment/history` | Saved feedback history, newest first. Optional filters: `courseName`, `teacherId`, `startDate`, `endDate`, `limit` (1-500). |
| `DELETE` | `/api/sentiment/history/:id` | Delete one history record. |
| `DELETE` | `/api/sentiment/history` | Delete records for one `{ teacherId, courseName }` pair only. |

Single-analysis example:

```json
{
  "text": "স্যার খুব ভালো পড়ান।",
  "courseName": "CSE 320",
  "teacherId": "teacher-123",
  "language": "Bangla"
}
```

## MongoDB Feedback collection and analytics

Add your private Atlas URL to the ignored local `.env` file as `MONGODB_URI`.
The `Feedback` schema validates text, language, label, confidence (0–1), course,
teacher ID, and automatic `createdAt`/`updatedAt` timestamps. Its analytics service
uses a MongoDB `$facet` aggregation to calculate total feedback, Positive/Negative/
Neutral counts and percentages, and both overall and per-label average confidence.
The dashboard response also contains course-wise Positive, Negative, and Neutral totals
for the ten courses with the most saved feedback.

```ts
const stats = await feedbackAnalyticsService.getAnalytics({ teacherId: 'teacher-123' });
```
