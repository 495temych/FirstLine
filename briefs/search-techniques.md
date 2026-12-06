# Search techniques, for How it works

Notes for the knowledge-base section of How it works (The agent and Knowledge base › Retrieval). Each technique gets a plain name first, the technical one second, one line on what it does, and what we measured. The page shows the mechanism, such as a query and its ranked guides, not a paragraph about it (`docs/EXPLAINABILITY.md`).

Measured on 19 November 2026, offline at CHF 0, on chat requests (40), desk tickets (129) and unfamiliar problems (52). "Right" means the right guide on chat requests and desk tickets, and no guide at all on unfamiliar problems.

## In use

### Search by meaning (dense embeddings)

The request and every guide section become vectors, and the closest sections win, so "my screens go dark" can find "monitor not detected" with no shared words. Since 19 November 2026 the model is OpenAI's `text-embedding-3-small`, hosted, which reads German; `all-MiniLM-L6-v2` on this machine stays for tests.

- Hosted: chat requests 36/40 (the right guide for 28 of the 34 that have one), desk tickets 128/129, unfamiliar problems 52/52.
- Local, before: chat requests 28/40, desk tickets 129/129, unfamiliar problems 50/52. It read English only, so German requests missed ("Mein Bildschirm spinnt seit gestern").

### The match bar (thresholds and margin)

A guide counts only if it scores high enough on its own, or reaches a lower score and clearly leads the next guide: 0.58, or 0.35 with a 0.06 lead, for the hosted model (0.52, or 0.40 with 0.15, for the local one). Each model needs its own bar. Otherwise the agent gets no guide and hands the request over. This keeps it from fixing a problem it has no guide for.

- Lowering the bar finds a few more guides on chat requests (up to 35/40) but matches up to 36 of 52 unfamiliar problems to the wrong guide. The bar stays.

### Search again in its own words (query rewriting)

When the first search finds nothing or a guide that doesn't fit, the Assistant's loop rewrites the request as a technician would search, in English, and calls `search_kb` once more (`agent/investigate.md`). Before the instruction it did so on only 4 of 12 misses.

### Hosted, multilingual embeddings (embedding API)

The text goes to OpenAI's embedding API instead of a model on the machine. It reads German, keeps PyTorch out of the deployed container and lets every replica share one index. The cost: a network call per search, about USD 0.0007 to embed every guide and test request, and request text leaving for the US. Production would use Azure OpenAI in Switzerland North (`docs/SWISS.md`).

## Measured, not adopted

### Keyword search beside meaning (hybrid search: BM25 sparse vectors, fused with dense)

Exact words count as well as meaning, which helps error codes and product names such as `0x80070005` or `Notepad++`. Qdrant can hold both vectors and fuse their rankings in one query.

- Chat requests 30–34/40, but unfamiliar problems fall to 19–46/52: shared everyday words such as "laptop" or "update" pull in the wrong guide. Chat requests rarely carry error codes, so it doesn't pay here. Worth trying again on desk tickets with real error codes.

## Proposed

### Re-ranking the best few (cross-encoder reranker)

A second, slower model reads the request beside each of the top few sections and scores them again. It often fixes near misses such as the admin-rights policy beating the install guide. Not measured yet.

## Not search, but the same section

### Prompt caching

The instructions and tool definitions, about 4,900 tokens, are the same on every request. A provider can cache them, so later requests pay a fraction for that part. It matters for Claude Sonnet and GPT-6.1 Terra, not for Gemini Flash-Lite.
