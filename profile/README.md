<p align="center">
  <img src="banner.png" alt="GIKSN Research: rebuilding the AI stack from first principles, in public" width="100%">
</p>

# GIKSN Research

An independent research lab rebuilding the AI stack from first principles, in Rust, in public.

We build the systems underneath AI products: the runtime that keeps an agent alive through a crash, the engine that turns model weights into a service, and the kernels that make it fast. Every one starts as a public design and ends as a public write-up, including the parts that didn't work.

[Website](https://www.giksn.com) · [Papers and write-ups](https://www.giksn.com) · [X](https://x.com/giksnresearch) · [Contributing](https://github.com/GIKSN-RESEARCH/.github/blob/main/CONTRIBUTING.md)

## Open Build AI

Open Build AI is our open-source program. Projects are built in this order:

| | Project | What it is | Status |
| --- | --- | --- | --- |
| 1 | **[ThinkGraph](https://github.com/GIKSN-RESEARCH/thinkgraph)** | A durable agent framework in Rust | Research and design |
| 2 | **[Inference engine](https://github.com/GIKSN-RESEARCH/inference)** | An LLM inference engine in Rust, from GPU kernels up | Research |
| 3 | **ThinkGraph for Go** | A native Go implementation built from the same spec | Planned |

Nothing here is production-ready yet. Each project page says exactly what exists and what is still a plan.

### ThinkGraph

A durable agent framework for agents that run for minutes or hours, call tools, wait for a human to approve something and survive a crash without losing their place.

- **Typed tools.** Write a Rust function and get its schema for free. The model's arguments are parsed into your types, and a mistake comes back as an error the model can read and fix.
- **A durable graph runtime.** Typed state with per-field merge rules, a checkpoint after every step, and interrupts that pause a run until a person answers. The run resumes from the same point, even on another machine.
- **A ready-made agent.** Middleware hooks wrap every model call and every tool call, for retries, approvals, trimming and guardrails.
- **Streaming.** State, updates, model tokens and your own progress events, all as they happen.
- **An agent server.** Assistants, threads, runs and streams over HTTP, published as an OpenAPI spec so anyone can build a frontend for it.
- **Standard plumbing.** OpenTelemetry traces, and any OpenAI-compatible model API.

**Why the name.** Agents think, and ThinkGraph is the structure that thinking runs on: a graph where every step is a node, every node is checkpointed, and a run can stop, wait for a person and pick up again exactly where it left off.

### Inference engine

An LLM inference engine built one tested layer at a time:

- GPU kernels written in CUDA C++, tested against a CPU reference, then ported to Rust-native kernels
- a model runtime that loads safetensors weights
- a paged KV cache
- a continuous-batching scheduler
- an OpenAI-compatible streaming server

Around it sit a correctness suite that checks every layer against a reference implementation, a benchmark harness and a memory and cost calculator. The first target is a single consumer GPU with 8 GB of memory.

Research issues are open now. Building starts once ThinkGraph's core is in place.

## How we work

```mermaid
flowchart LR
  A[Design paper] --> B[RFP]
  B --> C[Research and experiments]
  C --> D[Code]
  D --> E[Write-up]
  E -. next milestone .-> A
```

- **Designs before code.** Every component starts as a public design that anyone can challenge while it is still cheap to change.
- **Correct before fast.** Nothing counts as working because its output looks right. It counts when it matches a reference, and every later optimisation has to keep matching it.
- **Every number is reproducible.** Published results come with the hardware, versions, configuration, raw data and the command that produced them.
- **Negative results get published.** A slower kernel or an abandoned design teaches as much as a win.
- **Plans are never presented as results.** If a plan changes, we say so and say why.

## Contribute

Most of the work needs no GPU. For the parts that do, free Kaggle GPUs cover a lot, and every repo explains how to use them.

There are four ways to contribute:

| Kind | What you produce |
| --- | --- |
| Research note | A sourced write-up that answers a question we need answered before building |
| Experiment | A measurement anyone can rerun: script, raw results and environment |
| Request for Proposal (RFP) | A design proposal, discussed in the open and decided in writing |
| Code | An implementation of an accepted design, with tests |

To get started:

1. Pick a project and read the **Start here** issue pinned in its repository.
2. Browse [good first issues across the org](https://github.com/issues?q=org%3AGIKSN-RESEARCH+is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) or [everything that needs help](https://github.com/issues?q=org%3AGIKSN-RESEARCH+is%3Aissue+is%3Aopen+label%3A%22help+wanted%22).
3. Claim an issue before you start, open a pull request that links it, and sign off your commits.

Read the [contribution guide](https://github.com/GIKSN-RESEARCH/.github/blob/main/CONTRIBUTING.md) for the full process. [MAINTAINERS.md](https://github.com/GIKSN-RESEARCH/.github/blob/main/MAINTAINERS.md) lists what maintainers owe contributors in return, including review times. Questions go in each repository's Discussions.

## Research areas

GIKSN Research works across four areas. Open Build AI sits in the first two today.

| Area | Focus |
| --- | --- |
| **AI** | Agents, model serving and the software around models |
| **Hardware** | GPU architecture, kernels and performance modelling |
| **Deeptech** | Frontier technology research beyond today's AI stack |
| **Distributed systems** | Scheduling, durable execution and systems that keep running when parts fail |

Papers and write-ups for every area are published at [giksn.com](https://www.giksn.com).

## Project health

- [Code of Conduct](https://github.com/GIKSN-RESEARCH/.github/blob/main/CODE_OF_CONDUCT.md)
- [Security policy](https://github.com/GIKSN-RESEARCH/.github/blob/main/SECURITY.md): report vulnerabilities privately, never in public issues
- **Licence:** every project is dual licensed under MIT or Apache-2.0, at your option

---

<sub>GIKSN Research · building in public · [giksn.com](https://www.giksn.com) · [@giksnresearch](https://x.com/giksnresearch)</sub>
