import { app } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { env } from './config/env.js';

let server: ReturnType<typeof app.listen> | undefined;

async function startServer() {
  await connectDatabase();
  server = await new Promise<ReturnType<typeof app.listen>>((resolve, reject) => {
    const listener = app.listen(env.port);
    listener.once('listening', () => resolve(listener));
    listener.once('error', reject);
  });
  console.info(`API listening on port ${env.port} (${env.nodeEnv}).`);
}

function shutdown(signal: string) {
  console.info(`${signal} received. Closing server.`);
  server?.close(async (error) => {
    if (error) process.exitCode = 1;
    await disconnectDatabase();
    process.exit();
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

startServer().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error('API startup failed:', message);
  if ((error as NodeJS.ErrnoException).code === 'EADDRINUSE') {
    console.error(`Port ${env.port} is already in use. Stop the other backend process or set PORT to a different value in .env.`);
  }
  process.exit(1);
});
