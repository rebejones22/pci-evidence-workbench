# Security and safe use

This is an educational, synthetic-only sample, not a production security product.
Keep the web server bound to loopback. Do not expose it through a public host,
tunnel or reverse proxy. Demo role selection and QSA grants are not authentication.
Anyone with access to the local workspace can read or edit its state.

Never enter cardholder information, customer records, credentials or sensitive
business data. The illustrative forbidden-field check is not DLP. SHA-256 hashes
are not signatures; the local ledger is not tamper-proof. Foundry prompts and JSON
validation do not guarantee accurate answers or prevent all prompt injection.

The portal's automatic agent setup uses a separate user-assigned managed identity
with project-scoped Foundry User, not a read-only evidence identity. The deployment
script can create agent versions but does not invoke models or supply tools.
Its temporary container and file share request automatic cleanup; the dedicated
storage account, identity and role remain until the demo group is deleted. Restrict who can
assign that identity, and do not attach it to unrelated workloads.
Its supporting Azure Files mount requires Shared Key access. The template
explicitly enables it only on a dedicated `stpci...` bootstrap storage account,
with HTTPS-only traffic, TLS 1.2 minimum and anonymous blob access disabled.
The deployment principal must be allowed to list that account's keys; the key
is resolved at deployment time for the script's storage settings, not included
in repository files, configured user-script environment variables or deployment outputs.
Do not use this account for evidence or production data. Where storage policy
prohibits keys, set `deployAgents=false` and create the agent versions from the
terminal using Entra authentication instead. No subscription policy is changed
or exempted. Skipping the bootstrap does not delete resources or permissions
left by an earlier deployment.

No formal security audit or production support commitment is implied.
See [the architecture and threat model](docs/architecture.md) for trust boundaries
and known residual risks.

Do not post exploitable vulnerabilities, secrets or real evidence in a public
issue. Once the repository is published, use its Security > Report a vulnerability
option if enabled. If no private reporting channel is enabled, do not disclose the
details publicly; the publisher must establish a private channel first.
