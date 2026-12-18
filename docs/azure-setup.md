# Optional Azure Foundry setup

**Billable and optional.** Complete the offline walkthrough first. Nothing in
this guide deploys the unauthenticated web UI to Azure. Use a dedicated demo
resource group and synthetic data; do not reuse payment-production resources.
Commands below use PowerShell.

## Prerequisites

Install Node.js 22+ and [Azure CLI](https://learn.microsoft.com/cli/azure/install-azure-cli).
The command-line provisioning route also needs
[Azure Developer CLI](https://learn.microsoft.com/azure/developer/azure-developer-cli/install-azd).
Put the tools for your chosen route on PATH. You need subscription permissions
to create a resource group and resources, assign scoped Azure roles and create
a Cost Management budget, plus model quota in the selected region.
Automatic agent setup in the portal route also needs permission to create/assign a user-assigned managed
identity, run deployment scripts, create a dedicated bootstrap storage account,
list its access keys, and create temporary Azure Container Instance resources.
Required providers include
`Microsoft.ManagedIdentity`, `Microsoft.Resources`, `Microsoft.ContainerInstance`
and `Microsoft.Storage`; register them with the appropriate subscription
permission if needed. Policies blocking public deployment-script networking,
container instances or storage can block automatic agent setup. The template
explicitly enables Shared Key on its dedicated bootstrap storage account,
even though Foundry calls use a managed identity. If storage policy blocks
keys, set **Deploy Agents** to **false** and
use [terminal recovery](#storage-key-policy-failure); do not change that policy.
No directory-wide administrative role is required by this sample.

The checked-in declaration uses GPT-4.1-mini `2025-04-14`, `DataZoneStandard`,
rate capacity 50. Availability, API versions, quotas and service behavior can
change. Verify them before deploying. US Data Zone processing is not a guarantee
that inference stays in Central US.

## Deploy with the Azure portal button

Choose **either this route or the azd provisioning route below**, not both for
the same demo. The README button opens Azure's custom deployment form using the
public repository's compiled ARM JSON template. The portal cannot deploy a
remote `.bicep` file directly; the JSON is generated from `azure/portal/main.bicep`,
which calls the existing `azure/infra/main.bicep` and its modules. The model
declaration still comes from `azure/azure.yaml`.

1. Sign in to Azure in the tenant that owns your intended subscription.
2. Obtain **your user Object ID in that tenant**. In the portal, open
   **Microsoft Entra ID -> Users -> your account -> Object ID**. Alternatively:

   ```powershell
   az login --tenant "<your-tenant-guid>"
   az ad signed-in-user show --query id --output tsv
   ```

3. Click **Deploy to Azure** in the README. Verify the directory and subscription.
   The deployment is subscription-scoped so it can create a dedicated resource
   group. The portal's deployment-location field stores deployment metadata;
   the template's **Location** parameter selects the resource/model region.
4. Review the short environment name, dedicated resource-group name, region
   (default `centralus`), **Operator Object Id**, monthly warning amount and
   optional cleanup reminder. Use your user Object ID, not an email, tenant ID,
   app/client ID or secret. The sample grants that user project-scoped Foundry
   User and grants the project identity account-scoped Foundry User; it grants no
   tenant-wide directory role. Automatic setup also creates a dedicated
   user-assigned identity with Foundry User **only on this project**.
   **Deploy Agents** defaults to **true**. Set it to **false** if storage keys
   are prohibited; this skips the entire bootstrap module, including its
   deployment script, bootstrap storage account, identity and role assignment.
5. Inspect the template and **Review + create** results. Select **Create** only
   after accepting the charges and confirming model availability/quota and your
   permissions. Partial failures can leave billable resources; review the target
   resource group even when a deployment reports failure.
6. When deployment succeeds, open its **Outputs**. Copy
   `AZURE_AI_PROJECT_ENDPOINT`, `AZURE_SUBSCRIPTION_ID` and `AZURE_TENANT_ID`.
   Keep the resource-group output for cost review and manual deletion.
   `FOUNDRY_AGENTS` lists the four verified active versions and whether each was
   created or reused when automatic setup is enabled. Otherwise it is empty and
   `AGENT_SETUP_STATUS` is `manual-required`: agents have **not** been verified
   or created by that deployment. Complete terminal setup below.

With **Deploy Agents = true**, the button creates Evidence Collector, Control Tester, Risk Analysis Drafter
and Assessor Liaison after the project/model are ready. Definitions are generated
from the same `agentDefinition` function and `azure/agents.json` used by the local
Foundry client. They remain prompt agents with no tools or source-system writes,
not independent approval authorities.

A managed-identity deployment script calls the Foundry data-plane API without
embedding an API key or user token. It reads each latest version, reuses matching
active definitions, and creates/verifies new versions only where needed.
It waits up to ten minutes for project-role propagation and bounds metadata-read
retries. Explicitly rejected 403 writes can retry; uncertain timeout/server-error
writes are **not blindly repeated**. Setup failure is not a simulated success.
Already-created agents are not rolled back if a later step fails.

A dedicated `stpci...` StorageV2 account is created with Shared Key access
explicitly enabled, HTTPS-only traffic, TLS 1.2 minimum and anonymous blob access
disabled. The script references this account and resolves its key at deployment
time for its storage settings, not source files, configured user-script environment
variables or deployment outputs. No other storage account or subscription policy
is changed. This account is for bootstrap files only, not evidence or production data.

The script service creates a temporary billable container and a file share in
that account, with cleanup requested on success **or failure** and a one-hour
script retention setting. Check that cleanup completed: policies, locks or
service failures can leave resources behind. Because Bicep supplies the storage
account, the script service removes its share, **not the account**. The account,
bootstrap identity and its project role remain in the dedicated demo group
until manual cleanup; they are not attached to the agents.
Do not delete/recreate that identity alone or attach it to unrelated workloads.
Its purpose is deployment automation, not evidence-source access.

For an explicit repair rerun, inspect existing versions and change **Agent
Bootstrap Run Id** to a new value when redeploying. A new deployment defaults to
a timestamp; the changed run ID forces the script to reread/reuse existing
agents. An inactive latest agent requires human review rather than automatic
reactivation. The script makes **no model inference calls**.

The button does **not** host the UI, configure azd state or connect production
evidence sources. Download/clone this repo, open PowerShell in its root,
and set all three outputs together:

```powershell
$env:AZURE_AI_PROJECT_ENDPOINT = "<AZURE_AI_PROJECT_ENDPOINT output>"
$env:AZURE_SUBSCRIPTION_ID = "<AZURE_SUBSCRIPTION_ID output>"
$env:AZURE_TENANT_ID = "<AZURE_TENANT_ID output>"
az login --tenant $env:AZURE_TENANT_ID
az account set --subscription $env:AZURE_SUBSCRIPTION_ID
```

No `npm run foundry:deploy` is needed after a successful automatic portal setup.
With **Deploy Agents = false**, run it once after configuring the three outputs
and signing in above. It creates real agent versions but performs no inference.
Allow time for your user role to propagate if the service reports an authorization
error. Continue directly to
[opt in to billable reviews](#4-opt-in-to-billable-reviews). Do not run
`azd provision` just to configure the client after a portal deployment.

The button uses a public raw GitHub URL. It works only after the generated JSON
is pushed to the branch referenced in the README. Fork maintainers must update
that link to their own public repository/ref; private GitHub authentication
does not carry into the portal's template download. Clicking the button on a
fork without updating the link still deploys the original repository's template.

Default costs, warning-budget limitations, schema warnings, public authenticated
Foundry endpoints and [manual cleanup](#cost-and-cleanup) apply to both routes.
The warning budget starts this month and ends three months later; it does not
delete resources or enforce a lifetime spending allowance.

### Storage-key policy failure

`KeyBasedAuthenticationNotPermitted` on `pci-agent-bootstrap` means the script's
supporting storage rejects Shared Key authentication. Azure deployment scripts
require an Azure Files mount using an account key; the managed identity used for
Foundry does not remove that requirement. A subscription policy can cause this,
but the error alone does not establish which policy or setting changed it.
See [Microsoft's storage requirements](https://learn.microsoft.com/azure/azure-resource-manager/templates/deployment-script-template#use-existing-storage-account).

The updated template explicitly enables Shared Key on its dedicated bootstrap
account. To retry automatic setup where policy permits it, redeploy the updated
template with **Deploy Agents = true**, the same environment/group/region/operator
and a new **Agent Bootstrap Run Id**. This changes neither other storage accounts
nor subscription policy. It cannot override a policy that denies key-enabled
accounts or changes the setting back to false.

If policy prohibits keys, **keep that restriction** and use the manual route
below. Do not enable Shared Key globally, add a policy exemption, delete the demo
group or run `azd provision` to repair agent creation.

For an already-failed deployment, you can finish without redeploying:

1. In the subscription's **Deployments**, open the nested subscription deployment
   **pci-evidence-infrastructure**. Confirm it **Succeeded** and read its
   **Outputs** for `AZURE_AI_PROJECT_ENDPOINT`. Obtain the subscription ID and
   tenant ID from that subscription's **Properties**. If the infrastructure
   deployment failed too, resolve that failure before continuing.
2. In PowerShell at the repository root, set those three connection values:

   ```powershell
   $env:AZURE_AI_PROJECT_ENDPOINT = "<AZURE_AI_PROJECT_ENDPOINT output>"
   $env:AZURE_SUBSCRIPTION_ID = "<subscription ID from Properties>"
   $env:AZURE_TENANT_ID = "<tenant ID from Properties>"
   az login --tenant $env:AZURE_TENANT_ID
   az account set --subscription $env:AZURE_SUBSCRIPTION_ID
   npm run foundry:deploy
   ```

3. Confirm the command reports all four agent versions. It uses your
   project-scoped Entra access, not storage keys, and performs no inference.
   This command creates new versions on each run; after a partial failure,
   inspect agent versions in Foundry before deciding whether to rerun it.

This completes agent creation but does not change the original failed ARM
deployment's status. To deploy infrastructure without the incompatible bootstrap,
use the updated template with **Deploy Agents = false**, preserving the original
environment name, group, region and operator ID. In incremental mode, this does
not delete previously created bootstrap resources or their permissions. Inspect
remaining `azscripts` resources and any `stpci...` bootstrap account for charges; follow the
dedicated group's manual cleanup guidance when the demo is finished.

## Provision with Azure Developer CLI

## 1. Select your destination

Run from the repository root. Replace the GUIDs with **your own** values:

```powershell
$tenant = "<your-tenant-guid>"
$subscription = "<your-subscription-guid>"
$environment = "my-pci-demo"
az login --tenant $tenant
az account set --subscription $subscription
azd auth login --tenant-id $tenant
Set-Location azure
azd env new $environment --subscription $subscription --location centralus
azd env set AZURE_TENANT_ID $tenant
azd env set AZURE_RESOURCE_GROUP "rg-$environment"
azd env set AZURE_AI_PROJECT_NAME "pci-evidence-demo"
azd env set AZURE_AI_DEPLOYMENTS_LOCATION centralus
azd env set ENABLE_HOSTED_AGENTS false
azd env set ENABLE_CAPABILITY_HOST false
azd env set ENABLE_MONITORING true
azd env set AZD_AGENT_SKIP_ACR true
```

When using the Microsoft Foundry Copilot skill, follow its prerequisite checks
and set `AZURE_DEV_USER_AGENT` in the current process as instructed by that skill;
do not persist that setting in the repository or azd environment.

Do not run `azd init` over this repository: infrastructure is already supplied.
Do not check in `.azure` directories. They can contain credentials and
tenant-specific deployment state.

## 2. Review costs and provision deliberately

`azure.yaml` is the model declaration's single source of truth; Bicep reads it
directly. The template creates Foundry, a model deployment, the project, scoped
roles, monitoring resources/connections, and a monthly warning budget.
This azd route does not create hosted containers, a VM, AI Search or production
connectors with the settings above; it still uses the explicit agent-definition
deployment in step 3. Only the portal route adds the temporary agent-bootstrap
container/file share, dedicated storage account and identity.

Before provisioning, review `infra/main.bicep` and `infra/budget.bicep`:
`monthlyBudgetAmount` defaults to 50 **in the subscription's billing currency**.
The default warning period begins this month and ends three months later;
it is not a resource lifetime. Set your own budget dates and cleanup reminder
through Bicep parameter overrides if needed. No automatic deletion is configured.
Reprovisioning with date defaults can move the budget's dates; pin them for a
long-lived deployment. These portable defaults do not change existing resources
until you explicitly deploy.

```powershell
azd provision --preview
# Inspect the subscription, region, resource group, roles and planned resources.
azd provision
```

The preview may omit some extension resource types or show service-populated
properties as differences. It is not a cost estimate or a substitute for
reviewing the template.

Local Bicep compilation succeeds with upstream schema warnings for preview
Foundry resources, connection types and dashboard properties. Compilation is
not proof that those resources will deploy in a new subscription; review the
warnings and provisioning preview for your destination.

The budget warns Owners at 50/80/100 percent. Budget alerts and the Log Analytics
0.1 GB daily ingestion quota are **not hard spending caps**. Notification
delivery depends on configured recipients. Monitoring has 30-day retention;
the application does not yet emit end-to-end App Insights traces.

## 3. Deploy the agent definitions

Back in the repository root, select the same environment for the Node client:

```powershell
Set-Location ..
$env:AZURE_ENV_NAME = $environment
npm run foundry:deploy
```

This makes real remote writes: it creates a new version of each of the four
named prompt agents. It does not silently provision a model. Review existing
agents before running against a shared project; use a dedicated project.

The client uses the intended subscription's Azure CLI token, checking returned
tenant/subscription IDs. API keys are not used. Foundry service APIs here use
`2025-11-15-preview`; future service changes may require updates.

Configuration comes from `AZURE_ENV_NAME`, otherwise the default environment in
`azure/.azure/config.json`. Alternatively, set **all three** variables below
together; partial overrides are rejected to prevent accidental context mixing:

```powershell
$env:AZURE_AI_PROJECT_ENDPOINT = "https://<account>.services.ai.azure.com/api/projects/<project>"
$env:AZURE_SUBSCRIPTION_ID = "<your-subscription-guid>"
$env:AZURE_TENANT_ID = "<your-tenant-guid>"
```

These are process variables; the server does not load a root `.env` file.
Unset all three if returning to azd-selected configuration.

## 4. Opt in to billable reviews

```powershell
$env:PCI_FOUNDRY_ENABLED = "true"
npm start
```

Collect and test evidence, then click **Run Foundry review**. A completed chain
makes four inference calls; failure may stop earlier. There are also metadata
reads. Requests are bounded, but repeated clicks and partial failed chains can
still incur charges. Never automate this button as a cost-control substitute.

For an isolated command-line scenario:

```powershell
npm run foundry:demo
```

It saves `.local/foundry-report.json` without resetting browser workflow state.
The deploy/demo scripts are explicitly cloud commands; unlike the UI, they do
not require `PCI_FOUNDRY_ENABLED`.

The model has no tools or source-system writes. Your deploying user gets
project-scoped Foundry User, and the project identity gets that role on its
dedicated parent account for evaluation-model access. This does not implement
read-only Entra identities for real production evidence connectors.

## Cost and cleanup

Historical retail rates observed in December 2026 were USD 0.44/million input
and USD 1.76/million output tokens. The 5,544-input/1,280-output example implies
about USD 0.0047 in uncached tokens, excluding monitoring/evaluation/other costs.
Confirm [current pricing](https://azure.microsoft.com/pricing/details/cognitive-services/openai-service/)
and your agreement. Rate capacity is not provisioned-throughput billing.

Choose a personal spending allowance and cleanup date before deployment. Review
resource-group Cost Analysis over the complete lifetime, not just this month.
Stopping Node or unsetting live mode does not delete Azure resources.

When finished, export any needed synthetic reports. In Azure portal, verify the
exact dedicated demo resource group and delete it deliberately. This destroys
its agents, model deployment and monitoring data. Do not delete a group shared
with other work. Check Cost Analysis afterward; billing can lag.

## Troubleshooting

Use [the recovery guide](demo-guide.md). A 403 can be identity, RBAC or network
policy; a 404 can be endpoint/API context. Do not switch tenants or weaken network
restrictions just to hide the failure. Confirm the selected destination first.
No quota request, resource deployment, permission change or live inference is
performed by `npm test`.
