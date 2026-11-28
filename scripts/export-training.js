import { mkdir, writeFile } from 'node:fs/promises';
import { benchmark } from '../data/benchmark.js';
import { acronymCandidates, sourceSentences } from '../server/engine.js';
import { modelPrompt } from '../server/model.js';

const glossaryCases = [
  ['At the public tender review, the buyer compared the QR with the published scope.', ['QR']],
  ['The café manager printed a QR on a table sign so customers could scan it.', []],
  ['Staff obtained AoN for the procurement request and recorded it in the approvals log.', ['AoN']],
  ['The options order was labelled AoN because execution was all or none.', []],
  ['The bid secretary requested a new copy of the GSQR for the paperwork.', ['GSQR']],
  ['The crossword setter used GSQR as a string of letters.', []],
  ['The purchase plan described the administrative milestones for ToT.', ['ToT']],
  ['After the workshop, the organisers recorded ToT under training of trainers.', []],
  ['The buyer issued an RFI to learn what the potential suppliers offered.', ['RFI']],
  ['The technician classified the radio interference as RFI.', []],
  ['The vendor response asked for a copy of the RFP and the relevant tender annex.', ['RFP']],
  ['RFP in this sentence means red fluorescent protein in microscopy notes.', []],
  ['The comparative evaluation placed one bidder first as L1.', ['L1']],
  ['A programmer tested access times for the L1 cache.', []],
  ['A reviewer added the relevant DAP page to the acquisition checklist.', ['DAP']],
  ['The gardener bought DAP fertiliser at the local shop.', []],
  ['The acquisition tracker linked a public circular issued by the MoD.', ['MoD']],
  ['An uncaptioned label reads MoD.', []],
  ['The buyer asked each vendor to review the clause that mentions IPR.', ['IPR']],
  ['The spare scrap of paper contains the letters IPR.', []],
];

const summaryCases = [
  [['Two reviewers examined the draft tender and recorded its version.', 'The buyer postponed the deadline to 22 April.', 'The attachment holds the working checklist for routine page formatting.'], [1]],
  [['The procurement office posts responses in one public clarification file.', 'The service desk answers questions about document access.', 'The clarification will become available after the mailbox closes.'], [0, 2]],
  [['Clerks familiar with the index maintain a local copy of the folder names.', 'The acquisition panel approved the updated public notice.', 'The replacements will be numbered according to the revision log.'], [1, 2]],
  [['The draft policy changed the method for acknowledging forms.', 'Incoming forms now receive a reference number by email.', 'Printed copies of the old template sit in the administrative binder.'], [0, 1]],
  [['The procurement team posts accessibility support on a separate page.', 'The public comment deadline is now 14 October.', 'The notice provides an email address for written feedback.'], [1, 2]],
  [['The working file includes a record of the names used for the attachments.', 'The tender register will carry a correction tomorrow.', 'The correction adds the missing link to the bid form.'], [1, 2]],
  [['The archive clerk updates references each month.', 'The procurement office will move the public notices to a searchable list.', 'Earlier notice links will continue to redirect during the change.'], [1, 2]],
  [['The tender briefing starts at nine in the morning.', 'Questions should be submitted through the portal before the briefing.', 'The template folder is stored with the other public notices.'], [0, 1]],
  [['The supplier deadline remains unchanged.', 'The procurement page now includes a transcript of the briefing.', 'The staff help page explains how to download page attachments.'], [0, 1]],
  [['The committee filed the original agenda in the usual place.', 'A new public policy notice explains the review sequence.', 'The sequence will apply to forms received after 31 March.'], [1, 2]],
];

const normalize = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const training = [
  ...glossaryCases.map(([text, selection]) => ({ task: 'acronyms', text, selection })),
  ...summaryCases.map(([sentences, selection]) => ({ task: 'summary', text: sentences.join(' '), selection })),
];

const tokens = (text) => new Set(normalize(text).split(' '));
function similarity(a, b) {
  const intersection = [...a].filter((word) => b.has(word)).length;
  return intersection / (a.size + b.size - intersection);
}
const seen = new Set();
for (const item of training) {
  const normalized = normalize(item.text);
  if (seen.has(normalized)) throw new Error('Duplicate training input');
  seen.add(normalized);
  for (const example of benchmark) {
    if (item.task !== example.task) continue;
    if (normalized === normalize(example.text) || similarity(tokens(item.text), tokens(example.text)) >= 0.85) {
      throw new Error(`Possible split contamination: ${example.id}`);
    }
  }
}
const rows = training.map(({ task, text, selection }) => {
  const candidates = task === 'acronyms' ? acronymCandidates(text) : sourceSentences(text);
  return { prompt: modelPrompt(task, text, candidates), answer: JSON.stringify({ selection }) };
});
await mkdir('model-output', { recursive: true });
await writeFile('model-output/train.jsonl', rows.map((row) => JSON.stringify(row)).join('\n') + '\n');
console.log(`${rows.length} synthetic training rows written. Duplicate and token-Jaccard checks passed against ${benchmark.length} test items.`);
