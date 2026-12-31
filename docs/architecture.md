# Architecture: interpretation is not authority

## Why this design exists

In an evidence workflow, a persuasive explanation is not proof of control
operation. The reference implementation separates read-only observations,
deterministic workflow authority, advisory model output and human decisions.

![ControlBeacon as-defined deployment architecture](diagrams/pci-demo-architecture.svg)

[Editable Excalidraw source](diagrams/pci-demo-architecture.excalidraw)

The diagram depicts the portal Bicep deployment path as defined, not an
inventory or proof of deployment. Azure integration and agent bootstrap are
optional; the workbench runs locally. Foundry CLI sign-in and the current
versions of the four agents were checked read-only, but model execution was
not verified. These checks do not establish deployment or end-to-end telemetry.
Production capabilities shown in the diagram are proposed, not implemented.

Separately, the Azure portal inventory observed on 2026-12-30 in
`rg-pci-evidence-demo` listed a Foundry account, Foundry project
`pci-evidence-demo`, Application Insights, Log Analytics workspace and action
group. These resources were in Central US, except the global action group;
telemetry wiring was not verified. This historical inventory is not a
verification of the diagram's complete deployment.

```text
Read-only synthetic source fixtures
               |
      Collector + snapshot hashes
               |
      Deterministic control checks ----> local ticket + simulated owner task
               |
      Optional Foundry advisory chain
      Collector -> Tester -> Drafter -> Liaison
               |
      Validated draft -> HUMAN owner review / attestation
               |
      Point-in-time package -> INDEPENDENT QSA -> information request
               |
      Local JSON state and activity ledger (not tamper-proof)
```

`server.js` serves the UI on loopback. `src/workflow.js` holds transitions;
`src/foundry.js` handles cloud authentication, input minimization, model calls
and output validation. The fixture reader has no source-write API.
There is no hosted web tier or real production evidence pipeline.

## Contracts and invariants

| Boundary | Contract |
|---|---|
| Collection | Three synthetic observations; requirement, source, timestamp, payload and hash. One illustrative forbidden-field rejection. |
| Testing | Explicit fixture checks for 6.4.3, 8.4.2 and 11.6.1. Open exceptions are deduplicated per requirement. |
| Inference | Fixed four-agent chain. Maximum 1,800 output tokens per inference request, no tools, no automatic inference retries. |
| Model result | Only `summary`, `evidenceIds`, `findings`, `riskDraft`. References must resolve to supplied evidence; tester findings must match the requirement's snapshot. |
| Remote version | Resolve the active version, check instructions/model/tools against the local definition, then pin that version for the request. This is not a complete remote configuration attestation. |
| Risk review | A model draft has no approval authority. An approved analysis cannot be overwritten by a new model draft. |
| Attestation | Owner demo role, latest passing result and matching evidence less than 24 demo hours old. Only then can a ticket resolve. |
| Package | Point-in-time local snapshot with disclosed gaps. Later decisions do not rewrite it. |
| QSA | Explicit package grant, two demo days, independent questions and recorded downloads. Not identity security. |

Model output shape validation does not establish semantic accuracy. A valid
evidence ID can still accompany an incorrect interpretation. Prior agent outputs
are untrusted commentary, never primary evidence or approval.

## Alternatives and tradeoffs

| Decision | Alternative | Why / cost |
|---|---|---|
| Deterministic workflow authority | Let the model decide all transitions | Reproducible gates; sacrifices adaptive planning and broad autonomy. |
| Four prompt agents, fixed chain | One prompt or self-directed agents | Makes role contracts visible; incurs more calls and potentially propagates misleading prior commentary. |
| GPT-4.1-mini | Larger model or another family | Low-cost structured drafting candidate; no measured comparative quality claim exists yet. |
| Local JSON | Managed transactional database | Zero-service offline run; single process, no multi-user concurrency or audit integrity. |
| Loopback UI | Public cloud hosting | Avoids presenting demo roles as authentication; remote collaboration is intentionally unsupported. |
| Synthetic sources | Real payment/identity/monitoring connectors | Reproducible and shareable; cannot prove real control effectiveness or customer outcomes. |

## Threat model and residual risk

Assets include evidence integrity, human decisions, package scope and the signed-in
developer's cloud authority. Trust boundaries are the local browser/API,
filesystem, synthetic source data, remote model service and untrusted model text.

| Threat | Existing mitigation | Residual risk / required production work |
|---|---|---|
| Instructions hidden in evidence or prior output | Prompts mark data untrusted; no agent tools; deterministic authority | Prompt injection can still distort prose. Evaluate with adversarial cases. |
| Fabricated evidence or approval | Grounded ID checks, exact output fields, separate human gate | Structural checks do not prove truth; demo human identity is spoofable. |
| Leaking human notes | Outbound context omits review rationale, attestation statements and QSA questions | Fixture schema is not a general sanitizer. Never insert sensitive data. |
| Cross-origin local requests | Loopback binding, host/origin restrictions, CSP and escaped output | Local users/processes can access state. No production authorization. |
| Evidence tampering | Snapshot hashes and copies | Hashes can be recomputed; local JSON and ledger can be edited. |
| Cloud permission misuse | Entra CLI token, target tenant/subscription check, no stored app API key | The developer's identity may have broad privileges. No source connector identity is implemented. |
| Unexpected cloud charges | Explicit opt-in; bounded requests; monthly warning budget | No hard spend cap, delayed billing, partial calls still billable. |

## Failure domains and operations

Offline mode does not depend on Azure. The optional chain fails without silently
substituting simulated output. A failed later agent can leave earlier cloud calls
billed even though no complete report is committed. A fresh explicit review
repeats the chain; there is no durable checkpoint/retry orchestrator.

While a review runs, mutation requests are rejected. The server persists workflow
state with a temporary file and rename, but that is not a multi-process
transaction protocol. Restarting cannot recover an in-flight review.

Application Insights/Log Analytics resources are optional infrastructure, not
proof that the app emits correlated traces. The report stores real latency,
token counts, response IDs and version references locally. A scalable production
version needs authenticated APIs, durable storage/queues, idempotent scheduling,
connector failure semantics, least-privilege workload identities and monitored
human-approval deadlines.
