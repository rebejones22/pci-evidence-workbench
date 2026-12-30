# Production scalability and regional resilience

The current workbench runs locally with synthetic evidence and local JSON
state. It is not a highly available service. The following is a **proposed
production design**, not a deployed or tested capability.

## Plan for distinct failure scenarios

Scaling handles changing demand; disaster recovery restores service after an
outage. Deploy supported application components across availability zones to
reduce the impact of a zone failure, and prepare a secondary region for a
regional outage. A warm standby can cost less than operating both regions at
full capacity, but recovery may take longer. Health checks and routing must
cover the complete request path, not just the web tier.

Select regions for service and model availability, capacity, cost, data
residency and PCI scope. Set business-approved **recovery time objectives
(RTOs)** and **recovery point objectives (RPOs)** for each critical workflow.
Replication between regions can be asynchronous: recent changes may be lost
during failover, so measure and test the actual recovery point.

## Preserve evidence and workflow integrity

- Replace local JSON with durable, access-controlled storage and a transactional
  workflow store. Replicate or back up evidence, decisions and configuration to
  the recovery region, and test restoration.
- Scale collection and review workers independently with durable queues.
  Record job state and make retries idempotent so retries or failover do not
  silently duplicate tickets, approvals or evidence records.
- Detect missed collections, stale evidence and incomplete jobs. Record gaps
  explicitly, reconcile after recovery, and never turn missing data into a
  passing control result.
- Preserve authenticated access, human approval, independent QSA judgment,
  auditability and the security boundaries during failover. Protect backups
  and ensure the recovery environment complies with data-handling rules.

## Handle AI and dependent services

Provision and test any required Foundry project, agent configuration and model
deployment in the recovery region. Confirm model availability, regional
capacity and quota for the selected deployment type; do not assume a second
region has the same capacity or endpoint configuration. Validate agent
definitions and keep AI advisory in both regions.

If AI is unavailable, continue deterministic checks **only where their required
data and services remain available**; otherwise show a gap. Do not fabricate a
model review or silently approve a decision. Plan and test dependencies such
as identity, networking, DNS, storage, queues and telemetry as part of the
same failover.

## Exercise recovery

Document failover and failback ownership, decision criteria, alerting and
reconciliation steps. Regularly test zone and regional failures, restore
backups, measure RTO/RPO, and confirm security, residency and human approval
controls still work. A secondary region or monitoring resource alone does not
prove that failover or alerts work.

References: Microsoft guidance on
[regions and availability zones](https://learn.microsoft.com/en-us/azure/well-architected/design-guides/regions-availability-zones)
and [Foundry high availability and resiliency](https://learn.microsoft.com/en-us/azure/foundry/how-to/high-availability-resiliency).
