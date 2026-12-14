import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { buildApp, buildGamesApp } from './app.js';
import { loadConfig } from './config.js';

const rootEnvPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../.env',
);
dotenv.config({ path: rootEnvPath });
dotenv.config();

async function main(): Promise<void> {
  const config = loadConfig(process.env);
  const apiApp = buildApp(config);
  const gamesApp = buildGamesApp(config);

  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    apiApp.log.info({ signal }, 'Shutting down server');
    await Promise.allSettled([apiApp.close(), gamesApp.close()]);
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  await apiApp.listen({ port: config.port, host: config.host });
  await gamesApp.listen({ port: config.gamesPort, host: config.host });

  apiApp.log.info(
    {
      apiPort: config.port,
      gamesPort: config.gamesPort,
      llmProvider: config.llm.provider,
    },
    'AI Game Factory server listening',
  );
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

