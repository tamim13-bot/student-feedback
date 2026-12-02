import fs from 'node:fs/promises';
import path from 'node:path';
import * as ort from 'onnxruntime-node';
import { Tokenizer } from '@huggingface/tokenizers';
import { AppError } from '../utils/app-error.js';
import { preprocessText } from '../utils/text-preprocessor.js';
import type { SentimentLabel, SentimentResult } from './sentiment-transformers.service.js';

const CLASS_LABELS: readonly SentimentLabel[] = ['Negative', 'Neutral', 'Positive'];

export interface OnnxSentimentOptions {
  modelPath?: string;
  tokenizerPath?: string;
  maxLength?: number;
  inputIdsName?: string;
  attentionMaskName?: string;
  tokenTypeIdsName?: string;
}

interface EncodedText {
  ids: number[];
  attentionMask: number[];
  typeIds: number[];
}

interface OnnxAssets {
  session: ort.InferenceSession;
  tokenizer: Tokenizer;
}

function configuredPath(value: string | undefined, fallback: string): string {
  return path.resolve(process.cwd(), value ?? fallback);
}

function configuredMaxLength(value: string | undefined): number {
  const maxLength = Number(value ?? 128);
  if (!Number.isInteger(maxLength) || maxLength < 2 || maxLength > 512) {
    throw new Error('ONNX_MAX_LENGTH must be an integer from 2 to 512.');
  }
  return maxLength;
}

function inputName(session: ort.InferenceSession, preferred: string | undefined, candidates: string[]): string | undefined {
  if (preferred) {
    if (!session.inputNames.includes(preferred)) {
      throw new AppError(`ONNX model does not contain the configured input "${preferred}".`, 500, 'ONNX_INPUT_NOT_FOUND');
    }
    return preferred;
  }
  return candidates.find((name) => session.inputNames.includes(name));
}

function toInt64Tensor(values: number[], maxLength: number): ort.Tensor {
  return new ort.Tensor('int64', BigInt64Array.from(values, BigInt), [1, maxLength]);
}

/** Pure softmax helper, exported to make the model-output logic testable without model binaries. */
export function softmax(logits: readonly number[]): number[] {
  if (logits.length === 0 || logits.some((value) => !Number.isFinite(value))) {
    throw new AppError('Model produced invalid logits.', 502, 'ONNX_INVALID_LOGITS');
  }
  const max = Math.max(...logits);
  const exponents = logits.map((value) => Math.exp(value - max));
  const denominator = exponents.reduce((sum, value) => sum + value, 0);
  return exponents.map((value) => value / denominator);
}

export function classifyLogits(logits: readonly number[]): Pick<SentimentResult, 'label' | 'confidence'> {
  if (logits.length !== CLASS_LABELS.length) {
    throw new AppError(
      `Expected ${CLASS_LABELS.length} sentiment logits (Negative, Neutral, Positive), received ${logits.length}.`,
      502,
      'ONNX_UNEXPECTED_OUTPUT_SHAPE',
    );
  }
  const probabilities = softmax(logits);
  const index = probabilities.reduce((bestIndex, value, currentIndex) =>
    value > probabilities[bestIndex] ? currentIndex : bestIndex, 0);
  return { label: CLASS_LABELS[index], confidence: Number(probabilities[index].toFixed(4)) };
}

/**
 * Direct ONNX Runtime implementation for any compatible 3-class BERT/XLM-R model.
 * It requires model.onnx and tokenizer.json exported from the *same* fine-tuned model.
 */
export class OnnxSentimentService {
  private readonly settings: Required<Pick<OnnxSentimentOptions, 'modelPath' | 'tokenizerPath' | 'maxLength'>> & OnnxSentimentOptions;
  private assetsPromise: Promise<OnnxAssets> | undefined;

  constructor(options: OnnxSentimentOptions = {}) {
    this.settings = {
      ...options,
      modelPath: configuredPath(options.modelPath ?? process.env.ONNX_MODEL_PATH, 'models/sentiment/model.onnx'),
      tokenizerPath: configuredPath(options.tokenizerPath ?? process.env.ONNX_TOKENIZER_PATH, 'models/sentiment/tokenizer.json'),
      maxLength: options.maxLength ?? configuredMaxLength(process.env.ONNX_MAX_LENGTH),
    };
  }

  private getAssets(): Promise<OnnxAssets> {
    if (!this.assetsPromise) {
      this.assetsPromise = this.loadAssets();
    }
    return this.assetsPromise;
  }

  private async loadAssets(): Promise<OnnxAssets> {
    try {
      const [tokenizerJson, session] = await Promise.all([
        fs.readFile(this.settings.tokenizerPath, 'utf8'),
        ort.InferenceSession.create(this.settings.modelPath, {
          executionProviders: ['cpu'],
          graphOptimizationLevel: 'all',
        }),
      ]);
      return { session, tokenizer: new Tokenizer(JSON.parse(tokenizerJson)) };
    } catch (error) {
      throw new AppError(
        `Unable to load ONNX model assets. Expected model at ${this.settings.modelPath} and tokenizer at ${this.settings.tokenizerPath}.`,
        503,
        'ONNX_ASSETS_UNAVAILABLE',
      );
    }
  }

  private encode(tokenizer: Tokenizer, text: string): EncodedText {
    const encoded = tokenizer.encode(text);
    const ids = encoded.ids.slice(0, this.settings.maxLength);
    const attentionMask = encoded.attention_mask.slice(0, this.settings.maxLength);
    const typeIds = encoded.type_ids.slice(0, this.settings.maxLength);
    const padding = this.settings.maxLength - ids.length;

    return {
      ids: [...ids, ...Array(padding).fill(0)],
      attentionMask: [...attentionMask, ...Array(padding).fill(0)],
      typeIds: [...typeIds, ...Array(padding).fill(0)],
    };
  }

  async analyze(feedbackText: unknown): Promise<SentimentResult> {
    const text = preprocessText(feedbackText, { maxLength: 2_000 });
    if (!text) {
      throw new AppError('Feedback text is required after preprocessing.', 400, 'INVALID_FEEDBACK_TEXT');
    }

    const { session, tokenizer } = await this.getAssets();
    const encoded = this.encode(tokenizer, text);
    const inputIds = inputName(session, this.settings.inputIdsName ?? process.env.ONNX_INPUT_IDS_NAME, ['input_ids', 'input.1']);
    const attentionMask = inputName(session, this.settings.attentionMaskName ?? process.env.ONNX_ATTENTION_MASK_NAME, ['attention_mask', 'input.3']);
    const tokenTypeIds = inputName(session, this.settings.tokenTypeIdsName ?? process.env.ONNX_TOKEN_TYPE_IDS_NAME, ['token_type_ids']);

    if (!inputIds) {
      throw new AppError('ONNX model must have an input_ids input tensor.', 500, 'ONNX_INPUT_IDS_MISSING');
    }

    const feeds: Record<string, ort.Tensor> = {
      [inputIds]: toInt64Tensor(encoded.ids, this.settings.maxLength),
    };
    if (attentionMask) feeds[attentionMask] = toInt64Tensor(encoded.attentionMask, this.settings.maxLength);
    if (tokenTypeIds) feeds[tokenTypeIds] = toInt64Tensor(encoded.typeIds, this.settings.maxLength);

    try {
      const output = await session.run(feeds);
      const outputName = session.outputNames.includes('logits') ? 'logits' : session.outputNames[0];
      const logitsTensor = output[outputName];
      if (!logitsTensor) throw new Error('No output tensor returned.');
      const logits = Array.from(logitsTensor.data as Float32Array | Float64Array).slice(-CLASS_LABELS.length);
      const { label, confidence } = classifyLogits(logits);
      return { text, label, confidence, model: path.basename(this.settings.modelPath) };
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError('ONNX sentiment inference failed.', 503, 'ONNX_INFERENCE_FAILED');
    }
  }
}

export const onnxSentimentService = new OnnxSentimentService();

export async function analyzeSentimentWithOnnx(feedbackText: unknown): Promise<SentimentResult> {
  return onnxSentimentService.analyze(feedbackText);
}
