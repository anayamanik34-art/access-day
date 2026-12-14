# agentic-web-lint

Check an agentic website folder against the [Open Agentic Web MVP spec](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md) (Profile 0.3) before you publish it.

```shell
node tools/agentic-web-lint/lint.mjs <site folder>            # for people
node tools/agentic-web-lint/lint.mjs <site folder> --json     # for CI and other tools
```

It needs Node.js 22 and nothing else. It validates each network with the site's **own** browser runtime (`runtime/kernel.js`), so "passes here" means "loads in a visitor's browser". Pass `--runtime <folder>` to use another copy of the runtime.

Every finding names the spec section it comes from. It exits with code 1 when there is an error.

| Spec | What it checks |
| --- | --- |
| 3.3 | `agent-manifest.json` exists and lists networks with `name`, `front_man` and `hocon`; it has `llm_router` and a peer policy; `links.json` has `version: 1` and URL bindings |
| 3.2 | Network names can be the last part of a peer URL and are unique; peer URLs use HTTPS and end in a network name; a closed peer policy lists every peer origin the network calls |
| 2.1 | The network has `metadata.description`; every agent has a description and instructions; callable agents have a JSON Schema input; the runtime finds the same front agent as the manifest |
| 2.2 | The published network is resolved data, with no HOCON `include` or `${substitution}` left |
| 3.1 | The network passes the runtime's own validation (missing or duplicate agents, bad front agent); action module and bridge files exist |
| 3.1 | Per-agent website tools (official build rule since December 2026): each toolbox agent matches an action in `actions.agentTools`, every action is listed by some agent, and an agent's instructions name only the `website_*` tools it lists. A network built before this rule gets a warning to rebuild |
| 4 | No public file contains something that looks like an API key or token |
| 6 | Warns when a network has only one agent, since the spec's interoperability checks start from two |

## How it fits with the official tools

- `build_network.mjs` (official) builds a network from `.hocon` and checks the instructions.
- **agentic-web-lint** (this tool) checks the whole site folder before it goes live, in CI.
- `check_partner.mjs` (official) checks a live site over HTTP: CORS headers, redirects and the action bridge.

Use all three. Access Day runs this tool on every pull request (`.github/workflows/checks.yml`).

## License

MIT, like the rest of this repository.
