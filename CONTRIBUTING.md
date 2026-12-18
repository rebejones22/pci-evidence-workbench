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

The GitHub workflow runs offline tests and compiles the portal template; it never
provisions Azure or requests cloud credentials. Cloud integration checks are
opt-in and may incur costs.

If you change Bicep or `azure/azure.yaml`, regenerate the checked-in portal ARM
template. Install Azure CLI and Bicep **v0.36.1** (the version pinned in CI), then:

```powershell
$env:AZURE_BICEP_USE_BINARY_FROM_PATH = "false"
az bicep install --version v0.36.1
npm run azure:build
```

Commit `azure/portal/agent-definitions.json` and `azure/portal/azuredeploy.json`
alongside their source changes; do not edit generated JSON manually. The generator
imports the same definitions as the local client. CI runs `npm run azure:check`
to detect source/artifact drift. Compilation is local and needs no Azure sign-in. Updating the compiler
requires updating the CI pin and regenerating the template together.

For changes to `azure/portal/bootstrap-agents.py`, run `npm run azure:test`.
These additional mocked tests require Python 3.12+ but no third-party packages,
Azure credentials or inference. Python is not required for the local web demo
or `npm test`. Keep the embedded script's LF endings enforced by `.gitattributes`
so generated shell/Python content is identical on Windows and Linux.

For a bug report, include Node/OS versions, offline versus live mode, reproduction
steps and expected/actual behavior. Redact tenant/subscription IDs and model payloads.

See [SECURITY.md](SECURITY.md) for private vulnerability reporting.
