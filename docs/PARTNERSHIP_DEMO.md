# P10 synthetic partnership demo

Use a dedicated test workspace. Run `pnpm dev`, sign in and open **Partnerships**. Stages, qualification and due dates are proposed V1 defaults.

1. Select **Load synthetic target** or Add target → Use synthetic demo target. This is the sanitized seed. Repeat to demonstrate one canonical account. CSV headers: `name,domain,source_url,source_title,note`. A changed domain with a similar name enters human identity review.
2. Open Harbor Example Partners, run controlled research and inspect evidence. Explain fixture labels, inference, confidence limitations and that no URL was fetched. A different target demonstrates provider-unavailable handling without losing intake.
3. Qualify for rehearsal. Show the task's owner, due date and reason. Complete the task after reviewing it.
4. Prepare the brief. Inspect its hypothesis and unknown terms. `partnerships@harbor-partners.example` is synthetic, not a discovered address.
5. Prepare the workflow template. Review every node and unknown in Workflow Studio; publish for simulation. Return to the dossier, refresh, select the published version and start the approval rehearsal. Inspect the Operations trace.
6. In Approvals → Authority policies explicitly create a temporary test policy: `email_outbound`, Governed Execution, exact destination above, `partnership_research` evidence, one source, confidence threshold 0 for deliberately low-confidence fixtures, internal sensitivity, UTC 0–24 and a short future expiry. Select the actual reviewer role. Keep separation of duties with a different approver; for a single-owner disposable rehearsal only, explicitly disable it. These are test choices, not live authority recommendations.
7. Create the exact approval request from the dossier. In Approvals inspect, submit, request changes or reject. Revise the brief, compare historical versions and create a new request.
8. Approve for simulation, then edit again to demonstrate invalidation. Review a new version and simulate in Approvals. Show the SIMULATED receipt; no message was sent.
9. Refresh the dossier: CONTACTED_SIMULATED event, FOLLOW_UP_DUE stage and human task. Complete the follow-up rehearsal and record a synthetic won/lost outcome. Reconcile pipeline counts to rows and dates, without revenue claims.
10. Sign in as the second test user and try the dossier URL: no target content appears. Record sanitized founder stage, qualification, SLA and authority feedback in `docs/FOUNDER_FEEDBACK.md`.

Reset by creating another test workspace or archiving this synthetic workspace in Settings. Never reset the shared database. Browser tests archive only the tenant they created.
