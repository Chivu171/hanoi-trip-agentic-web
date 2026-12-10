# Hanoi Trip Agentic Web

Entry for the **Open Agentic Web Challenge** (Track 1: agentify an existing website).
Deadline: **11 Jan 2027, 16:00 UTC (23:00 Hanoi time)**.

## Idea

A small network of Hanoi travel websites, each with its own browser-run AI agent,
whose agents can borrow each other to plan a trip in one chat:

| Site | Agent network | Role |
|---|---|---|
| `sites/homestay` | `hanoi_homestay` (front desk + rooms) | Old Quarter homestay: check rooms, book a stay |
| `sites/tours` | `hanoi_tours` | Tours: Hoan Kiem, Temple of Literature, night food tour |
| `sites/food` | `hanoi_food` | Restaurants / cafes: menu, opening hours, reservations |

Demo question: *"A room for 2 nights in the Old Quarter. Is there a food tour on Saturday night? Book it."*
The homestay agent answers with its own data, asks the guest for consent, then loads the
`hanoi_tours` network from the tours site and runs it **in the guest's browser**, with the
homestay's model. The tours site never sees the key.

## How it works (per the challenge MVP spec)

- Each site publishes static, public files: `agent-manifest.json`, `<name>.network.json`, `links.json`, plus `runtime/`.
- They are generated from `.hocon` sources with the `agentify-website` skill's `build_network.mjs` (Node ≥ 22). Never hand-edit them.
- Site actions (`website_*`) are JS functions with JSON Schema. Write actions need the guest's confirmation.
- No server and no API keys in the repo. Hosted on GitHub Pages over HTTPS.

## Layout

```
sites/
  homestay/   site + agents/ (hocon sources → built network files)
  tours/
  food/
docs/         notes, spec checklist, demo script
```

## Status

- [ ] Run the upstream example `marrow_point_pizza_agentified` locally
- [ ] Homestay site + `hanoi_homestay` network (≥ 2 agents, real-data tool)
- [ ] Tours site + `hanoi_tours` network on a second origin
- [ ] Cross-site borrow with consent; prove the key isn't leaked (DevTools Network)
- [ ] Error cases: wrong network, loops, limits, blocked domain
- [ ] Extension: CRUSE UI or cross-site booking via `bridge/`
- [ ] Deploy to GitHub Pages, record < 2 min video, submit on Devpost

Upstream: <https://github.com/cognizant-ai-labs/agentic-web>
