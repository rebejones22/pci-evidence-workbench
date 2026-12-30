# PCI Evidence Workbench

**AI drafts. Deterministic checks govern. Humans attest. The QSA judges.**

A runnable reference implementation exploring continuous PCI DSS 4.0.1 evidence
through four bounded agent roles. Built as an Azure Master Architect capstone,
packaged so another practitioner can run the scenario without Azure, then
optionally connect real Microsoft Foundry prompt agents.

**Synthetic data only. Not a PCI assessment, certification, or production-ready
security product.** Keep the application on localhost. Demo role switching is
not authentication.

## Run in two commands

Install **Node.js 22 or later**, download or clone this repository, and open a
terminal in its root:

```powershell
npm test
npm start
```

Open **http://127.0.0.1:4173**. No npm install, API key, Azure subscription or
internet connection is needed for offline mode. Keep the terminal running.
Stop it with Ctrl+C. If the port is occupied:

```powershell
$env:PORT = "4174"
npm start
```

State persists in `.local\state.json`, excluded from Git. **Reset demo data**
clears the scenario's evidence and decisions. Use one server process per workspace.
Do not enter real information in the review fields.

## The scenario

A fictional payment processor wants evidence throughout the year rather than
an assessment-time scramble. Its synthetic inventory contains an unauthorized
`merchant-insights.js` script. Follow it from discovery to remediation evidence,
owner attestation and an independent assessor's question.

| Role | Offline controller | Optional live Foundry review |
|---|---|---|
| Evidence Collector (L4) | Reads fixtures, rejects a forbidden field, hashes snapshots | Explains mappings and provenance |
| Control Tester (L3) | Applies explicit checks; creates local exception tickets | Provides advisory, evidence-referenced findings |
| Risk Analysis Drafter (L2) | Produces a transparent template | Produces a structured draft for human review |
| Assessor Liaison (L1) | Snapshots packages and tracks information requests | Explains readiness and disclosed gaps |

L1-L4 are the case study's labels, not a standardized autonomy certification.
The live review is a fixed controller-orchestrated chain, not self-directed
multi-agent planning.

## Try the important boundary

1. **Collect evidence**, then **Run control tests**. Inspect the 6.4.3 exception.
2. **Draft risk analysis**. Switch to **Control owner** to review it.
3. As **Demo operator**, **Load remediated fixture**, collect and retest.
4. Notice that the ticket is **still open**. A passing test is not an attestation.
5. As owner, attest to the fresh passing evidence. Only then does the ticket close.
6. Prepare a package, explicitly grant QSA access, and request more information
   as **Independent QSA**.

Full steps, presenter cues and failure recovery: [demo guide](docs/demo-guide.md).

## What is real, and what is simulated?

| Implemented | Not implemented / not claimed |
|---|---|
| Runnable UI, persistent local workflow, tests and evidence hashes | Production authentication, immutable audit storage, concurrent database |
| Optional four real Foundry prompt agents and recorded usage/response IDs | Real Defender, Sentinel, SharePoint or Teams connectors |
| Explicit human-demo approval gates and expiring package grants | Verified owner identity or Entra guest access |
| Illustrative checks for 6.4.3, 8.4.2 and 11.6.1 | Complete PCI requirement coverage, enforced DLP or retention |
| 60 local model-evaluation seed cases | A model quality score or proven prompt-injection immunity |

The original business goals (60% effort reduction from 14,000 annual hours,
detection within a week, zero assessor-found failures and evidence on demand)
are **case-study targets, not achieved customer results**.

## Optional Azure mode

Use your own tenant, subscription and budget. Provisioning and inference are
billable; `npm start` alone does not provision anything.

### Deploy the cloud resources and agents in your subscription

[![Deploy to Azure](https://aka.ms/deploytoazurebutton)](https://portal.azure.com/#create/Microsoft.Template/uri/https%3A%2F%2Fraw.githubusercontent.com%2Frebejones22%2Fpci-evidence-workbench%2Frejone-microsoft-pci-evidence-agents-demo%2Fazure%2Fportal%2Fazuredeploy.json)

The button opens Azure's review form; **nothing deploys until you confirm**.
It creates billable Foundry/model and monitoring resources, scoped access, a
warning budget and, by default, **all four prompt agents** from the shared demo definitions.
A dedicated managed identity, bootstrap storage account and temporary Azure
Container Instance run agent setup. The container and script file share request
automatic cleanup; the storage account and identity require manual cleanup.
Supporting resources can incur charges until removed.
Budget alerts are **not a spending cap**, and demo cleanup is manual.
Check model availability/quota before deploying.

Automatic setup explicitly enables Shared Key access **only on its dedicated
bootstrap storage account**; it does not change subscription policy. If your
subscription blocks storage keys, set **Deploy Agents** to **false** and follow
the [Entra-authenticated terminal recovery](docs/azure-setup.md#storage-key-policy-failure).
Do not weaken storage policy to run this demo.

The agents have **no tools**, and setup performs no model inference.
Matching active agents are reused on reruns; changed definitions create new
versions. The web application is **still local**, not hosted by this button.
Follow the [portal deployment guide](docs/azure-setup.md#deploy-with-the-azure-portal-button)
for permissions, your user Object ID, deployment outputs and connecting the app.

[Azure setup, cost and cleanup](docs/azure-setup.md) covers a fresh environment,
Entra authentication, agent deployment and an explicit live-review opt-in.
The web application stays local even in Azure mode.

## Learn, extend and share

- [Architecture, design decisions and threat model](docs/architecture.md)
- [Agent security: demo safeguards and production recommendations](docs/agent-security.md)
- [Production scalability and regional resilience](docs/resilience.md)
- [Evaluation seeds, measured evidence and known gaps](docs/evaluation.md)
- [Publication and capstone artifact checklist](docs/publishing.md)
- [Contributing](CONTRIBUTING.md) and [safe use / security reporting](SECURITY.md)

The design lesson is not "give an LLM every permission." It is separating
evidence interpretation from authority: a convincing answer must never silently
become an owner decision, source-system write or assessor opinion.

## Repository map

| Path | Purpose |
|---|---|
| `server.js`, `public/` | Loopback HTTP API and browser UI |
| `src/workflow.js` | Fixtures, checks, tickets, human gates and package snapshots |
| `src/foundry.js`, `azure/agents.json` | Bounded live review and agent contracts |
| `azure/infra/`, `azure/azure.yaml` | Optional Foundry infrastructure and model declaration |
| `azure/portal/` | Portal entry point, bounded agent bootstrap and generated deployment artifacts |
| `azure/.foundry/datasets/` | Synthetic evaluation seeds, not scored results |
| `test/` | Offline workflow, HTTP and model-boundary tests |
| `.github/workflows/test.yml` | Offline tests on Windows/Linux and Node 22/24; portal-template sync check |

**License:** [MIT](LICENSE). Infrastructure attribution and upstream license:
[third-party notices](THIRD_PARTY_NOTICES.md). Review organizational publishing
requirements before distributing a fork.
