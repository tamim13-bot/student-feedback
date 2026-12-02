import 'dotenv/config';
import path from 'node:path';

type NodeEnvironment = 'development' | 'test' | 'production';

function readPort(value: string | undefined): number {
  const port = Number(value ?? 5000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be a valid port number between 1 and 65535.');
  }
  return port;
}

function readNodeEnv(value: string | undefined): NodeEnvironment {
  const nodeEnv = value ?? 'development';
  if (nodeEnv === 'development' || nodeEnv === 'test' || nodeEnv === 'production') {
    return nodeEnv;
  }
  throw new Error('NODE_ENV must be development, test, or production.');
}

function readBoolean(value: string | undefined, defaultValue: boolean): boolean {
  if (value === undefined) return defaultValue;
  if (value.toLowerCase() === 'true') return true;
  if (value.toLowerCase() === 'false') return false;
  throw new Error('Boolean environment values must be true or false.');
}

export const env = Object.freeze({
  nodeEnv: readNodeEnv(process.env.NODE_ENV),
  port: readPort(process.env.PORT),
  mongoUri: process.env.MONGODB_URI,
  clientOrigins: (process.env.CLIENT_ORIGINS ?? 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  transformersModel: process.env.TRANSFORMERS_MODEL ?? 'Xenova/bert-base-multilingual-uncased-sentiment',
  modelCacheDir: path.resolve(process.cwd(), process.env.MODEL_CACHE_DIR ?? '.cache/transformers'),
  allowRemoteModels: readBoolean(process.env.ALLOW_REMOTE_MODELS, true),
});
