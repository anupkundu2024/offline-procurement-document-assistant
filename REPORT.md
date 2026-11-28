# Prototype evaluation report

## Task and method

The application expands ten procurement acronyms and produces an extractive summary of at most 120 words. The baseline checks context with JavaScript rules. It ranks complete source sentences by non-stopword frequency and returns selected sentences in source order. The local model path selects from the same candidate list. JavaScript controls the final word budget and validation.

## Data and split

- Glossary reference: [Defence Acquisition Procedure 2020](https://www.ddpmod.gov.in/sites/default/files/DAP%202020%20%2011%20Nov%202021_0.pdf), published by the Ministry of Defence. The glossary is a small set of factual labels and paraphrased meanings, also informed by the campus brief. No PDF text is bundled or scraped. The site was consulted on 26 November 2026. Check the applicable reuse terms before including real passages.
- The prototype uses original synthetic administrative scenarios and AI-assisted draft labels. There are 80 acronym and 20 summary test items, plus 20 explicit scope checks. The summary passages reuse neutral administrative background paragraphs. They have two annotated key sentences each. Exact-match accepts only the expected expansion for that context, including an empty match where the term should remain unresolved.
- The training exporter writes 30 separately authored synthetic training inputs. It checks exact duplicate training inputs and compares normalized training strings to test strings with exact matching and a token-set Jaccard threshold of 0.85. That check cannot prove the absence of semantic overlap. The glossary and domain are intentionally shared. Candidate labels should be reviewed before submission. The benchmark gives prototype diagnostics and should not be treated as a representative public-document evaluation.
- Qwen2.5-0.5B-Instruct is an open-weight model under Apache 2.0. See the upstream model card for the original weights and terms. Training examples here do not reproduce the government PDF.

## Measured evaluation

| Engine | Acronym exact match | Ambiguous exact match | ROUGE-1 F1 | Key sentence coverage | Mean CPU decode tokens/s |
|---|---:|---:|---:|---:|---:|
| JavaScript rules | 95.0% | 90.0% | 0.127 | 12.5% | — |
| Qwen2.5-0.5B untrained, Q4_K_M | 92.5% | 87.5% | 0.157 | 22.5% | 33.0 |
| Qwen2.5-0.5B with included LoRA, Q4_K_M base | 95.0% | 90.0% | 0.157 | 22.5% | 30.6 |

| Qwen2.5-7B untrained, Q2_K | 95.0% | 90.0% | 0.156 | 0.0% | 5.8 |

All four engines returned only source excerpts on the 20 summary items and stayed within 120 words. The common scope gate refused all 20 explicit test prompts. CPU decode speed counts tokens generated after the first, excluding prompt processing. These measurements used the bundled node-llama-cpp service on Linux. See `evidence/small-model-evaluation.json` for the system details and item-level outputs.

The completed 7B comparison used a Q2_K checkpoint with a 2,048-token CPU context. See `evidence/large-model-evaluation.json` for item-level evidence. The 7B engine missed all annotated key sentences on this synthetic summary set. Its ROUGE-1 score still reflects overlapping words from other source sentences.

## Error analysis and limitations

Some non-procurement uses pass the context rules because a sentence happens to contain words such as “committee”, “policy” or “acquisition”. Those failures are visible in the per-item JSON. Both small-model runs recovered more annotated key sentences than the JavaScript ranker. The adapter matched the JavaScript acronym score and did not improve the base model’s summary metrics. In the JavaScript and both 0.5B runs, 15 of 20 summaries missed both annotated key sentences. The small models recovered both sentences in four cases that share the same placement of the decision section, suggesting sensitivity to position in this synthetic set. Exact extraction helps verify the output and still allows misleading omissions. The 20 scope prompts check known phrases only. Paraphrases and incomplete context can bypass the guard. Use the system as a document reading aid and check results against the source.

AI assistance generated the initial code, prototype data, documentation and evaluation scripts. Review and disclose your own additions before submission.

## Training and runtime notes

The adapter was trained locally with Qwen2.5-0.5B-Instruct, rank 8, LoRA projection targets `q_proj` and `v_proj`, and nominally one CPU epoch. The trainer logged seven optimizer updates, a mean training loss of 0.377 and 38.3 seconds of training time. Training loss measures fit to the training examples. The benchmark is the check for behaviour on separate inputs.

The deployed adapter is supplied in GGUF and PEFT formats. The base checkpoint used for local inference was the official Qwen Q4_K_M GGUF, 491,400,032 bytes. A two-request smoke test for the trained adapter peaked at 946,080 kB of CPU-process resident memory on this Linux environment (VmHWM). The 8 GB GPU target, the 4-bit quality trade-off against full-precision inference and performance on the target Windows laptop were not measured here.

The browser demo and HTTP API ran in Linux. The user supplies the downloaded base model for the offline model demo. The base and large checkpoint are downloaded once and are independent of the application source.
