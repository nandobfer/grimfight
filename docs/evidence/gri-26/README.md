# Evidence GRI-26: Recount updated in batches

## Automated (Vitest, `pnpm test`)

Environment: Node (Vitest 4, fake timers), no browser. Files:
`__tests__/game-tools/RecountLedger.test.ts`, `__tests__/game-tools/RecountPublisher.test.ts`,
`__tests__/ui/Recount.test.ts`.

| Criterion | Test | Result |
| --- | --- | --- |
| Known sequence of damage, healing and shield: totals per unit and per source match the input, open or collapsed | `RecountLedger › totals per unit and per source match the input events`; `DamageChart › sums ... whether the panel is open or not` | pass |
| Burst: no publication per hit | `RecountPublisher › turns a burst of hits into at most one publication per interval` | 200 hits inside one interval → 1 publication; 200 hits over 4 intervals → 4 publications |
| Collapsed: no continuous detailed updates | `... does not publish nor build snapshots while nobody listens` | 0 publications, 0 snapshots, 0 timers |
| Reopen shows current value | `... reopening publishes the current value immediately` | pass |
| End mid-interval shows the final total | `... ending mid-interval publishes the final total now` | published at once, the pending timer adds nothing |
| New fight shows zeroed data without old callbacks | `... a new fight publishes zeroed data immediately and never the previous fight`; `... leaves no callbacks behind after unsubscribe or dispose` | pass, 0 timers left |

Before the change every `plotDamage`/`plotHealing` emitted an `EventBus` event and the
always-mounted Recount called `setState` for each one, open or collapsed: a burst of N hits
meant N publications and N React renders.

Mutation proof (run once during implementation):
- publishing directly in `markDirty` (no batching) → 6 publisher tests red, including the burst test;
- removing the timer cancellation in `resetNow` → the new-fight test red.

## Round-flow regressions (review round 1)

`__tests__/game-scene/RecountRoundFlow.test.ts` drives a real `Game` instance with a real `DamageChart`:
- a shield recorded after the killing blow (Freud's pattern: `takeDamage` ends the round, then the
  attacker grants its shield) is in the final snapshot published by the deferred round resolution,
  without advancing the batch clock;
- losing the last life runs game over for real (run reset, new first character) and the meter still
  shows the lost fight until `startRound`, which then publishes the zeroed new roster.

`__tests__/ui/Recount.test.ts` feeds real `plotDamage` and `plotHealing` bursts (no `flush`) and
expects exactly one timer publication per burst with the per-source totals, and no publication
without a subscriber. Each case was checked to go red with its mutation (flush back before the
lethal action returns; `reset` back in `generateFirstCharacter`; `markDirty` removed from
`plotHealing`).

## Browser attempt on this machine

The implementation machine is a headless server: no GPU, no display, no 144 Hz monitor. The
local Playwright Chromium does not start (missing system libraries), so the before/after was
attempted with `mcr.microsoft.com/playwright:v1.65.1-noble` (Chromium 1255, SwiftShader) against
two Vite dev servers (`af736f2` as "before", this branch as "after"), same composition
(megumin, helyna, freud, lucio, zairon), React commits counted through a
`__REACT_DEVTOOLS_GLOBAL_HOOK__.onCommitFiberRoot` counter.

Only one run completed before the headless renderer started crashing mid-fight in every later
attempt (`Target page, context or browser has been closed`):

| Build | Panel | Phase | Recount events | React commits | FPS avg / min (SwiftShader) |
| --- | --- | --- | --- | --- | --- |
| before | collapsed | preparation (26 s) | 0 | 0 | 27.7 / 24.6 |
| before | collapsed | combat (47 s, floor 6) | 7 emits | 7 | 16.7 / 11.2 |

It confirms the old behaviour (one React commit per combat event even with the panel collapsed),
but software rendering at 11–28 FPS says nothing about the 144 FPS target, and there is no "after"
row. The graphics presets the target mentions come from GRI-25, which is not on this branch's base.

## Manual measurement in the browser (pending)

Same method as `docs/performance-monitoring.md` (section 2): same composition with area
damage, healing and periodic effects, same floor and speed; note browser, monitor refresh rate
and preset.

1. Publications per fight: before, a temporary `EventBus.on("damage-chart", ...)` counter;
   after, `game.playerTeam.damageChart.publisher.stats` in the console.
2. Recount commits in the React DevTools Profiler, panel open and collapsed.
3. FPS in combat and in preparation with the performance monitor, in every preset. Target: 144 FPS.

**Pending:** this implementation ran without a browser, GPU or 144 Hz monitor, so the
before/after FPS and Profiler numbers were not measured here and must be recorded on real
hardware before closing the criteria that depend on them.
