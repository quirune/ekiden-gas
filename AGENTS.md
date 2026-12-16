# Development instructions

- Read README.md, docs/DEPLOYMENT.md and SECURITY.md before changing deployment or storage behavior.
- Keep Code.gs and Index.html at the root for existing manual GAS installations. Do not rename GAS entry points or Sheets without a migration and regression coverage.
- Do not commit real names, participant rosters, event exports, screenshots of production data, role keys, spreadsheet/script/deployment IDs, private URLs, OAuth credentials or machine-specific paths.
- Use synthetic data only. Keep credentials in GitHub production Environment Secrets or ignored local files. Never print credentials, IDs or raw clasp output to Actions logs.
- Run npm test and npm run security:scan after meaningful changes. The scanner checks all local Git blob objects when a repository exists. Human review is also required.
- Preserve the append-only event log, stable event IDs, retry deduplication, per-device edit ownership and record-level exclusion. Preserve timing precision internally even when public formatting omits fractions.
- Public results and the race clock must remain read-only and must not return administrative role keys, private notes or raw event logs.
- Filters are two independent axes: gender and division. Do not replace them with six fixed combined tabs.
- Keep large mobile buttons and the white/#1c3177/#7f96c2 palette. Preserve the Excel-like print layout.
- Production deployment is workflow_dispatch only on main, with exact commit confirmation and protected production environment. Never add pull_request_target, automatic production push triggers, arbitrary-ref execution with production secrets, create-deployment or a reset/setup function to the deployment script.
- Preserve the current remote manifest, existing deployment ID/URL and script properties. Unexpected remote files or unpublished changes must block deployment. Do not use clasp pull in this working tree; inspect in an ignored/private temporary copy.
- Do not publish, force-push, rotate keys, rewrite history or change production data as an incidental step. Report any verified leak privately by location, not secret value.
- Explain changes and remaining limits in concise Japanese to the maintainer. Do not claim live GAS or multi-phone testing when only local mocks ran.
