# Publication and capstone artifact checklist

## Intended artifact

A reusable reference implementation teaching one architectural lesson:
**an agent's interpretation must not silently become compliance authority**.
The distinctive material is the reasoning and enforced boundaries, not simply
that four model resources exist.

The repository is prepared locally. It is not automatically published, and no
GitHub URL, release, readership or community endorsement is claimed.

## Before the first public push

- Confirm organizational approval, ownership and permission to distribute.
- Confirm the MIT license choice and preserve the upstream Microsoft notice.
- Review every file to be published, including any existing Git history.
- Exclude `.local`, `.azure`, deployment job IDs, reports, tokens and real evidence.
- Do not upload course PDFs, encrypted reference files, the rubric or slides
  unless you separately have distribution rights.
- Run the offline quick start from a clean download without cloud credentials.
- Review optional Azure setup using your own destination; it incurs charges.
- Enable an appropriate private security-reporting channel in GitHub settings.
- Verify the actual repository name, owner and visibility before creating it.

There is no remote URL baked into this sample. Creating a public repository or
pushing source is a separate, deliberate publication action.

## Help readers learn

Start with [the demo guide](demo-guide.md), then
[architecture and tradeoffs](architecture.md). Explain why checks and human gates
remain authoritative, where the model adds interpretation, and where the fixed
chain does not demonstrate broader autonomy.

For a release, include exact setup commands, known limitations and the actual
validation performed. Do not present local evaluation seeds as measured safety
results. A short recorded walkthrough can supplement the repo but should disclose
recorded model output and the date/version used.

## Rubric alignment, not self-grading

| Assessed area | Reader-visible evidence | Still needs real execution |
|---|---|---|
| Technical excellence | Code/contracts, architecture, tradeoffs, threat model, tests, evaluation seeds, cost assumptions | Comparative model evaluation, resilience and production operations evidence |
| Communication | Quick start, connected walkthrough, concise limitations and measured-versus-target distinctions | Rehearsal, audience adaptation, timing and Q&A |
| Consultation | Business targets, explicit boundaries and honest gaps | Stakeholder feedback and reasoned responses to disagreement |
| Thought leadership | Original design lesson, reusable code and publish-ready documentation | Actual publication, dissemination outside the cohort and engagement |

The supplied assessment guide requires a **separate thought-leadership artifact
at least two weeks before the panel**. A README and capstone presentation do not
automatically satisfy separate submission, attendance or dissemination rules.
Confirm your panel date and current program requirements.

## Record dissemination honestly

Share through an approved practitioner community or technical channel. Invite
specific feedback: can another person run it, explain its boundaries, and identify
what would block production use? Retain the publication link/date and genuine
feedback with the participant's permission. Do not invent views, adoption,
customer outcomes or assessor findings.
