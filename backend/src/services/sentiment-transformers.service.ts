import { env, pipeline } from '@xenova/transformers';
import { env as appEnv } from '../config/env.js';
import { AppError } from '../utils/app-error.js';
import { preprocessText } from '../utils/text-preprocessor.js';

export type SentimentLabel = 'Positive' | 'Negative' | 'Neutral';

export interface SentimentResult {
  text: string;
  label: SentimentLabel;
  /** Probability from 0 to 1 for the reported three-class label. */
  confidence: number;
  model: string;
}

interface ModelPrediction {
  label: string;
  score: number;
}

type TextClassifier = (text: string, options: { topk: number }) => Promise<ModelPrediction[]>;

/** Converts common binary, 3-class, and 1–5 star classifier labels into dashboard labels. */
export function normalizeSentimentLabel(modelLabel: string): SentimentLabel {
  const label = modelLabel.trim().toUpperCase();
  if (label.includes('NEGATIVE') || /(^|\D)[12](\D|$)/.test(label)) return 'Negative';
  if (label.includes('NEUTRAL') || /(^|\D)3(\D|$)/.test(label)) return 'Neutral';
  if (label.includes('POSITIVE') || /(^|\D)[45](\D|$)/.test(label)) return 'Positive';
  throw new AppError(`Unsupported sentiment label returned by model: ${modelLabel}`, 500, 'MODEL_LABEL_UNSUPPORTED');
}

/** Aggregates model probabilities when a 5-star model is mapped to three labels. */
export function aggregatePredictions(predictions: ModelPrediction[]): Pick<SentimentResult, 'label' | 'confidence'> {
  if (!Array.isArray(predictions) || predictions.length === 0) {
    throw new AppError('The sentiment model returned no prediction.', 502, 'MODEL_EMPTY_RESPONSE');
  }

  const scores: Record<SentimentLabel, number> = { Positive: 0, Negative: 0, Neutral: 0 };
  for (const prediction of predictions) {
    if (!Number.isFinite(prediction.score) || prediction.score < 0) continue;
    scores[normalizeSentimentLabel(prediction.label)] += prediction.score;
  }

  const [label, confidence] = (Object.entries(scores) as [SentimentLabel, number][])
    .reduce((best, current) => current[1] > best[1] ? current : best);

  if (confidence === 0) {
    throw new AppError('The sentiment model returned invalid confidence scores.', 502, 'MODEL_INVALID_RESPONSE');
  }
  return { label, confidence: Number(confidence.toFixed(4)) };
}

/**
 * Lazily loads one multilingual ONNX pipeline for the whole process.
 * The first call downloads model files when remote loading is enabled; later calls use the disk cache.
 */
export class TransformersSentimentService {
  private classifierPromise: Promise<TextClassifier> | undefined;

  private getClassifier(): Promise<TextClassifier> {
    if (!this.classifierPromise) {
      env.cacheDir = appEnv.modelCacheDir;
      env.allowRemoteModels = appEnv.allowRemoteModels;
      this.classifierPromise = pipeline('sentiment-analysis', appEnv.transformersModel) as Promise<TextClassifier>;
    }
    return this.classifierPromise;
  }

  async analyze(feedbackText: unknown): Promise<SentimentResult> {
    const text = preprocessText(feedbackText, { maxLength: 2_000 });
    if (!text) {
      throw new AppError('Feedback text is required after preprocessing.', 400, 'INVALID_FEEDBACK_TEXT');
    }

    try {
      const classifier = await this.getClassifier();
      const predictions = await classifier(text, { topk: 5 });
      const { label, confidence } = aggregatePredictions(predictions);
      return { text, label, confidence, model: appEnv.transformersModel };
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError(
        'Sentiment model could not be loaded or executed. Check the model cache and network settings.',
        503,
        'SENTIMENT_MODEL_UNAVAILABLE',
      );
    }
  }
}

export const transformersSentimentService = new TransformersSentimentService();

/** Convenience function for controllers and batch-processing services. */
export async function analyzeSentiment(feedbackText: unknown): Promise<SentimentResult> {
  return transformersSentimentService.analyze(feedbackText);
}
