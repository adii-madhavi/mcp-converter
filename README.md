# Portbridge 1.1

Browser-local and command-line Windows ↔ macOS ↔ Linux configuration migration. No runtime dependencies, build step, remote AI, accounts, or configuration backend.

## Run

Requires Node 20+ for the converter, command line, tests and local server. No npm dependencies or Python installation are needed.

```sh
npm run check
npm start
```

Open http://127.0.0.1:4173. The default server binds only to loopback, serves a fixed asset list and adds security headers. Serve `dist/` as static files in production, with comparable headers. Do not open index.html directly: browsers restrict ES modules on file URLs.

## Command line

Run a local dry run (only a summary and review messages; no configuration output):

```sh
node bin/portbridge.js --input examples/windows-mcp.json --source windows --target macos --username alex
```

Write an explicitly chosen **new** file when you are ready:

```sh
node bin/portbridge.js --input examples/windows-mcp.json --source windows --target macos --username alex --output migrated.json
```

Use `--mode json` for generic settings, `--format servers` for VS Code output, or `--stdout` for explicit output instead of a file. Review the browser report first if exit code 2 indicates unresolved items; `--allow-review` enables reviewed exports. Redaction is on by default. The `--no-redact` option also requires review acknowledgment; avoid printing secrets to terminal logs. Invalid input and file errors return exit code 1. The CLI never overwrites a file or installs/executes any MCP server. Run `node bin/portbridge.js --help` for all options.

Optional local command installation: `npm link` from this checkout adds the `portbridge` command on your device. Package publishing is intentionally disabled.

## Demo walkthrough

1. Start the browser app with `npm start`.
2. Use **Load example**, change the target account and OS, then convert.
3. Observe the path changes and likely-secret placeholder, review the warnings and save a migration report if needed.
4. Once reviewed, download JSON. Compare it with the original before putting it in a destination app.
5. To test non-home mount or complex shell cases, use synthetic values only; the tool preserves unknown paths and reports a warning.

## Supported scope

- Strict MCP JSON using `mcpServers` or `servers` (Claude Desktop / Cursor / VS Code configuration shapes).
- Windows home paths, Unix home paths, known runtime command suffixes and simple `cmd /c` wrappers.
- Optional server-map conversion and VS Code transport type insertion.
- Generic JSON: recognizable absolute home paths only; not app schema conversion.
- Review report, local file import, clipboard copy, JSON download, likely credential redaction.

Unknown drive paths, network mounts, unsupported binaries, shell expressions, host-specific variables and app-data estimates require review. Dependencies are not installed or tested. Converted JSON is not a guarantee a server will run. Other app formats such as TOML, YAML, INI and VS Code tasks are future adapters, not implemented capabilities.

## Project map

- `bin/portbridge.js`: guarded local CLI.
- `bin/serve.js`: loopback static host with security headers.
- `examples/`: synthetic fixture configurations.
- `dist/index.html`: accessible app shell and help views.
- `dist/styles.css`: responsive layout.
- `dist/converter.js`: pure conversion and validation engine.
- `dist/app.js`: browser-only interaction and export lifecycle.
- `tests/`: engine, CLI, HTTP and browser regression tests.
- `plan.md`: architecture, security, acceptance criteria and roadmap.
- `docs/SECURITY.md`: threat model and limitations.
- `docs/ARCHITECTURE.md`: data flow and adapter strategy.
- `docs/CONTRIBUTING.md`: extension and review rules.
- `.openai/hosting.json`: private Sites hosting identity and static output directory.

Configuration values never go into logs or analytics. User data is held in memory only. Deployments ship source, sample data and static assets only.

## Format references

Checked on 2026-10-13:

- https://modelcontextprotocol.io/docs/develop/connect-local-servers
- https://cursor.com/docs/mcp
- https://code.visualstudio.com/docs/agents/reference/mcp-configuration

Client formats evolve. Verify the destination application's documentation before importing; especially remote transport types, interactive inputs and sandbox settings.

## Continuous integration

GitHub Actions runs syntax checks and the Node regression suite on push and pull requests. No dependency installation or secrets are needed. Duplicate JSON keys, nonfinite numbers, unsafe integers and underflow-to-zero numbers are rejected. CI tests Windows, Linux and macOS with Node 22.

## Verification

Run `npm run check` for syntax and regression tests, including CLI integration and loopback HTTP checks. With Node 22+ and Chrome/Chromium installed, run `npm run test:browser` (set `CHROME_PATH` if needed). The smoke test uses a fresh temporary browser profile, never the user's Chrome profile. See [release verification](docs/VERIFICATION-1.1.md) for actual checks and limitations.
