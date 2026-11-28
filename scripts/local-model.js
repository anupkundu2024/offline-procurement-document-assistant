import express from 'express';
import { getLlama, LlamaChatSession } from 'node-llama-cpp';
import { selectionSchema } from '../server/model.js';

const models = new Map(process.argv.slice(2).map((argument) => {
  const separator = argument.indexOf('=');
  if (separator < 1) throw new Error('Use tag=base.gguf or tag=base.gguf+adapter.gguf.');
  const name = argument.slice(0, separator);
  const [base, adapter] = argument.slice(separator + 1).split('+');
  if (!base) throw new Error('Supply a local GGUF path for ' + name);
  return [name, { base, adapter }];
}));
if (!models.size) throw new Error('Supply at least one local GGUF model.');

const contextSize = Number(process.env.PROCUREMENT_CPU_CONTEXT ?? 8192);
const threads = Number(process.env.PROCUREMENT_CPU_THREADS ?? 6);
if (!Number.isInteger(contextSize) || contextSize < 1024 || contextSize > 8192 || !Number.isInteger(threads) || threads < 1 || threads > 16) {
  throw new Error('Use a CPU context size of 1024–8192 and a thread count of 1–16.');
}
const llama = await getLlama({ gpu: false, logLevel: 'error' });
const grammar = {
  string: await llama.createGrammarForJsonSchema(selectionSchema('acronyms')),
  integer: await llama.createGrammarForJsonSchema(selectionSchema('summary')),
};
let activeName;
let activeModel;
let busy = false;

const app = express();
app.use(express.json({ limit: '128kb' }));
app.get('/api/tags', (_request, response) => response.json({ models: [...models.keys()].map((name) => ({ name })) }));
app.post('/api/generate', async (request, response) => {
  const { model: name, prompt, format } = request.body ?? {};
  const coordinates = models.get(name);
  const itemType = format?.properties?.selection?.items?.type;
  if (!coordinates || !Object.hasOwn(grammar, itemType) || typeof prompt !== 'string' || prompt.length > 90000) {
    return response.status(400).json({ error: 'Choose a known model and provide a prompt.' });
  }
  if (busy) return response.status(429).json({ error: 'The CPU model is busy.' });
  busy = true;
  let context;
  try {
    if (name !== activeName) {
      await activeModel?.dispose();
      activeModel = undefined;
      activeName = undefined;
      activeModel = await llama.loadModel({ modelPath: coordinates.base, gpuLayers: 0 });
      activeName = name;
    }
    context = await activeModel.createContext({ contextSize, threads, lora: coordinates.adapter });
    const session = new LlamaChatSession({ contextSequence: context.getSequence(), systemPrompt: '' });
    const started = performance.now();
    let firstTokenAt;
    let lastTokenAt;
    let tokens = 0;
    const output = await session.prompt(prompt, {
      grammar: grammar[itemType],
      temperature: 0, maxTokens: 96,
      onToken: (batch) => {
        lastTokenAt = performance.now();
        firstTokenAt ??= lastTokenAt;
        tokens += batch.length;
      },
    });
    const decodeDuration = firstTokenAt == null ? 0 : (lastTokenAt - firstTokenAt) * 1e6;
    await context.dispose();
    context = undefined;
    busy = false;
    response.json({
      response: output, eval_count: Math.max(0, tokens - 1), eval_duration: decodeDuration,
      total_duration: (performance.now() - started) * 1e6,
    });
  } catch (error) {
    console.error(error.message);
    response.status(500).json({ error: 'Local GGUF inference failed.' });
  } finally {
    try { await context?.dispose(); } finally { busy = false; }
  }
});
app.listen(11434, '127.0.0.1', () => console.log('CPU model service ready at http://127.0.0.1:11434'));
