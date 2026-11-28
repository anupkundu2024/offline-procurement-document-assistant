import { words } from './engine.js';

export function inputError(task, text) {
  if (!['acronyms', 'summary'].includes(task)) return 'Select a valid task.';
  if (typeof text !== 'string' || !text.trim() || text.length > 26000) {
    return 'Enter text between 1 and 26,000 characters.';
  }
  if (task === 'summary' && (words(text) < 25 || words(text) > 1500)) {
    return 'Enter a passage of 25–1,500 words. Use 500–1,500 words for assignment evaluation.';
  }
  return null;
}
