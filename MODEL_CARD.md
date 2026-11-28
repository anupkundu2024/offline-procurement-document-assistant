# Procurement sentence and acronym selector

**Purpose** — Help readers inspect public administrative procurement text by identifying supported glossary terms and selecting source sentences.

**Base model** — [Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct), Apache 2.0. The app also offers a deterministic JavaScript baseline. Local model runs require a compatible local model runtime.

**Training data** — Prototype English dataset exported by `scripts/export-training.js`. It contains 20 acronym examples and 10 extractive summary examples. Inputs and labels are synthetic and AI-assisted. Expected model output is a JSON list of allowed keys or sentence IDs.

**Evaluation** — On the synthetic benchmark, the included adapter obtained 95.0% acronym exact match and 90.0% on ambiguous cases. Summary ROUGE-1 F1 was 0.157 and key sentence coverage 22.5%. See [REPORT.md](REPORT.md) for baselines and outstanding measurements. Scope tests cover 20 explicit prompts and run before model generation.

**Limitations** — The glossary has ten acronyms. Context cues can cause false positives. Extractive summaries can miss deadlines, exceptions and other key decisions even when every sentence is from the source. Prototype testing with repeated background text does not establish performance on real document collections. The app is intended for openly published administrative material and human verification of the result.
