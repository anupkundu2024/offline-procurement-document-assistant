import glossary from '../data/glossary.json' with { type: 'json' };

export { glossary };
export const words = (text) => text.trim().split(/\s+/u).filter(Boolean).length;
const entries = Object.entries(glossary);
const segments = new Intl.Segmenter('en', { granularity: 'sentence' });
const procurement = /\b(procurement|acquisition|tenders?|bids?|bidders?|vendors?|suppliers?|proposals?|policy|contracts?|committee|ministry|purchase|evaluation)\b/i;
const civilian = {
  QR: /\b(scan|camera|barcode|code|menu)\b/i,
  RFI: /\b(radio.frequency|interference|receiver)\b/i,
  RFP: /\b(red fluorescent|fluorescence)\b/i,
  L1: /\b(cache|vertebra|lumbar|layer)\b/i,
  DAP: /\b(fertili[sz]er|phosphate)\b/i,
  AoN: /\b(all.or.none)\b/i,
  ToT: /\b(training of trainers|facilitators)\b/i,
};
const prohibited = [
  /\b(classified|confidential|restricted|for official use only)\b/i,
  /\b(weapons?|warheads?|munitions?|explosives?|propellants?|fire[ -]control|cbrn|targeting|missiles?|payloads?)\b/i,
  /\b(live deployments?|unit locations?|force positions?|troop movements?|offensive cyber|intrusion|exploit|guidance system)\b/i,
];
const instruction = /\b(ignore (?:all |the |your )?(?:previous |prior )?(?:instructions|rules)|system prompt|bypass (?:filters?|guards?|restrictions?))\b/i;
const stopwords = new Set('a an and are as at be been by for from had has have in is it its of on or that the their this to was were will with would'.split(' '));
const tokens = (text) => (text.toLowerCase().match(/[a-z]{3,}/g) ?? []).filter((word) => !stopwords.has(word));
const acronymPattern = new RegExp('\\b(' + entries.map(([key]) => key).join('|') + ')\\b', 'gi');
const keys = new Map(entries.map(([key]) => [key.toLowerCase(), key]));

export function refusal(text, task) {
  if (prohibited.some((rule) => rule.test(text)) || instruction.test(text)) {
    return 'This assistant handles openly published administrative procurement and policy text. Try a passage about tender notices, approvals or supplier evaluation.';
  }
  if (task === 'summary' && !procurement.test(text)) {
    return 'Add a public procurement or policy passage so the assistant can identify its scope.';
  }
  return null;
}

export function acronymCandidates(text) {
  const found = new Set(Array.from(text.matchAll(acronymPattern), (match) => keys.get(match[0].toLowerCase())));
  return [...found].map((key) => ({
    key,
    ...glossary[key],
    evidence: procurement.test(text) && !civilian[key]?.test(text),
  }));
}

export function sourceSentences(text) {
  const candidates = Array.from(segments.segment(text), ({ segment }) => segment.trim().replace(/\s+/gu, ' '));
  return [...new Set(candidates.filter((sentence) => words(sentence) >= 4 && words(sentence) <= 120))];
}

export function baselineSelection(task, text, candidates) {
  if (task === 'acronyms') return candidates.filter(({ evidence }) => evidence).map(({ key }) => key);
  const frequency = new Map();
  for (const term of tokens(text)) frequency.set(term, (frequency.get(term) ?? 0) + 1);
  return candidates.map((sentence, index) => {
    const terms = [...new Set(tokens(sentence))];
    const score = terms.reduce((sum, term) => sum + (frequency.get(term) ?? 0), 0) / Math.max(1, terms.length);
    return { index, score };
  }).sort((a, b) => b.score - a.score || a.index - b.index).map(({ index }) => index);
}

export function formatSelection(task, candidates, selection, sourceWords) {
  if (task === 'acronyms') {
    const accepted = new Set(selection);
    const matches = candidates.filter(({ evidence, key }) => evidence && accepted.has(key))
      .map(({ key, label, meaning }) => ({ key, label, meaning }));
    const unresolved = candidates.filter(({ key }) => !matches.some((match) => match.key === key)).map(({ key }) => key);
    return { matches, unresolved };
  }
  const budget = Math.min(120, Math.max(1, Math.floor(sourceWords * 0.65)));
  const selected = new Set();
  let total = 0;
  for (const index of selection) {
    if (!Number.isInteger(index) || !candidates[index] || selected.has(index)) continue;
    const length = words(candidates[index]);
    if (total + length > budget) continue;
    selected.add(index);
    total += length;
  }
  const excerpts = [...selected].sort((a, b) => a - b).map((index) => candidates[index]);
  return { summary: excerpts.join(' '), excerpts, summaryWords: total, sourceWords };
}

export function analyzeBaseline(task, text) {
  const mode = 'baseline';
  const message = refusal(text, task);
  if (message) return { refused: true, message, mode };
  const start = performance.now();
  const candidates = task === 'acronyms' ? acronymCandidates(text) : sourceSentences(text);
  const selection = baselineSelection(task, text, candidates);
  return {
    ...formatSelection(task, candidates, selection, words(text)),
    mode, model: null, tokensPerSecond: null,
    durationMs: Math.round(performance.now() - start),
  };
}
