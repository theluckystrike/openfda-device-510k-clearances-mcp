# openfda-device-510k-clearances-mcp

Live OpenFDA 510(k) premarket medical device clearance lookup over Model Context Protocol (MCP). Regulatory affairs teams, medtech founders, predicate device researchers, and clinical compliance agents can search FDA 510(k) clearances, look up K-numbers, inspect applicant portfolios, and aggregate advisory committee statistics with zero API keys and zero sign-up. It connects right away.

## Hosted endpoint

Point any Streamable HTTP MCP client at the free hosted Cloudflare Worker endpoint.

```text
https://openfda-device-510k-clearances-mcp.lipmichal.workers.dev/mcp
```

## Available tools

| Tool | Purpose |
| --- | --- |
| `search_510k_clearances` | Search FDA 510(k) premarket medical device clearances by device name, applicant, product code, advisory committee, or decision date range |
| `get_510k_by_k_number` | Fetch full FDA 510(k) clearance details, applicant address, clearance type, decision code, and device class by K-number |
| `get_510k_stats` | Aggregate top FDA 510(k) clearance counts by applicant, advisory committee, product code, or decision code |
| `search_510k_by_applicant` | List FDA 510(k) medical device clearances submitted by a specific company with optional clearance type or product code filters |
| `search_510k_by_product_code` | Retrieve FDA 510(k) clearances and predicate device history for a 3-letter FDA product code and optional date window |

## Client configuration

Add the remote URL to Claude Desktop, Cursor, or VS Code MCP settings.

```json
{
  "mcpServers": {
    "openfda-device-510k-clearances": {
      "url": "https://openfda-device-510k-clearances-mcp.lipmichal.workers.dev/mcp"
    }
  }
}
```

## Run locally over stdio

You can also run the server locally on Node 20 or newer over stdio.

```bash
npm install
npm run build
npm start
```

## Compliance and reliability

Every upstream request queries `api.fda.gov/device/510k.json` with a polite `User-Agent` header (`mcpstamp-openfda-device-510k-clearances/1.0.1 (hello@mcpstamp.com)`) and automatic retry on transient network or 5xx errors. Cloudflare edge caching applies only to HTTP 2xx responses, so upstream faults don't linger in cache. All five tools declare read-only, non-destructive, idempotent, open-world annotations, and the Worker negotiates future protocol versions down to the SDK version cleanly.

## More MCP servers and readiness check

This server belongs to the public MCP directory maintained by MCPStamp and Zovo.

- [Free live-data MCP directory](https://www.mcpstamp.com/free-servers/) with hosted keyless endpoints and client setup guides.
- [Free MCP readiness checker](https://www.mcpstamp.com/check/) to score any MCP server for Claude, ChatGPT, and registry submission.
- [MCP Readiness Audit ($490)](https://www.mcpstamp.com/services/#audit) for teams shipping a production server who want a hands-on security, schema, and store review.
- [Zovo Pro MCP Bundle ($39 one-time)](https://mcp.zovo.one/buy/bundle?src=gh.openfda-device-510k-clearances-mcp) with hosted commercial servers and priority endpoints.
