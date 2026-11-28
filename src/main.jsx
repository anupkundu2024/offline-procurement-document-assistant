import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowRight, BookOpen, Clipboard, FileText, List, RefreshCw, ShieldCheck, TriangleAlert } from 'lucide-react';
import { acronymsDemo, summaryDemo } from '../data/demo.js';
import { analyzeBaseline, words } from '../server/engine.js';
import { inputError } from '../server/input.js';
import './styles.css';

const hostedDemo = import.meta.env.MODE === 'hosted';

const tasks = {
  acronyms: { title: 'Acronym Finder', help: 'Paste a sentence containing procurement shorthand.', example: acronymsDemo, icon: BookOpen },
  summary: { title: 'Document Summary', help: 'Paste a public procurement or policy passage of 25–1,500 words.', example: summaryDemo, icon: FileText },
};

function App() {
  const [task, setTask] = useState('acronyms');
  const [inputs, setInputs] = useState({ acronyms: '', summary: '' });
  const [engine, setEngine] = useState('');
  const [models, setModels] = useState([]);
  const [status, setStatus] = useState('Checking model service…');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const input = inputs[task];
  const inputWords = words(input);

  async function refreshModels() {
    setStatus('Checking model service…');
    try {
      const response = await fetch('/api/status');
      if (!response.ok) throw new Error();
      const { models: installed } = await response.json();
      const local = installed;
      setModels(local);
      setEngine((current) => local.includes(current) ? current : '');
      setStatus(local.length ? `${local.length} local model${local.length === 1 ? '' : 's'} available` : 'JavaScript baseline ready');
    } catch {
      setStatus('Cannot reach the application server');
    }
  }

  useEffect(() => { if (!hostedDemo) refreshModels(); }, []);

  function clearOutput() {
    setResult(null);
    setError('');
    setCopied(false);
  }

  function updateInput(value) {
    setInputs((current) => ({ ...current, [task]: value }));
    clearOutput();
  }

  async function run(event) {
    event.preventDefault();
    clearOutput();
    setBusy(true);
    try {
      if (hostedDemo) {
        const message = inputError(task, input);
        if (message) throw new Error(message);
        setResult(analyzeBaseline(task, input.trim()));
        return;
      }
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ task, text: input, mode: engine ? 'model' : 'baseline', model: engine || undefined }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message);
      setResult(body);
    } catch (failure) {
      setError(failure.message || 'The application server could not be reached.');
    } finally {
      setBusy(false);
    }
  }

  const copyable = result?.summary || result?.matches?.map(({ key, label, meaning }) => `${key} — ${label}\n${meaning}`).join('\n\n');

  async function copyResult() {
    try {
      await navigator.clipboard.writeText(copyable);
      setCopied(true);
    } catch {
      setError('Clipboard access is unavailable. You can select and copy the result.');
    }
  }

  return (
    <>
      <header className="top">
        <div className="top-inner">
          <a className="brand" href="/" aria-label="Procurement Assistant home"><span><ShieldCheck size={22} /></span> Procurement Assistant</a>
          <div className="local"><i /> {hostedDemo ? 'Browser demo' : 'Local workspace'}</div>
        </div>
      </header>
      <main>
        <div className="heading">
          <h1>Procurement Document Assistant</h1>
          <p>Expand abbreviations and summarise public procurement documents offline.</p>
        </div>

        <div className="toolbar">
          <nav aria-label="Document tools">
            {Object.entries(tasks).map(([key, { title, icon: Icon }]) => (
              <button key={key} type="button" disabled={busy} aria-pressed={task === key} className={task === key ? 'active' : ''} onClick={() => { setTask(key); clearOutput(); }}>
                <Icon size={17} /> {title}
              </button>
            ))}
          </nav>
          {!hostedDemo && <div className="engine">
            <label htmlFor="engine">Engine</label>
            <select id="engine" disabled={busy} value={engine} onChange={(event) => { setEngine(event.target.value); clearOutput(); }}>
              <option value="">JavaScript baseline</option>
              {models.map((model) => <option key={model} value={model}>{model}</option>)}
            </select>
            <button className="icon-button" type="button" onClick={refreshModels} disabled={busy} title={status} aria-label="Refresh installed local models"><RefreshCw size={16} /></button>
          </div>}
        </div>

        <div className="workspace">
          <form className="panel" onSubmit={run}>
            <div className="panel-heading">
              <div>
                <h2><FileText size={19} /> Source text</h2>
                <p id="input-help">{tasks[task].help}</p>
              </div>
              <button className="secondary" type="button" disabled={busy} onClick={() => updateInput(tasks[task].example)}>Load example</button>
            </div>
            <label htmlFor="source" className="sr-only">Source text</label>
            <textarea id="source" aria-describedby="input-help" value={input} disabled={busy} maxLength={26000} placeholder={task === 'acronyms' ? 'Paste your sentence here…' : 'Paste your passage here…'} onChange={(event) => updateInput(event.target.value)} />
            <div className="actions">
              <span>{inputWords.toLocaleString()} {inputWords === 1 ? 'word' : 'words'}</span>
              <div>
                <button className="clear" type="button" disabled={busy || !input} onClick={() => updateInput('')}>Clear</button>
                <button className="primary" type="submit" disabled={busy || !input.trim()}>{busy ? 'Processing…' : task === 'acronyms' ? 'Find acronyms' : 'Summarise'} <ArrowRight size={17} /></button>
              </div>
            </div>
          </form>

          <section className="panel output" aria-label="Results" aria-live="polite" aria-busy={busy}>
            <div className="panel-heading">
              <div>
                <h2><List size={19} /> {task === 'acronyms' ? 'Acronym results' : 'Document summary'}</h2>
                <p>{result?.model ? `Local model · ${result.model}` : engine ? 'Local model' : 'JavaScript baseline'}</p>
              </div>
              {copyable && <button className="secondary" type="button" onClick={copyResult}><Clipboard size={14} /> {copied ? 'Copied' : 'Copy'}</button>}
            </div>
            <div className="results">
              {error && <p className="notice" role="alert"><TriangleAlert size={17} /> {error}</p>}
              {busy && <div className="empty">Reading your source text…</div>}
              {!busy && !result && !error && <div className="empty"><span className="empty-icon"><List size={25} /></span><strong>No results yet</strong><p>Paste text or load the example to get started.</p></div>}
              {result?.refused && <p className="notice"><ShieldCheck size={18} /> {result.message}</p>}
              {result?.matches?.map(({ key, label, meaning }) => (
                <article className="match" key={key}>
                  <div><span>{key}</span><h3>{label}</h3></div>
                  <p>{meaning}</p>
                </article>
              ))}
              {!!result?.unresolved?.length && <p className="notice">Unresolved: {result.unresolved.join(', ')}. Add a sentence with clearer procurement context.</p>}
              {result?.matches?.length === 0 && result.unresolved.length === 0 && <p className="notice">No supported glossary acronyms were found.</p>}
              {result?.summary && <><p className="summary">{result.summary}</p><p className="count">{result.summaryWords} summary words · {result.sourceWords} source words</p></>}
              {result?.summary === '' && <p className="notice">No complete sentences fit the summary. Try a passage with shorter sentences.</p>}
            </div>
          </section>
        </div>
        <footer><ShieldCheck size={16} /> Use openly published administrative material. {hostedDemo ? 'Text is processed in your browser. Run the local app to use Qwen.' : 'Processing stays on this machine.'}</footer>
      </main>
    </>
  );
}

createRoot(document.getElementById('root')).render(<App />);
