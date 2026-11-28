import { acronymCandidates, analyzeBaseline, formatSelection, refusal, sourceSentences, words } from './engine.js';
import { defaultModel, localSelection } from './model.js';

export async function analyze({ task, text, mode = 'baseline', model = defaultModel }) {
  if (mode === 'baseline') return analyzeBaseline(task, text);
  const message = refusal(text, task);
  if (message) return { refused: true, message, mode };
  const candidates = task === 'acronyms' ? acronymCandidates(text) : sourceSentences(text);
  const start = performance.now();
  const canSelect = task === 'acronyms' ? candidates.some(({ evidence }) => evidence) : candidates.length > 0;
  const result = canSelect ? await localSelection(task, text, candidates, model) : { selection: [] };
  return {
    ...formatSelection(task, candidates, result.selection, words(text)),
    mode, model: result.model ?? null, tokensPerSecond: result.tokensPerSecond ?? null,
    durationMs: Math.round(performance.now() - start),
  };
}
