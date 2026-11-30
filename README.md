# Offline Procurement Document Assistant

A React and Express application for explaining abbreviations and summarising openly published administrative procurement documents. The demo works with a JavaScript baseline. The optional local-model mode uses a small model through the bundled CPU service or Ollama.

## Public demo deployment

[Open the live browser demo](https://offline-procurement-document-assist.vercel.app/).

The hosted build runs both JavaScript tools directly in the browser. Visitors can paste text, find acronyms, generate summaries, and copy results without sending document text to a server. For the trained Qwen mode, run the local version below.

Vercel reads `vercel.json`. Import this repository as a Vite project, with the repository root as its root directory. The configured build is `npm run build:hosted` and output is `dist`. Netlify can use the same repository with the included `netlify.toml`. The public build needs no environment variables.

To preview it locally, run `npm run build:hosted` and `npx vite preview`. Use a fresh `npm run build` before starting the full local app with Express.

## Windows setup

Install Node.js 22 or later. Clone or extract the repository, then open PowerShell in the project folder and run:

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd start
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173). Choose a tool, click **Load example**, then **Find acronyms** or **Summarise**. The demo inputs are fictional. Dependency installation downloads packages once. The baseline then runs offline. To edit with hot reload, stop the production server and use `npm run dev`, then open the Vite address shown in the terminal.

## How the application works

| File | Responsibility |
|---|---|
| `src/main.jsx` | Renders the React interface. The hosted build processes text in the browser. The local build sends the input to the Express API as JSON. |
| `server/index.js` | Validates the input and processing mode, runs the analysis, and returns the result as JSON. |
| `data/glossary.json` | Stores supported acronyms, their full forms, and plain-English meanings. The application does not require a database. |
| `server/engine.js` | Checks the procurement context, matches acronyms, and ranks source sentences for summaries of up to 120 words. |
| `server/model.js` | Sends a list of candidates to the local model service. The model selects candidate IDs, which the application validates before displaying results. |
| `data/test-set.json` | Contains 100 synthetic benchmark items with expected outputs, plus a separate set of scope checks. |
| `scripts/evaluate.js` | Compares results with the expected outputs and writes the evaluation metrics. |

Summaries use sentences from the original document so readers can verify each excerpt against its source.

## Run the included trained model on Windows

Open a second PowerShell window in the project folder. These commands download the base model once (about 470 MiB) and run the included LoRA adapter on your CPU. This path uses JavaScript for local inference, so you do not need Python or a GPU.

```powershell
npm.cmd install --no-save --package-lock=false node-llama-cpp@3.22.4
curl.exe --fail --location "https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf" --output "models/qwen-base.gguf"
node scripts/local-model.js "qwen2.5:0.5b=models/qwen-base.gguf" "procurement-local=models/qwen-base.gguf+models/procurement-adapter.gguf"
```

If Ollama is already running, exit it before starting this service, since both use port 11434. In the browser, click **Refresh installed local models** and select **procurement-local**. The included `models/adapter_model.safetensors` and `models/adapter_config.json` are also usable as a PEFT adapter with the original Qwen base model. Keep the downloaded base model out of Git.

## Use Ollama for untrained model comparisons

1. Install [Ollama for Windows](https://ollama.com/download/windows). Download the model while online with `ollama pull qwen2.5:0.5b`.
2. Keep Ollama running. For a strictly offline demo, disconnect after the download. The Express app uses only the loopback Ollama endpoint. Use a local tag and keep Ollama cloud features disabled when connecting to the internet.
3. Open the app. Click **Refresh installed local models** next to **Engine**, and choose `qwen2.5:0.5b`. This is the **untrained small-model comparison** for this project. It can take time on the first request.
4. For the untrained large-model comparison, download `ollama pull qwen2.5:7b` and use the same evaluation command below. Model size on disk and runtime memory depend on the tag's quantisation.

The app always checks the selected acronym key or sentence ID against its own candidate list before using it. Its source-mismatch test checks exact sentence membership after whitespace normalisation. It cannot detect a misleading omission or changed emphasis.

## Reviewer command-line demo

Keep `npm start` running. A reviewer can run `python demo.py` for the acronym example or `python demo.py --task summary` for the benchmark passage. Add `--model procurement-local` when the trained model service is running.

## Reproduce the evaluation

```powershell
npm test
npm run evaluate
npm run evaluate -- qwen2.5:0.5b qwen2.5:7b
```

The script writes `reports/evaluation.json` with per-item results, system details, acronym exact match, ROUGE-1 F1, summary length checks, source mismatch, key sentence coverage and model decode speed. To evaluate the included adapter with the CPU model service running, use `npm run evaluate -- qwen2.5:0.5b procurement-local`. See [REPORT.md](REPORT.md) and [MODEL_CARD.md](MODEL_CARD.md) for evidence and limitations.

## Repeat training in Colab

The web app stays in JavaScript. Python is used for offline model training. The dataset provided here is a small synthetic prototype. Expand it with independently sourced and labelled examples before treating it as a domain model.

In the project folder run `node scripts/export-training.js`. It writes `model-output/train.jsonl`. The included adapter was produced with `--cpu --epochs 1` from this data. The Colab instructions below exercise the CUDA path instead. In Colab, enable a GPU runtime, upload `train.jsonl`, `scripts/train.py` and `scripts/requirements-training.txt`. Run the following in notebook cells:

```python
!pip install -r requirements-training.txt
!python train.py --data train.jsonl --output model-output --merge
```

The script trains a QLoRA adapter on a CUDA runtime, writes loss logs, and saves both the adapter and merged weights with `--merge`. A CPU-only LoRA run is also available with `--cpu`. Training and model download may require connectivity. Inference after setup is local. For offline deployment, use the upstream [llama.cpp conversion and quantisation instructions](https://github.com/ggml-org/llama.cpp/tree/master?tab=readme-ov-file#prepare-and-quantize) to convert the merged folder to a 4-bit GGUF, then create an Ollama Modelfile:

```text
FROM ./procurement-q4_k_m.gguf
```

Run `ollama create procurement-local -f Modelfile`, refresh the app's model list, and select `procurement-local`. Document your measured memory and CPU speed before claiming assignment targets.

## Before submitting

Review the data and labels yourself and document the examples that you personally added or changed. Keep the work you can explain, particularly the change from raw input to Express response and the reasons for ambiguous or incomplete results. Disclose where you used AI assistance. The college brief accepts a clearly documented partial submission. Keep evaluation evidence and measured results with the exact checkpoint used. Only use publicly released administrative material.
