# Bukku — Order-Driven Inventory & Costing System

A small ERP-style system for recording purchase and sales orders, posting
them through to costed inventory movements, and tracking stock value using
the **weighted average cost (WAC)** method. Built with Next.js (App
Router), TypeScript, and Dexie (IndexedDB) for local, offline-first
persistence, with Redux Toolkit Query as a client-side cache in front of it
for reads/writes that need to stay in sync across screens.

This project was built as a take-home exercise. It started from a narrower
brief — a single-product purchase/sales ledger — and was deliberately
expanded into a proper order-driven flow with real master data, so the
architecture reflects how a real inventory system is put together rather
than a flat spreadsheet-in-a-database.

---

## The Core Flow

Every stock movement in this system happens as a side effect of fulfilling a
commercial order — nothing is journaled by hand:

```
 Create Order (DRAFT)
        │
        ▼
 Confirm Order (FULFILLED)
         ──────► Post Inventory Adjustment(s)  (one per item)
                              │
                              ▼
                     Recalculate weighted-average cost
                     forward from the movement date
                              │
                              ▼
                     Materialize Stock balance      (per product)
```

The whole right-hand side of that diagram — adjustments, recompute, stock
update — runs inside a **single atomic IndexedDB transaction**. If
fulfilling an order would oversell a product (or violate any other
invariant), the entire operation rolls back: no partial write, no orphaned
adjustment, no stale stock row.

There is deliberately no separate "FULFILLED" order status — an order stays
`CONFIRMED` after fulfilling, and `fulfilledAt` being set is what marks it
as posted. The Fulfil action disappears from the UI once that's set, but the
order document itself always stays editable and deletable — there's no
terminal status that locks it — see
[Business Rules](#business-rules-implemented) below for the trade-offs that
come with that.

### Why an append-only ledger

`InventoryAdjustment` rows are never edited or deleted once created — the
recompute engine only ever adds new rows and rewrites their computed
columns, never removes history. This is what makes "postings can't be
rewritten" a structural guarantee instead of a rule someone has to remember
to enforce.

### Why edits post a reversal instead of rewriting history

Editing a fulfilled order's line items doesn't touch its existing
`InventoryAdjustment` rows — it posts a reversal that cancels out the old
posting, then a fresh posting at the new quantities/prices (same mechanism
`deleteOrder` uses, just followed by a re-post). This mirrors how a real
accounting system corrects a mistake: a bookkeeper doesn't erase a wrong
invoice line, they post a reversing entry and a corrected one, so the
ledger still shows that a correction happened and what it replaced.
Mutating the original row in place would have been simpler, but it breaks
the append-only guarantee above — every "fix a typo" edit would silently
rewrite history instead of leaving a trail.

The one thing this requires that a single mutable row wouldn't: each
superseded row is marked `reversed: true`
(`InventoryAdjustment.reversed`), so a _second_ edit on the same order
only reverses the currently-active posting, not the entire edit history.
Without that flag, editing an already-edited order would try to reverse
its own previous reversal-and-repost pair too, compounding into wrong
numbers with every subsequent edit — a real bug hit during development,
not a hypothetical, fixed once the flag was added.

### Why weighted average cost

WAC blends the cost of every purchase into a single running cost-per-unit,
so a sale's cost of goods sold is always `quantity × current average cost`.
It's the standard costing method for businesses that don't track individual
unit/batch identity, and it composes cleanly with out-of-order data entry
(see [Computation Logic](#computation-logic) below) because the recompute
engine just needs a starting balance and a list of movements — no
lot-matching, no FIFO/LIFO queue to maintain.

---

## Business Rules Implemented

- **Purchase and sales orders**, each with one or more line items (product,
  quantity, unit price).
- **Order lifecycle**: `DRAFT → CONFIRMED`, full stop — there's no
  cancelled/terminal status. Fulfilling a `CONFIRMED` order posts its
  inventory adjustments and sets `fulfilledAt`, but does **not** change its
  status.
- **Orders are always editable/deletable** — even after being fulfilled.
  _Editing_ a posted order's line items reverses the old posting and
  re-posts at the new quantities/prices (the UI warns about this); the old
  and new `InventoryAdjustment` rows both stay in the ledger, append-only —
  nothing is rewritten in place. _Deleting_ a posted order does the same
  reversal, just without the re-post: the original's stock effect is
  cancelled out, dated on the original posting's own date, so nothing is
  left orphaned. Either way, a reversal that would oversell (the stock it
  added has since been sold on) is rejected and the whole edit/delete rolls
  back.
- **An order can only be fulfilled once.** `fulfillOrder` rejects a second
  call once `fulfilledAt` is set (status alone can't guard this — an order
  stays `CONFIRMED` after fulfilling) — necessary to stop it from posting
  duplicate `InventoryAdjustment` rows. The UI also hides the Fulfil action
  once `fulfilledAt` is set, so this normally isn't user-reachable at all.
- **One order per calendar date, checked at creation** — not just at
  fulfillment. Creating a second order on a date another order already
  occupies is rejected immediately.
- **Out-of-order (backdated) entries are fully supported and proven.**
  Fulfilling an order dated earlier than existing history triggers a
  forward recompute of every affected inventory adjustment from that date
  onward — including adjustments that were already posted before the
  backdated one existed. Verified end-to-end: posting a purchase between
  two already-fulfilled orders changed the cost basis of an already-posted
  sale that came after it, automatically. See
  [Computation Logic](#computation-logic) for the worked numbers.
- **Insufficient-stock protection**: a sale that would oversell a product at
  any point in its cost history is rejected and the whole fulfillment is
  rolled back atomically — nothing is half-written.
- **Products are never hard-deleted**, only deactivated — historical orders
  and the inventory ledger keep referencing them validly forever.
- **Multi-product capable, single-product proven.** The data model tracks
  stock and cost per product from the ground up; the demo data just happens
  to exercise it with one product (seeded automatically on first run),
  since that was the original scope.
- **Search on the Inventory ledger** — filters the full audit trail by
  product name, order number, direction, or date, client-side.

---

## Computation Logic

_This section's prose and worked example were drafted by AI from the actual
implementation, then reviewed and verified live — see
[AI Usage Disclosure](#ai-usage-disclosure)._

This is the part of the system doing the actual accounting, so it's worth
walking through in full rather than leaving it as a black box.

### The data it operates on

- **`InventoryAdjustment`** — the ledger. One row per product per fulfilled
  order line: `direction` (`IN`/`OUT`), `quantity`, `unitPrice` (what
  was actually paid/charged), plus four fields the engine computes:
  `unitCost`, `totalCost`, `balanceQuantity`, `balanceCost`.
- **`Stock`** — a materialized cache, one row per product, always just a
  copy of the _last_ adjustment's balance for that product. It's never a
  source of truth — it exists so reads don't have to replay the ledger.

### The core step — `applyMovement`

A pure function: given the running balance _before_ a movement, compute the
balance _after_ it, plus that movement's own cost figures.

```
applyMovement(balance, movement):
  if movement.direction == "IN":        # purchase
    totalCost = movement.quantity * movement.unitPrice
    newBalance.quantity  = balance.quantity  + movement.quantity
    newBalance.totalCost = balance.totalCost + totalCost
    unitCost = movement.unitPrice          # cost basis = what you paid
    return newBalance, unitCost, totalCost

  else:                                    # sale, direction == "OUT"
    if movement.quantity > balance.quantity:
      throw InsufficientStockError          # can't sell what isn't there

    unitCost  = balance.totalCost / balance.quantity   # current weighted average
    totalCost = movement.quantity * unitCost            # this is the COGS
    newBalance.quantity  = balance.quantity  - movement.quantity
    newBalance.totalCost = balance.totalCost - totalCost
    return newBalance, unitCost, totalCost
```

That's the entire weighted-average-cost rule in one place: a purchase blends
its cost into the pool, a sale draws down the pool at _today's_ blended
cost-per-unit. It never looks at which specific units it's selling, only the
pooled average.

### Replaying a sequence — `recomputeFrom`

`applyMovement` only knows one step. `recomputeFrom(productId, fromDate)` is
what turns it into a ledger:

1. Find the last adjustment for this product **strictly before** `fromDate`
   → that's the starting balance (none found → start at zero).
2. Load every adjustment for this product with `date >= fromDate`, sorted by
   `(date, sequence)` — `sequence` is a monotonic counter that only breaks
   ties when two adjustments land on the same date.
3. Walk that list in order, calling `applyMovement` on each, threading the
   balance forward, writing the resulting `unitCost` / `totalCost` /
   `balanceQuantity` / `balanceCost` onto every row.
4. Return the updated rows (it doesn't persist anything itself).

This function doesn't know or care whether the adjustment at `fromDate` is
brand new or years old — it just replays forward from a point. **That is
the entire backdating mechanism.** There's no special "insert into the
middle of history" logic; recompute always starts from a date and walks
everything from there to the end, so anything downstream of a newly
inserted backdated entry gets naturally swept up and recalculated.

### What triggers it — `postAdjustments`

When an order is fulfilled, this runs once per product on the order:

1. Create a draft `InventoryAdjustment` row for the new movement (cost
   fields zeroed — placeholder).
2. Call `recomputeFrom(productId, order.date)`. Because the draft was
   just inserted at that date, this call's "load everything from `fromDate`
   onward" **includes the row just created**, in its correct chronological
   position relative to everything else — not necessarily at the end.
3. Persist all the updated rows.
4. Take the _last_ row in the (now up-to-date) chain and write it into
   `Stock` as the current balance.

All of this — order status, the adjustment(s), the recompute, the Stock
upsert — happens inside one Dexie transaction, so an `InsufficientStockError`
thrown mid-recompute (a backdated entry that would leave a _later_ sale
oversold) rolls back the whole fulfillment atomically.

### Worked example

| Date   | Type | Qty | Price                                  | Result                                                              |
| ------ | ---- | --- | -------------------------------------- | ------------------------------------------------------------------- |
| Aug 5  | IN   | 50  | RM8                                    | pool: 50 units / RM400                                              |
| Aug 10 | IN   | 100 | RM10                                   | pool: 150 units / RM1,400                                           |
| Aug 12 | OUT  | 30  | RM15 (sale price — irrelevant to cost) | unitCost = 1400/150 = **RM9.33**; COGS = RM280; pool: 120 / RM1,120 |

Then a **backdated** Aug 7 purchase (20 units @ RM20) gets posted, after all
three rows above already exist. `recomputeFrom(productId, "2026-08-07")`
finds Aug 5 (50/RM400) as the starting balance and replays everything from
Aug 7 onward:

| Date   | Type | Qty | Price | Recomputed                                                                 |
| ------ | ---- | --- | ----- | -------------------------------------------------------------------------- |
| Aug 7  | IN   | 20  | RM20  | pool: 70 units / RM800                                                     |
| Aug 10 | IN   | 100 | RM10  | pool: 170 units / RM1,800                                                  |
| Aug 12 | OUT  | 30  | RM15  | unitCost = 1800/170 = **RM10.59**; COGS = RM317.65; pool: 140 / RM1,482.35 |

The Aug 12 row's `unitCost` changing from RM9.33 → RM10.59 _after the fact_,
with nothing touching that row directly, is the mechanism working exactly
as designed — it wasn't specially "found and fixed," it just got swept into
the same forward replay as the new Aug 7 entry, because both have
`date >= "2026-08-07"`. Verified live end-to-end, not just reasoned about.

---

## Architecture

Feature-sliced, with each bounded context owning its own types, repository,
and service:

```
features/
  product/      Master data. Create + activate/deactivate. Never deleted.
  order/        Commercial documents. Orchestrates the whole fulfillment flow.
  inventory/    The actual costing ledger: WAC engine, recompute, Stock cache.
lib/
  store/        Redux store + one shared RTK Query cache (`baseApi`) that
                 features inject endpoints into.
  (validation, domain errors, id sequencing, money rounding live here too)
database/       Single Dexie (IndexedDB) schema definition, seeds a starter product.
app/            Next.js App Router pages (all client-rendered — this is a
                local-first, no-backend app).
```

Each feature follows the same shape: `types/` → `repository/` (Dexie access)
→ `services/` (business rules, validation, orchestration) → `hooks/`
(`dexie-react-hooks` live queries) → `components/`. Dependencies only point
one way — `order` depends on `product` and `inventory`; `inventory` depends
on `product`; nothing depends on `order`. That ordering is what keeps
`OrderService.fulfillOrder` able to wrap everything in one Dexie transaction
without circular imports.

`inventory`'s reads and `order`'s fulfil action are the one part that
doesn't go through `hooks/` — they go through `api/` instead (RTK Query
endpoints injected into `lib/store/baseApi.ts`, still calling the exact
same services underneath). It's a cache sitting in front of Dexie, not a
replacement for it: reads are tagged (`Stock`, `InventoryAdjustment`), and
the fulfil mutation invalidates those tags on success so every screen
refetches automatically — the same job Dexie's own live-query reactivity
does for the rest of the app, done declaratively instead. The rest of the
app (products, order listing) still reads straight off Dexie via
`dexie-react-hooks`.

**Stock** is a materialized cache, not a source of truth — it's always
derivable by replaying `InventoryAdjustment` rows for a product, and gets
recomputed from there on every fulfillment. If it were ever wrong, deleting
and rebuilding it from the ledger is a safe operation, which is the point.

---

## Getting Started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). A single product is
seeded automatically on first run (this exercise only required a
single-product system), so you can go straight to creating orders. Then:

1. Create a **Purchase Order** (Orders → Purchase Orders), confirm it, and
   fulfil it with a date.
2. Create a **Sales Order**, confirm, and fulfil it — stock and weighted
   average cost update automatically.
3. Check **History** for the full costed ledger (searchable), and the
   dashboard for the current stock overview.
4. Add more products on **Products** if you want to exercise the
   multi-product side of the data model.

Other scripts: `npm run build`, `npm run start`, `npm run lint`.

Data is stored entirely in the browser's IndexedDB (via Dexie) — there is no
backend and no data leaves the browser.

---

## AI Usage Disclosure

This project was built collaboratively with AI, used deliberately and
extensively rather than as an autocomplete aid. In the interest of being
upfront about that, here's what I actually drove myself, and what was
delegated:

**What I did:**

- **Structure** — the feature-sliced folder layout (`product` / `order` /
  `inventory`) and the base scaffold the rest was built on. An earlier
  version split a financial `Transaction` record out from the costing
  `InventoryAdjustment` ledger; that was later simplified away — order
  fulfillment now posts `InventoryAdjustment` rows directly, keyed by
  `orderId`.
- **Layout** — the page set (Dashboard, Products, Orders, Order detail,
  History) and what belongs on each screen are generated using AI;
- **Direction** — every business-rule fork that mattered was my call, not
  an assumption the AI made silently: multi-product capability, the
  one-per-date rules and where they're checked, the partial-fulfillment
  seam, dropping the `FULFILLED` status in favor of `fulfilledAt`, making
  orders always editable with no cancelled/terminal status, and requiring
  that editing a posted order's items keep Stock correct by reversing and
  re-posting rather than silently drifting out of sync.
- **Flow** — specifying that this had to be an order → inventory adjustment
  → stock pipeline rather than direct ledger entry, which is what makes
  this look like a real inventory system instead of a CRUD form over a
  table.

**What was delegated to AI:**

- Implementing the above: Parts of the folder structure are generated with given direction
  and example after the first setup. The setup of Dexie repositories, and the UI components/styling
  are both generated with the usage of AI after given instructions.
- This README's prose, drafted from a description of what it needed to
  cover and edited by me before submission.
- The verification of my workflow.
- **Computation logic** — specifying weighted-average costing and requiring
  that out-of-order (backdated) entries automatically recompute every
  affected posting, efficiently, rather than accepting a system that
  only handles chronological entry.

I reviewed every generated diff before accepting it, made the calls on
ambiguous requirements when asked, and made hands-on edits directly in the
generated code rather than only prompting for changes. I'd rather be
explicit about this split than have it discovered — how you use AI as a
tool, and how carefully you verify what it produces, is a more useful thing
to evaluate than whether every line was typed by hand.

### AI-Assisted Development Workflow

The loop used for every non-trivial change in this project, in order:

1. **Describe the requirement in plain language** — the business rule or
   feature, not implementation detail.
2. **Clarify ambiguity before generating code.** Where a requirement had a
   real fork in it (e.g. "should orders support partial fulfillment?", "what
   happens to a posted order's ledger if it's edited afterward?"), I was
   asked to decide explicitly rather than the AI guessing — those decisions
   are recorded in the business rules above.
3. **Generate the domain layer first**: types → repository → service, with
   validation and error handling, before touching any UI.
4. **Static verification**: `tsc --noEmit` and `eslint` must both pass
   clean before moving on.
5. **Build verification**: `next build` must succeed — this also catches
   Next.js-specific issues (route typing, server/client boundaries) that
   `tsc` alone misses.
6. **Runtime verification in an actual browser**, not just "the build
   passed": launch the dev server and drive the real UI through the golden
   path _and_ the failure paths — insufficient stock, duplicate-date
   conflicts, edits that would corrupt the ledger — checking that invalid
   operations are rejected and, critically, that the rejected operation left
   no partial state behind.
7. **Fix anything the runtime pass finds and re-verify.** This is not
   hypothetical — it caught two real bugs during development: a Dexie
   transaction scope missing a table it needed for an error-message lookup,
   and a UI form whose line-items list silently started empty and could
   never actually submit an order. Neither the type checker nor the linter
   catches either of those; they only showed up when the failure path was
   actually exercised.
8. **Review the diff** before considering the change done.

Step 6 is the one I'd flag as most important: an AI-generated change that
type-checks and builds is not the same as one that's correct. The
backdated-recompute example in [Computation Logic](#computation-logic)
isn't a claim taken on faith — it was reproduced live (fulfil three orders,
insert a backdated fourth one, confirm the already-posted sale's cost basis
changed by exactly the expected amount) before being written up as a
feature.
