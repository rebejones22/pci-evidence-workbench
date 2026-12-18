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
Its temporary container/storage resources request automatic cleanup; the identity
and role remain until the dedicated demo group is deleted. Restrict who can
assign that identity, and do not attach it to unrelated workloads.
Its supporting Azure Files mount requires Shared Key access. Where storage
policy prohibits keys, set `deployAgents=false` and create the agent versions
from the terminal using Entra authentication instead. The sample does not
disable that policy or enable Shared Key. Skipping the bootstrap does not
delete resources or permissions left by an earlier deployment.

No formal security audit or production support commitment is implied.
See [the architecture and threat model](docs/architecture.md) for trust boundaries
and known residual risks.

Do not post exploitable vulnerabilities, secrets or real evidence in a public
issue. Once the repository is published, use its Security > Report a vulnerability
option if enabled. If no private reporting channel is enabled, do not disclose the
details publicly; the publisher must establish a private channel first.
