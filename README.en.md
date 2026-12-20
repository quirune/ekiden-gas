# Ekiden GAS

[日本語](README.md) | English

A Google Apps Script application for a five-runner relay on a shared loop course. Phones record passage times and team numbers; Sheets stores the event log; a PC reviews local camera footage and publishes results. No dedicated venue Wi-Fi or permanent PC is required.

**Public source release:** GAS updates are performed manually. There is no automatic production deployment. This repository must never contain participant data, private event exports, role keys, production URLs, spreadsheet IDs or GAS project/deployment IDs. The source is available under the MIT License.

## Screenshots

All screenshots use fictional demo participants and records, without production URLs or keys.

![Registration](docs/images/registration.png)
![Live results](docs/images/results.png)
![Printable record sheet](docs/images/record-sheet.png)

## Features

- Shared start/end/next-race controls and a large synchronized race clock
- Multi-phone timing and identification, unknown runners, undo/restore/amendment and queued retry
- Configurable grouping windows for identical team IDs and timing taps, with at most one active record per device in each group; chronological matching of their averages within a separate tolerance, with original events retained
- Browser-local video review; original video is not uploaded to GAS
- Seven-column roster paste; female markers (black circles or `*`); configurable number ranges
- Independent gender/division filters, team and individual rankings, DNF/DQ/DNS states
- Read-only live results, iframe embedding for results only, printable record sheets and JSON export

## Install

1. Create an empty Google Sheet and open Extensions → Apps Script.
2. Copy `Code.gs` and `Index.html` (named `Index` in GAS). Enable V8.
3. Reload the Sheet. Run the Ekiden menu's tournament setup and authorize it. This creates and protects storage sheets.
4. Deploy as a web app executing as yourself; choose access appropriate for your event's users.
5. Register the working `/exec` URL through the Sheet menu, then obtain separate role URLs.
6. Use the registration page to paste the seven-column roster and configure the event. Try `examples/roster.tsv` first.
7. Share only the results URL with spectators. Administrative role URLs remain private.

Create a fresh Sheet/project for each event. Preserve the existing deployment when updating a running installation; do not reset its properties or data. Detailed Japanese operations: [docs/OPERATIONS.ja.md](docs/OPERATIONS.ja.md).

## Development

Node.js 22+:

```sh
npm ci --ignore-scripts
npm test
npm run security:scan
```

## Updating GAS

Review changes on GitHub, copy `Code.gs` and `Index.html` into the existing GAS editor, then update the existing deployment to a new version. This preserves the public URL. Do not recreate the deployment or delete the event log.

clasp, OAuth integration and automatic deployment are not used. GitHub Actions runs tests and a secret scan only. Main requires a pull request and passing CI. See [manual deployment instructions](docs/DEPLOYMENT.md). Code can be edited on GitHub without a running Mac; copying changes into GAS remains a manual browser operation.

## Security and license

Read [SECURITY.md](SECURITY.md), [publication audit](docs/PUBLICATION-AUDIT.md) and [AGENTS.md](AGENTS.md). Automated scanning complements manual PII and screenshot review.

[MIT License](LICENSE). Preserve the copyright notice and license text when redistributing. Dependencies retain their own licenses.
