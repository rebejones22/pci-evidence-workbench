# Agent security: demo safeguards and production recommendations

The workbench is a synthetic, local demo, not a production security product
or a PCI DSS assessment. Its core design principle is that AI assists with
interpretation; deterministic checks govern the workflow, people make
decisions, and the QSA retains independent judgment.

## What the demo implements

- **Authentication for optional Foundry calls:** The application obtains a
  Microsoft Entra access token through the signed-in Azure CLI account rather
  than storing a Foundry API key. It checks the configured tenant and
  subscription and uses a validated HTTPS project endpoint. A stolen token or
  compromised developer account could still be misused, and that account may
  have broader access than the demo needs.
- **Bounded agents:** A fixed four-agent chain has no agent tools or
  source-system write access. Agents cannot approve risks, attest, grant access
  or override deterministic control status. The evidence sources are synthetic,
  read-only fixtures.
- **Untrusted inputs and outputs:** The prompts treat evidence and previous agent
  outputs as untrusted data. The controller checks the active agent's
  instructions, model and tools, pins the checked version, validates output
  structure and checks evidence references. These checks do not prove semantic
  accuracy or immunity to prompt injection.
- **Local safeguards:** The application binds to loopback and limits browser
  origins. Demo role switching is not authentication; local users and
  processes can access the local state, and its ledger is not tamper-proof.
- **Data minimization:** The outbound review context excludes owner review
  rationale, attestation statements and QSA questions. Its fixture-specific
  filter is not general-purpose data loss prevention; do not enter real
  sensitive data.

The Foundry API path does not use a stored application API key. Separately,
the optional Azure deployment bootstrap uses a dedicated storage account with
Shared Key enabled for its Azure Files mount. See the
[storage-key policy guidance](azure-setup.md#storage-key-policy-failure);
do not weaken organizational policy to deploy the demo.

## What a live system would need

The following are **recommendations, not verified or implemented production
controls**:

1. **Protect credentials and identities.** Use managed identities and
   short-lived Entra tokens for workloads, with least-privilege permissions
   scoped to each service and connector. Authenticate users and require
   phishing-resistant MFA. Store unavoidable secrets in a managed secret store
   such as Azure Key Vault, rotate them and have a revocation plan.
2. **Constrain agent actions.** Keep integrations read-only where feasible.
   Enforce authorization outside the model, require explicit human approval for
   sensitive actions and validate inputs, outputs and tool requests.
3. **Protect evidence and networks.** Minimize sensitive data sent to models;
   apply appropriate classification, encryption, retention and access controls.
   Restrict network paths and use protected, durable evidence and audit storage.
4. **Detect and respond.** Monitor workload identities, agent activity and
   configuration changes; alert on suspicious behavior. Test incident
   response, credential revocation and recovery, and routinely evaluate
   prompt-injection and other abuse scenarios.

Resource presence alone does not demonstrate that telemetry, alerts, agent
readiness or these production controls are configured and working. See the
[architecture threat model](architecture.md#threat-model-and-residual-risk)
and [safe use and vulnerability reporting](../SECURITY.md).
