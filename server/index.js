import express from 'express';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { analyze } from './analyze.js';
import { inputError } from './input.js';
import { installedModels } from './model.js';

const app = express();
const host = '127.0.0.1';
const port = 4173;
app.disable('x-powered-by');
app.use(express.json({ limit: '96kb' }));

app.get('/api/status', async (_request, response) => {
  const models = await installedModels().catch(() => []);
  response.json({ models });
});

app.post('/api/analyze', async (request, response) => {
  const { task, text, mode = 'baseline', model } = request.body ?? {};
  if (!['baseline', 'model'].includes(mode)) {
    return response.status(400).json({ message: 'Select a valid processing mode.' });
  }
  const invalidInput = inputError(task, text);
  if (invalidInput) return response.status(400).json({ message: invalidInput });
  if (mode === 'model' && (typeof model !== 'string' || !/^[a-z0-9][a-z0-9.:_/-]{0,99}$/i.test(model))) {
    return response.status(400).json({ message: 'Choose an installed local model.' });
  }
  try {
    if (mode === 'model' && !(await installedModels()).includes(model)) {
      return response.status(400).json({ message: 'Choose an installed local model and refresh the model list.' });
    }
    return response.json(await analyze({ task, text: text.trim(), mode, model }));
  } catch {
    return response.status(503).json({ message: 'The local model could not produce a result. Check Ollama, or select JavaScript baseline.' });
  }
});

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
if (existsSync(dist)) app.use(express.static(dist));
app.use((error, _request, response, _next) => {
  const status = error.status === 413 ? 413 : 400;
  response.status(status).json({ message: status === 413 ? 'The request is too large.' : 'The request is invalid.' });
});

const server = app.listen(port, host, () => console.log(`Procurement Assistant is running at http://${host}:${port}`));
server.on('error', (error) => {
  console.error(error.message);
  process.exitCode = 1;
});
