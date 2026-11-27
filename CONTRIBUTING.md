# Contributing to GIKSN Research

Each repository has its own `CONTRIBUTING.md` with its layout and test commands. Read that one first. This file holds the rules that apply everywhere.

## Four kinds of contribution

Code is only one of them. During the research phase it is not even the main one.

| Kind | Where it goes | How it starts | Done when |
| --- | --- | --- | --- |
| Research note | `research/notes/` | An issue using the research note form | Claims are sourced and a maintainer has reviewed it |
| Experiment | `research/experiments/` | An issue using the experiment form: the question, the hardware, the time budget | Someone else could rerun it from what is in the folder. Negative results are merged too |
| RFC (design) | `rfcs/` | A pull request adding the RFC | The comment period has closed and the decision is written at the top |
| Code | `crates/` | An issue, unless it is a small fix | CI passes, it is reviewed, and GPU results are posted if it touches the GPU |

## How work flows

- **Issue first.** Small fixes (typos, broken links, a one-line bug) can go straight to a pull request. Everything else starts with an issue so nobody does work that won't be merged.
- **Claim it.** Comment on an issue to claim it. A maintainer will assign it to you. If an assigned issue goes 7 days with no update, it is released so someone else can take it. Just say so if you need more time.
- **Designs before code.** Anything that changes a public API, a file format or the architecture needs an accepted RFC first.
- **One change per pull request.** Smaller pull requests get reviewed faster.

## RFCs

1. Copy `rfcs/0000-template.md` to `rfcs/NNNN-short-title.md`, using the next free number.
2. Open a pull request. Its status starts as `Draft`.
3. When the author says it is ready, a maintainer marks it `Final comment period`. Comments stay open for 7 days.
4. A maintainer records `Accepted` or `Rejected` at the top with the reason, and merges it either way. Rejected RFCs are kept on purpose.

## Experiments

Every experiment folder contains:

- `README.md`: the question, the setup, the result and what it means
- the script or notebook that produced the result
- `results.json` with the raw numbers
- `env.txt` with the hardware, driver, CUDA version, OS, toolchain and library versions

If it ran on Kaggle, link the exact notebook version and also commit an exported copy. A number with no way to reproduce it will not be merged.

## Code standards

- `cargo fmt --all` and `cargo clippy --workspace --all-targets -- -D warnings` must be clean.
- New behaviour comes with tests.
- `unsafe` is allowed only in crates that are marked for it. Every `unsafe` block needs a `// SAFETY:` comment explaining why it is sound.
- Pull request titles follow Conventional Commits (`feat:`, `fix:`, `docs:`, `research:`, `rfc:`, `test:`, `refactor:`, `perf:`, `chore:`). We squash-merge, so the title becomes the commit message and the changelog line.

## GPUs and CI

CI runs on GitHub's free runners, which have no GPU. Every CPU code path must pass CI. GPU tests sit behind the `gpu` Cargo feature and never run in CI. If your change touches the GPU, run the GPU tests yourself, or ask a maintainer to, and paste the output and hardware into the pull request.

Look for the `no-gpu-needed` label. Most issues carry it.

## AI tools

You can use AI tools. You are responsible for every line you submit: you must understand it, have run it, and be able to answer review questions about it. Pull requests that look generated and unreviewed will be closed.

## Sign-off

We use the [Developer Certificate of Origin](https://developercertificate.org/) instead of a CLA. Sign off every commit:

```bash
git commit -s -m "fix: handle empty prompts"
```

## Licence

Unless you explicitly state otherwise, any contribution you intentionally submit for inclusion in the work, as defined in the Apache-2.0 licence, shall be dual licensed as MIT OR Apache-2.0, without any additional terms or conditions.

## Reviews

The project currently has one maintainer. Expect a first response within 3 working days. If you have heard nothing after that, comment on the pull request and say so.

## Talking

Use GitHub Discussions for questions and design conversation. Decisions are made and recorded on GitHub, in issues, RFCs and pull requests.
