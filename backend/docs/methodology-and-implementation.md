# Bangla and English Student Feedback Sentiment Analyzer

## 3. Methodology

### 3.1 Overview

The proposed system analyzes written student feedback in Bangla and English and classifies each comment as **Positive**, **Negative**, or **Neutral**. The objective is to transform unstructured student opinions into measurable information that teachers and academic administrators can use to evaluate courses and teaching performance. The system follows a single-stack JavaScript architecture: React.js is used for the client-side dashboard, while Node.js with Express.js manages API requests, artificial intelligence (AI) inference, data processing, and database communication.

The workflow begins when a user enters one feedback comment or uploads a CSV file containing multiple comments. The text is cleaned and normalized before sentiment inference. The predicted sentiment, confidence score, course name, teacher ID, and related metadata are stored in MongoDB when course and teacher information are supplied. Finally, aggregated statistics and visual charts are displayed on the dashboard.

### 3.2 System Architecture

The application follows a client-server architecture. The React.js frontend sends HTTP requests to the Express.js REST API. The backend is organized using routes, controllers, services, middleware, configuration, and utility modules. This separation improves maintainability, makes the AI model replaceable, and keeps business logic independent from the user interface.

The frontend contains three major user interactions: single feedback analysis, bulk CSV upload, and dashboard visualization. The backend exposes `POST /api/sentiment/analyze` for a single comment, `POST /api/sentiment/upload-csv` for batch processing, and `GET /api/sentiment/stats` for dashboard analytics. MongoDB stores persistent feedback records. Each record contains the cleaned text, detected or supplied language, sentiment label, confidence score, course name, teacher ID, and timestamps.

### 3.3 Text Preprocessing

Student feedback can contain HTML fragments, URLs, emojis, redundant spaces, punctuation noise, and mixed Bangla-English text. These elements may reduce classifier quality if passed directly to the model. Therefore, the system applies a preprocessing module before classification.

The preprocessing procedure performs the following steps:

1. Input validation: Non-string or empty values are rejected or converted to an empty value.
2. Unicode normalization: Text is converted to NFC Unicode form. This maintains consistent Bangla characters, vowel signs, and conjunct letters.
3. HTML and URL removal: HTML tags and website links are removed because they normally do not represent student sentiment.
4. Emoji and control-character removal: Emojis, invisible control characters, and unrelated symbols are removed. The zero-width joiner required for Bangla conjunct characters is retained.
5. Whitespace normalization: Multiple spaces, tabs, and line breaks are converted into one space, followed by trimming.
6. Length control: Text is limited to a safe maximum length before inference.

The module retains Bangla letters, marks, digits, English letters, and sentence punctuation. It does not translate or transliterate Bangla text. For example, the input `<p>স্যার খুব ভালো পড়ান! 😊</p>` becomes `স্যার খুব ভালো পড়ান!`, preserving the semantic content for classification.

### 3.4 Transformer-Based Sentiment Classification

The primary AI pipeline uses Transformers.js (`@xenova/transformers`) in Node.js. A multilingual ONNX-compatible transformer model, `Xenova/bert-base-multilingual-uncased-sentiment`, is loaded lazily when it is first required. The model is downloaded once, cached locally, and reused for later requests. This design reduces repeated loading time and enables local inference after the cache is populated.

The selected model produces star-based sentiment probabilities. These predictions are mapped into the required three classes: one and two stars are mapped to Negative, three stars to Neutral, and four and five stars to Positive. If a model already returns Positive, Negative, or Neutral labels, those labels are accepted directly. For five-star output, probabilities belonging to the same final category are summed. The category with the largest aggregated probability becomes the predicted sentiment label. The corresponding probability is returned as the confidence score.

An alternative AI pipeline is also available for a custom fine-tuned BanglaBERT or XLM-R model exported to ONNX format. This module uses `onnxruntime-node` directly, tokenizes feedback using the matching `tokenizer.json`, creates `input_ids`, `attention_mask`, and optional `token_type_ids` tensors, executes the ONNX session, applies softmax to three output logits, and chooses the maximum probability class. This alternative supports future replacement with a locally trained Bangla-specific model without changing the API design.

### 3.5 Bulk CSV Processing

For large feedback datasets, the system accepts CSV files through Multer middleware. The pipeline supports common feedback column names such as `feedback`, `comment`, `comments`, `text`, and `feedback_text`. CSV rows are parsed using `csv-parser`, then processed in bounded batches. Batch processing limits the number of simultaneous inference operations, reduces memory pressure, and prevents a large upload from overloading the server.

For each valid row, the system runs preprocessing and sentiment analysis. Failed rows are recorded with an error message while processing continues for the remaining rows. The response contains row-level results, processed and failed counts, and aggregate Positive, Negative, and Neutral totals.

### 3.6 Data Storage and Analytics

MongoDB is used because feedback records are naturally document-oriented and may later include additional fields. Mongoose validates each Feedback document before storage. Indexes on teacher ID, course name, sentiment label, and creation date support dashboard queries.

MongoDB aggregation with the `$facet` stage calculates total feedback count, sentiment counts, sentiment percentages, overall average confidence, per-sentiment average confidence, and course-wise sentiment totals. The dashboard API can optionally filter these results by course name, teacher ID, or date range.

### 3.7 Evaluation Metrics

The sentiment model should be evaluated using a manually labeled test set that contains both Bangla and English feedback. Let TP be true positives, FP be false positives, FN be false negatives, and TN be true negatives. For three-class classification, each class is evaluated in a one-versus-rest manner.

Accuracy measures the proportion of all correct predictions:

`Accuracy = (Number of correct predictions) / (Total predictions)`

Precision measures the correctness of predicted instances for a class:

`Precision = TP / (TP + FP)`

Recall measures the ability to find all actual instances of a class:

`Recall = TP / (TP + FN)`

F1-score balances precision and recall:

`F1 = 2 × (Precision × Recall) / (Precision + Recall)`

Macro F1-score is the unweighted mean of the F1-scores for Positive, Negative, and Neutral classes:

`Macro F1 = (F1_positive + F1_negative + F1_neutral) / 3`

Macro F1 is particularly important when the class distribution is imbalanced, for example when positive comments are much more common than negative comments. A confusion matrix should also be reported to identify frequent classification errors between Neutral and the other classes.

## 4. Implementation

### 4.1 Backend Implementation

The backend is implemented with TypeScript, Node.js, and Express.js. Environment variables are loaded with dotenv. Helmet provides common HTTP security headers, and CORS allows the React development server to access the API. The project uses centralized error-handling middleware that returns a consistent JSON response containing `success`, an error code, and a descriptive message.

The codebase is divided into the following modules:

- `config`: environment validation and MongoDB connection management.
- `routes`: endpoint definitions and middleware attachment.
- `controllers`: HTTP request validation and response generation.
- `services`: sentiment inference, CSV processing, feedback saving, and analytics logic.
- `models`: Mongoose Feedback schema and indexes.
- `middleware`: not-found and structured error handlers.
- `utils`: asynchronous handler and text preprocessing utilities.

The API uses a transformer service singleton. Consequently, multiple requests reuse one loaded model instance instead of loading the model for every feedback item. The ONNX service similarly caches the ONNX Runtime session and tokenizer after the first successful load.

### 4.2 Feedback Analysis Endpoint

The single-analysis endpoint accepts JSON input containing `text`. It preprocesses the text, invokes the transformer service, and returns the normalized text, predicted label, confidence score, and model name. When `courseName` and `teacherId` are also provided, the result is inserted into MongoDB. This allows the same endpoint to support both temporary analysis and persistent dashboard data collection.

### 4.3 CSV Upload Endpoint

The CSV endpoint accepts a multipart form-data file field named `file`. Multer stores the upload in memory and enforces a maximum file size. After parsing, the CSV service processes comments in batches of ten. Successful results can be saved to MongoDB by supplying course and teacher metadata with the upload request. The endpoint returns the number of processed items, failed items, per-row results, and sentiment totals.

### 4.4 Dashboard and Visualization Implementation

The frontend is developed with React.js, Tailwind CSS, Lucide icons, and Recharts. It includes a text area for single feedback, a drag-and-drop CSV upload zone, metric cards, progress bars, a pie chart, and a stacked bar chart. The metric cards display total, Positive, Negative, and Neutral feedback counts. The pie chart visualizes overall sentiment distribution. The bar chart compares Positive, Neutral, and Negative counts among the courses with the largest feedback volume.

The frontend requests dashboard data from `GET /api/sentiment/stats`. The backend returns `totalCount`, `averageConfidence`, `sentimentBreakdown`, and `courseBreakdown`. Responsive chart containers ensure that the interface remains usable on desktop and mobile screens.

### 4.5 Testing and Deployment Considerations

Unit tests are used for text preprocessing, label mapping, softmax and logits processing, CSV batch behavior, Mongoose schema validation, aggregation-pipeline generation, and controller validation. TypeScript type checking is executed before tests. The React application is validated with a production build and linting process.

Before deployment, the production environment must define the MongoDB URI, client origin, model cache location, and model configuration. Secrets such as database passwords must be kept in environment variables and never committed to source control. For production-scale uploads, background job processing, authentication, role-based authorization, rate limiting, audit logging, and model monitoring should be added.
