# Security

Public source is separate from production data. `book`, each role key (`control`, `lap`, `review`, `admin`, `results`, `stopwatch`), `publicUrl`, tournament settings and registration revision remain in GAS Script Properties. Names and event logs remain in the owner's Google Sheet. OAuth credentials and target IDs stay in protected environment secrets.

Ignored files are NOT a security boundary for previously committed data. Run `npm run security:scan` before publishing; review the Git object findings and screenshots manually. A confirmed credential leak requires revocation/rotation and assessment of every copy/fork, not just deletion of a current file. Never paste leaked values into a public issue.

The role URL is a bearer capability. Share administrative URLs only with staff. Public results are read-only; results embedding intentionally permits third-party iframes. Do not enable iframe embedding for administration or timing controls.

Report vulnerabilities privately to the repository maintainer through a private channel or GitHub private vulnerability reporting when configured. Do not publish participant data or credential examples in issues.

Production secrets must be environment-level, with required review and main-only deployment rules. CI on untrusted PRs receives no production secrets. Use least-privilege GitHub permissions, pinned Actions and a locked clasp dependency. Google OAuth tokens may be revoked/expire; reauthorize privately when needed.
