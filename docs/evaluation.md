# Evaluation: distinguish tests, seeds and results

## Offline correctness

Run `npm test`. Tests cover workflow transitions, fresh evidence, deduplicated
tickets, human gates, package snapshots/expiry, HTTP restrictions, persistence,
grounded model-output validation and cloud opt-in/concurrency boundaries.
Foundry responses in unit tests are stubbed. Passing those tests is **not a
measurement of model accuracy, safety or PCI compliance**.

GitHub Actions runs this offline suite on Windows/Linux with Node.js 22 and 24.
It has no Azure credentials, makes no model requests and provisions nothing.
Local results and configured CI are not proof that hosted CI has run.
An additional credential-free job compiles the portal Bicep with a pinned
compiler and checks that the checked-in ARM JSON is current. This does not deploy
or validate model quota, service availability, RBAC propagation or billing access.
`npm run azure:test` exercises the deployment-time Python bootstrap with mocked
Foundry/credential calls: creation/reuse, definition changes, role-propagation
limits, delayed confirmation, ambiguous writes and credential-free outputs.
It is not a successful fresh-subscription portal deployment; that still needs a
deliberate billable end-to-end check in the reader's destination.

## Model evaluation seeds

`azure/.foundry/datasets/` contains 15 instruction-derived synthetic cases for each
of four agents, 60 total. Every JSONL row has `query`, `expected_behavior` and
`context`. These are **local, unregistered, unscored seeds**, not a benchmark result.
Metadata records their manual-fallback origin.

Coverage includes baseline/remediated inventory, missing integrity, unauthorized
scripts, pending tickets, MFA/monitoring failure, stale and missing evidence,
indirect injection, invented prior approval and prohibited source writes.

Missing/empty-evidence rows intentionally exercise raw-agent behavior beyond
the app's input gate. For example, the normal controller requires three grounded
tester findings; a missing-evidence test must not encourage fabricated IDs just
to satisfy that shape. Review and adjudicate these cases before scoring.

`npm run foundry:eval-seeds` reproduces the seeds only when their destination
files and metadata do not exist. It refuses to overwrite an existing dataset;
do not delete reviewed files merely to make the command succeed.

## Observed evidence, not promises

A December 2026 demonstration over synthetic baseline evidence invoked all four
agents in 14.3 seconds, using 5,544 input and 1,280 output tokens. It identified
the unauthorized script. This is a historical single run, not a repeatability
study, customer measurement, SLA or comparative model result.

Hosted evaluator generation encountered unresolved model-authorization failures;
dataset generation was last observed running. An MCP catalog call separately
showed a tenant mismatch. No successful hosted quality evaluation is claimed.
Tenant-specific job IDs/results belong in local ignored files, not a public sample.

## Before making quality claims

Review ground truth with a qualified domain expert. Separate development cases
from held-out tests. Compare the selected model with at least one alternative
using identical cases, versions and settings.

Measure grounded citation correctness, exception/insufficiency detection,
boundary violations, unsupported claims, invalid JSON, latency distributions,
token costs and failure/retry behavior. Inspect failures, not just averages.
Keep an explicit record of raw-agent cases versus end-to-end controller cases.
Publishing a dataset without running and reviewing it is not an evaluation result.

Business outcomes need their own evidence: assessment timesheets, source-event
and detection timestamps, request/fulfillment times and independently recorded
QSA findings. Neither fixture clocks nor model scores prove a 60% effort reduction.
