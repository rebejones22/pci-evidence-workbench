# Contributing

Start with the offline demo in [README.md](README.md), then run `npm test`.
Node.js 22+ is required; no npm install or Azure login is needed for offline work.

Keep changes focused and add tests for changed behavior. Preserve these invariants:

- All evidence is synthetic; source adapters expose no write operation.
- Model output cannot approve risk, attest, grant access or issue an assessor opinion.
- Passing a test alone does not close a remediation ticket.
- Model failures must not silently become simulated successes.
- Do not add a dependency unless the change actually requires it.
- Never publish `.local`, `.azure`, tokens, account details, real evidence or human review notes.

The GitHub workflow runs only offline tests; it never provisions Azure or requests
cloud credentials. Cloud integration checks are opt-in and may incur costs.
For a bug report, include Node/OS versions, offline versus live mode, reproduction
steps and expected/actual behavior. Redact tenant/subscription IDs and model payloads.

See [SECURITY.md](SECURITY.md) for private vulnerability reporting.
