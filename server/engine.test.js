import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from './analyze.js';
import { formatSelection, words } from './engine.js';
import { benchmark } from '../data/benchmark.js';

test('expands procurement terms and leaves unclear terms unresolved', async () => {
  const supported = await analyze({ task: 'acronyms', text: 'A supplier asked the tender committee about the RFP.' });
  assert.deepEqual(supported.matches.map(({ label }) => label), ['Request for Proposal']);
  const ambiguous = await analyze({ task: 'acronyms', text: 'The visitor scanned the QR code at the tender desk.' });
  assert.deepEqual(ambiguous.unresolved, ['QR']);
});

test('summary formatter only accepts supplied sentence IDs and keeps source order', () => {
  const candidates = ['The first sentence stays first in the final text.', 'The second sentence names the public tender.'];
  const result = formatSelection('summary', candidates, [1, -1, '0', 0, 1, 99], 400);
  assert.deepEqual(result.excerpts, candidates);
  assert.equal(result.summaryWords, words(candidates.join(' ')));
});

test('refuses out-of-scope text before calling a model', async () => {
  const output = await analyze({ task: 'summary', text: 'This confidential tender update is for official use only.', mode: 'model' });
  assert.equal(output.refused, true);
});

test('all twenty summary benchmark items meet the 500–1,500 word brief', () => {
  assert.equal(benchmark.length, 100);
  for (const { text, task } of benchmark) {
    if (task === 'summary') assert.ok(words(text) >= 500 && words(text) <= 1500);
  }
});
