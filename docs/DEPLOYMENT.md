# clasp / GitHub Actions deployment

## Current status

The repository contains a tested deployment implementation, not a configured production connection. Production IDs, OAuth authentication and GitHub Environment protection must be configured by the owner. No production push has been performed. Do not enable production until the steps below are complete.

## Bootstrap (one-time, on the owner's trusted computer)

1. Install Node.js 22+ and run `npm ci --ignore-scripts`.
2. Enable the Apps Script API in https://script.google.com/home/usersettings . Create a dedicated Google Cloud Desktop OAuth client, enable Apps Script API in that project and configure the consent screen/scopes for script.projects, script.deployments and script.webapp.deploy as documented by clasp. Keep the downloaded credentials in `.private/` (ignored). Avoid a short-lived OAuth testing configuration for long-term operations; check Google's consent/refresh-token requirements for your account.
3. Run `npm exec -- clasp login --creds .private/oauth-client.json` and authorize the current GAS owner. This workflow expects clasp v3's `default` profile in `.clasprc.json` (`tokens.default`). Do not paste this file into chat, source or issues. Custom credentials are recommended by clasp; service accounts are not assumed to support this existing owner-executed web app.
4. Privately record the **Script ID** from project settings and the **existing web-app deployment ID** from Manage deployments. The Script ID differs from the Sheet ID. Never infer a target from a screenshot or reuse an example ID.
5. In a separate ignored/private temporary directory, create `.clasp.json` from `.clasp.example.json` with the real Script ID. Use `npm exec -- clasp --project <private-config-path> list-deployments` to privately confirm the existing deployment belongs to the intended project. Do not run this in CI logs or publish its output.
6. Pull the existing project into a private temporary directory, not this source tree. Compare Code/Index, inventory and the manifest to the prepared source. Preserve remote-only files and settings. Our deployment guard expects precisely Code, Index and appsscript; if the project has additional files, reconcile them and extend/test the inventory deliberately before enabling deployment.
7. Preserve a private backup of deployed source, current version number and manifest. Do not upload that backup to workflow artifacts or the public repository. Finish/reconcile any unpublished changes in the GAS editor; the deployment script refuses HEAD that differs from the live deployed version.

No setupTournament or data migration function is called by the workflow. A source update can still change application behavior: review the diff and complete real-phone testing on a separate test deployment first. If timing is underway, schedule production deployment outside active collection.

## GitHub configuration

The staging repository is private. On the current account plan, GitHub rejects required environment reviewers and branch protection for private repositories. Keep deployment disabled and store no production secrets there. After an approved Public transition, configure the following before enabling production:

- Branch protection/ruleset on `main`: pull requests and successful CI required; restrict bypass and pushes. For a sole maintainer, use zero required PR approvals plus CI, and require maintainer approval on the production Environment instead of an impossible second-person approval on their own PR.
- Environment **production**: selected deployment branch `main` only; a required reviewer. For a single maintainer, allow self-review if otherwise deployment would be impossible. Environment protection is configured in GitHub Settings, not automatically by the YAML.
- Keep the following secrets **only in production Environment Secrets**:
  - `GAS_SCRIPT_ID`: intended existing project Script ID.
  - `GAS_DEPLOYMENT_ID`: intended existing versioned web-app deployment ID.
  - `CLASP_AUTH_JSON`: entire clasp v3 auth JSON, default profile, from the owner's private authorization. Restrict access to maintainers.
- Repository Actions variable `PRODUCTION_DEPLOY_ENABLED`: initially unset/false. Set to `true` only after target verification, environment review rules and smoke tests.
- Do not store production IDs in repository Variables, code, YAML, screenshots or commit descriptions. The enable flag is safe as a Variable.

For CLI setup, use a private file as standard input so secrets are not placed in the shell command or its history:

```sh
gh secret set CLASP_AUTH_JSON --env production < .private/clasprc.json
gh secret set GAS_SCRIPT_ID --env production < .private/script-id.txt
gh secret set GAS_DEPLOYMENT_ID --env production < .private/deployment-id.txt
```

Set the target repository explicitly in your own environment if this checkout has no remote. Never print these files. Credentials remain usable only while Google's OAuth authorization is valid; renew the Environment Secret after expiry/revocation.

## Release

1. Merge reviewed changes to main after CI and test-deployment checks.
2. In Actions, choose **Deploy approved main commit to existing GAS**, select main, enter that full reviewed commit SHA and `DEPLOY`.
3. Approve the production Environment deployment. Secrets are accessed only after configured approval rules pass.
4. The runner checks commit/ref/confirmation; scans source/history and runs tests. It validates the existing deployment and remote file inventory, refuses unpublished GAS edits, and copies the current remote manifest into an isolated upload directory.
5. clasp pushes only Code/Index/that preserved manifest and runs `update-deployment` with the **existing ID**. It never calls `create-deployment`, setup or Sheet writes. It verifies the resulting deployed source. Role keys/Sheet IDs stay in Script Properties.
6. Verify the existing public URL on staff devices and the spectator page. If the job fails after push but before deployment, the current versioned `/exec` normally remains unchanged, but HEAD may have changed. Do not blindly retry; inspect/reconcile remotely first.

No raw clasp output, target IDs, auth JSON or private backup is printed/uploaded. Runner-local auth/project files are removed in finally and the hosted runner is ephemeral. A forced runner termination may bypass finally; do not use a persistent self-hosted production runner without extra cleanup.

## Rollback

Privately check the previous version number recorded in the successful run/owner backup. In GAS Manage deployments, edit the **same deployment** to the previous known-good version. Do not delete or replace the deployment. Alternatively, use clasp `update-deployment <private-existing-id> --versionNumber <previous-version>` in a private operator environment. This does not reverse Sheet changes, Script Property changes or application migrations; those require their own reviewed recovery procedure. Reconcile HEAD after rollback before using the guarded workflow again.

## Mac-off workflow

After bootstrap, GitHub-hosted Actions can test/deploy without the Mac running. ChatGPT/Codex needs a connected GitHub account with access to the repository to create branches/PRs; deployment dispatch and environment approval require adequate GitHub permissions and a tool/UI that supports those operations. A public repository does not grant ChatGPT production access by itself. Keep human review and manual release even when edits originate from an AI agent.

## Sources

- [Official clasp documentation](https://github.com/google/clasp)
- [GitHub deployment environments](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments)
- [Reviewing deployments](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/review-deployments)
