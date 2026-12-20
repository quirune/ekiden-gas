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
- GAS updates are manual through the existing editor/deployment. There is no clasp integration or production workflow. Do not reintroduce automatic deployment or credentials without an explicit user request. Preserve the existing deployment URL, Sheets, and Script Properties.
- Do not publish, force-push, rotate keys, rewrite history or change production data as an incidental step. Report any verified leak privately by location, not secret value.
- Explain changes and remaining limits in concise Japanese to the maintainer. Do not claim live GAS or multi-phone testing when only local mocks ran.

- Each timing/identification group may contain at most one active record per device. Merge eligible records from different devices within the configured span (identifications must share the same number). Excluded records may share a cell but never affect the average. Match the two averaged chronological sequences within the independent tolerance; do not add nearest-match optimization, ambiguity holds.
