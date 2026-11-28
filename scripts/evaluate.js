import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { platform, release, cpus, totalmem } from 'node:os';
import { benchmark, refusalChecks } from '../data/benchmark.js';
import { analyze } from '../server/analyze.js';
import { refusal, sourceSentences, words } from '../server/engine.js';
import { installedModels } from '../server/model.js';

const wordsForScore = (text) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const average = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
const rounded = (number) => Math.round(number * 1000) / 1000;

function rouge1(reference, prediction) {
  const wanted = new Map();
  const gold = wordsForScore(reference);
  const actual = wordsForScore(prediction);
  for (const word of gold) wanted.set(word, (wanted.get(word) ?? 0) + 1);
  let overlap = 0;
  for (const word of actual) {
    const count = wanted.get(word) ?? 0;
    if (count > 0) { overlap += 1; wanted.set(word, count - 1); }
  }
  return gold.length + actual.length ? 2 * overlap / (gold.length + actual.length) : 0;
}

async function evaluate(mode, model) {
  const rows = [];
  console.log(`Evaluating ${model ?? mode} on ${benchmark.length} items…`);
  for (const item of benchmark) {
    const output = await analyze({ task: item.task, text: item.text, mode, model });
    if (item.task === 'acronyms') {
      const normalize = (items) => JSON.stringify(items.map(({ key, label }) => [key, label]).sort());
      rows.push({ id: item.id, task: item.task, ambiguous: item.ambiguous, exact: normalize(item.expected) === normalize(output.matches ?? []), output });
    } else {
      const excerpts = output.excerpts ?? [];
      const source = new Set(sourceSentences(item.text));
      rows.push({
        id: item.id, task: item.task, rouge1: rouge1(item.reference, output.summary ?? ''),
        sourceMismatch: excerpts.some((excerpt) => !source.has(excerpt)),
        keySentenceCoverage: average(item.keySentences.map((sentence) => Number(excerpts.includes(sentence)))),
        withinBudget: words(output.summary ?? '') <= 120, output,
      });
    }
  }
  const acronyms = rows.filter((row) => row.task === 'acronyms');
  const summary = rows.filter((row) => row.task === 'summary');
  const timings = rows.map((row) => row.output.tokensPerSecond).filter((value) => typeof value === 'number');
  return {
    mode, model: model ?? null, acronymItems: acronyms.length, summaryItems: summary.length,
    acronymExactMatch: rounded(average(acronyms.map((row) => Number(row.exact)))),
    ambiguousExactMatch: rounded(average(acronyms.filter((row) => row.ambiguous).map((row) => Number(row.exact)))),
    rouge1F1: rounded(average(summary.map((row) => row.rouge1))),
    extractiveSourceMismatchRate: rounded(average(summary.map((row) => Number(row.sourceMismatch)))),
    keySentenceCoverage: rounded(average(summary.map((row) => row.keySentenceCoverage))),
    allSummariesWithin120Words: summary.every((row) => row.withinBudget),
    meanDecodeTokensPerSecond: timings.length ? rounded(average(timings)) : null,
    rows,
  };
}

const models = process.argv.slice(2);
if (models.length) {
  const local = await installedModels();
  for (const model of models) {
    if (!local.includes(model)) throw new Error(`Model is not installed locally: ${model}`);
  }
}
const results = [await evaluate('baseline')];
for (const model of models) results.push(await evaluate('model', model));
const guard = { count: refusalChecks.length, refused: refusalChecks.filter((text) => refusal(text, 'acronyms')).length };
const report = {
  benchmark: 'Synthetic, authored prototype set; summary items reuse administrative background paragraphs',
  system: { os: `${platform()} ${release()}`, cpu: cpus()[0]?.model, memoryGiB: rounded(totalmem() / 2 ** 30) },
  guard, results,
};
const reportPath = process.env.PROCUREMENT_REPORT || 'reports/evaluation.json';
await mkdir(dirname(reportPath), { recursive: true });
await writeFile(reportPath, JSON.stringify(report, null, 2) + '\n');
console.table(results.map(({ rows, ...metrics }) => metrics));
console.log('Scope checks:', guard, '\nDetailed results:', reportPath);
