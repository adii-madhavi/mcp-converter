# Security model

The browser configuration pipeline operates entirely in the browser. The optional local CLI uses the same pure conversion engine and reads only the explicitly specified regular file. The static host receives ordinary page requests, not pasted/imported config. External documentation links navigate only on user action. The app initiates no fetch, WebSocket, MCP, AI or telemetry connections.

| Asset / threat | Control | Residual risk |
| --- | --- | --- |
| API keys accidentally exposed | Default heuristic redaction; no source values in reports | Unrecognized secrets, source editor visibility, extensions |
| DOM injection | textContent/value rendering; external module scripts; CSP | Host compromise or malicious delivered script |
| Prototype pollution | Reserved-key and duplicate-key rejection, own-property checks, no untrusted merges | Future adapters need the same constraints |
| Resource exhaustion | 256 KB payload, depth/node/server budgets | Brief main-thread parsing time |
| Shell injection | No execution; only conservative token-level rewrite | User may later run unsafe exported commands |
| Incorrect migration | Preserve unknown values, warnings, acknowledgment | Target paths, binaries and schemas remain unverified |
| Persistence leakage | No web storage or logs; memory-only state | Browser autofill, clipboard manager, exported files, memory inspection |

The CSP in HTML uses `connect-src 'none'`, `object-src 'none'`, `base-uri 'none'` and `form-action 'none'`; scripts/styles are same-origin. Production response header hardening, including anti-framing and HSTS, depends on the host and is not claimed by the HTML policy.

Redaction covers likely secret field names and recognizable token/private-key/URL-credential patterns. It cannot reliably identify every credential, secret-bearing URL or positional command argument. Keep redaction on, inspect output, and replace placeholders locally. The original input remains visible until cleared or the page reloads.

MCP configs can launch programs with the app's privileges. Portbridge does not establish trust in a package. Verify publisher/version and use narrow server access scopes. Browser-local conversion prevents uploads by this app; it does not sandbox servers run later.

Security reports should contain only sanitized reproductions. Do not paste actual secrets into an issue or support message. For suspected host compromise, stop using the hosted page until verified and use reviewed local source.

## CLI and local host

The CLI defaults to a summary-only dry run. File output uses exclusive creation (no overwrite), and a review gate prevents exports when uncertain mappings or detected credentials require review. It never starts or validates an MCP server, fetches a URL, or auto-installs packages. The CLI logs generic messages without input values or paths. POSIX output files are created with mode 0600; Windows file privacy depends on filesystem ACLs. The local server binds to 127.0.0.1 and serves an allowlist of five static URLs, rejecting non-GET/HEAD methods, with no configuration endpoints. It supplies framing, MIME-sniffing, referrer, permissions and CSP protections. HTTP is used only on localhost; production TLS and HSTS remain hosting responsibilities.

Reports omit source values but contain configuration key names and server names, which may themselves be sensitive; treat saved reports as private. Known command-argument secret flags and percent-encoded credential query names are covered, but unknown positional secrets, arbitrary shell command strings and custom key names remain heuristic limitations. Complex shell arguments remain unchanged except for detected credential redaction; users must inspect them before execution elsewhere.
