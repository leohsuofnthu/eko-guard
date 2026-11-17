# Help page diagrams

Sources of the diagrams on the in-app help page (`public/help/index.html`). GitHub draws them here. To change one, edit it
here, render it to SVG (for example at mermaid.live, or with `@mermaid-js/mermaid-cli` and `flowchart.htmlLabels: false`),
and replace the matching `<svg>` in the help page.

## system

```mermaid
flowchart LR
  geo["Permit server<br/>Estonian GeoServer<br/>permits, stands,<br/>protected areas"]:::data
  job["Nightly job<br/>GitHub Actions<br/>loads and scores<br/>new permits"]:::rule
  db[("Postgres<br/>Neon, Frankfurt<br/>930,000 permits<br/>and their scores")]:::store
  files["Daily files<br/>look-first list,<br/>area report, feeds"]:::store
  mcp["MCP server<br/>Fly.io<br/>9 tools"]:::job
  map["Map website<br/>Vercel"]:::job
  feed["Feed reader"]:::people
  claude["Claude<br/>language model"]:::ai
  you["Forest watcher"]:::people
  geo --> job
  job --> db
  job --> files
  geo -- "live permits" --> map
  files --> map
  files --> feed
  db --> mcp
  mcp --> claude
  map --> you
  feed --> you
  claude --> you
  classDef data fill:#eef2f0,stroke:#c6d1cc,color:#222c28
  classDef job fill:#ddeee6,stroke:#175f4d,color:#10473a
  classDef rule fill:#175f4d,stroke:#10473a,color:#ffffff
  classDef store fill:#f3ece1,stroke:#8a6a3a,color:#4a3416
  classDef ai fill:#f6e6dd,stroke:#a4471f,color:#5c260f
  classDef people fill:#ffffff,stroke:#56655f,color:#161d1a
```

## nightly

```mermaid
flowchart LR
  a["Load<br/>permits approved in<br/>the last 3 days"]:::job --> b["Score<br/>every unscored permit<br/>of the last 7 days"]:::rule
  b --> c["Write<br/>look-first list,<br/>area report, 661 feeds"]:::job
  c --> d["Publish<br/>commit to GitHub;<br/>the map updates"]:::job
  m["1st of the month<br/>refresh county and<br/>village boundaries"]:::data -.-> a
  classDef data fill:#eef2f0,stroke:#c6d1cc,color:#222c28
  classDef job fill:#ddeee6,stroke:#175f4d,color:#10473a
  classDef rule fill:#175f4d,stroke:#10473a,color:#ffffff
```

## claude

```mermaid
sequenceDiagram
  actor U as You
  participant C as Claude
  participant M as MCP server
  participant D as Postgres
  participant G as Permit server
  U->>C: Which permits in Pärnu county should we look at this week?
  C->>M: what can the data not see?
  M-->>C: list of blind spots
  C->>M: rank_notices(Pärnu, 7 days)
  M->>D: stored scores
  D-->>M: permits with points and reasons
  C->>M: assess_permit(top permit)
  M->>G: protected areas, stands, nearby permits
  G-->>M: layers, or "not measured"
  M-->>C: rank, reasons, gaps
  C-->>U: short list with reasons and map links
```
