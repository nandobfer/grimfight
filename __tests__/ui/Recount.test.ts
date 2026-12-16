import { readFileSync } from "node:fs"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { Creature } from "../../src/game/creature/Creature"
import type { CreatureGroup } from "../../src/game/creature/CreatureGroup"
import { DamageChart } from "../../src/game/tools/DamageChart"
import { RECOUNT_PUBLISH_INTERVAL_MS } from "../../src/game/tools/RecountPublisher"

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8")

const creature = (id: string) => ({ id, name: id, level: 1 }) as unknown as Creature

function chartFor(members: Creature[]) {
    const team = { getChildren: () => members } as unknown as CreatureGroup
    return new DamageChart(team)
}

describe("DamageChart (game entry point of the Recount)", () => {
    beforeEach(() => {
        vi.useFakeTimers()
    })

    afterEach(() => {
        vi.useRealTimers()
    })

    it("sums damage, healing and shields synchronously whether the panel is open or not", () => {
        const hero = creature("hero")
        const closed = chartFor([hero])
        const open = chartFor([hero])
        open.subscribe(() => {})

        const events: [number, "normal" | "fire" | "true"][] = [
            [10, "normal"],
            [5, "fire"],
            [2, "true"],
            [10, "normal"],
        ]
        for (const chart of [closed, open]) {
            for (const [amount, type] of events) chart.plotDamage(hero, amount, type, "Attack")
            chart.plotHealing(hero, 6, "healed", "Mend")
            chart.plotHealing(hero, 4, "shielded", "Barrier")
            chart.flush()
        }
        closed.subscribe(() => {})

        const expectedDamage = events.reduce((sum, [amount]) => sum + amount, 0)
        for (const chart of [closed, open]) {
            const state = chart.getState()
            expect(state.damage[0].total).toBe(expectedDamage)
            expect(state.damage[0].physical).toBe(events.filter(([, t]) => t === "normal").reduce((s, [a]) => s + a, 0))
            expect(state.healing[0].healed).toBe(6)
            expect(state.healing[0].shielded).toBe(4)
        }
    })

    it.each([
        ["damage", "damage"],
        ["healing and shields", "healing"],
    ] as const)("a burst of real %s events triggers exactly one batched publication with the totals per source", (_label, kind) => {
        const hero = creature("hero")
        const chart = chartFor([hero])
        const listener = vi.fn()
        chart.subscribe(listener)

        const burst = [
            { amount: 3, source: "Poison" },
            { amount: 5, source: "Attack" },
            { amount: 3, source: "Poison" },
            { amount: 7, source: "Attack" },
        ]
        for (const { amount, source } of burst) {
            if (kind === "damage") chart.plotDamage(hero, amount, "poison", source)
            else chart.plotHealing(hero, amount, source === "Poison" ? "healed" : "shielded", source)
        }
        expect(listener).not.toHaveBeenCalled()

        vi.advanceTimersByTime(RECOUNT_PUBLISH_INTERVAL_MS)
        expect(listener).toHaveBeenCalledTimes(1)

        const meter = chart.getState()[kind][0]
        expect(meter.total).toBe(burst.reduce((sum, e) => sum + e.amount, 0))
        for (const detail of meter.details) {
            expect(detail.total).toBe(burst.filter((e) => e.source === detail.name).reduce((sum, e) => sum + e.amount, 0))
        }

        vi.advanceTimersByTime(RECOUNT_PUBLISH_INTERVAL_MS * 10)
        expect(listener).toHaveBeenCalledTimes(1)
    })

    it("real events with nobody listening publish nothing and show up when the panel opens", () => {
        const hero = creature("hero")
        const chart = chartFor([hero])

        chart.plotDamage(hero, 4, "normal", "Attack")
        chart.plotHealing(hero, 6, "shielded", "Barrier")
        vi.advanceTimersByTime(RECOUNT_PUBLISH_INTERVAL_MS * 10)
        expect(chart.publisher.stats.publications).toBe(0)
        expect(vi.getTimerCount()).toBe(0)

        chart.subscribe(() => {})
        expect(chart.getState().damage[0].total).toBe(4)
        expect(chart.getState().healing[0].total).toBe(6)
    })

    it("reset publishes the zeroed roster immediately and dispose releases timers and consumers", () => {
        const hero = creature("hero")
        const chart = chartFor([hero])
        const listener = vi.fn()
        chart.subscribe(listener)

        chart.plotDamage(hero, 10, "normal", "Attack")
        chart.reset()
        expect(listener).toHaveBeenCalledTimes(1)
        expect(chart.getState().damage.map((m) => [m.character.id, m.total])).toEqual([[hero.id, 0]])

        chart.plotDamage(hero, 10, "normal", "Attack")
        chart.dispose()
        vi.advanceTimersByTime(RECOUNT_PUBLISH_INTERVAL_MS * 10)
        expect(listener).toHaveBeenCalledTimes(1)
        expect(vi.getTimerCount()).toBe(0)
    })
})

describe("Recount wiring", () => {
    it("the toggle holds no subscription and never resets the meter", () => {
        const recount = read("src/ui/Recount/Recount.tsx")
        expect(recount).not.toContain("EventBus")
        expect(recount).not.toContain("reset(")
        expect(recount).not.toContain("useSceneStore")
        expect(recount).toContain("{expanded && <RecountPanel")
    })

    it("keeps the selected tab in the always-mounted toggle so reopening shows the same tab", () => {
        // No React renderer in this repo: the select/collapse/reopen cycle still needs a browser check.
        const recount = read("src/ui/Recount/Recount.tsx")
        const panel = read("src/ui/Recount/RecountPanel.tsx")
        expect(recount).toContain('useState<RecountType>("damage")')
        expect(recount).toContain("recountType={recountType} onRecountTypeChange={setRecountType}")
        expect(panel).not.toContain("useState")
        expect(panel).toContain("onRecountTypeChange(v)")
    })

    it("the open panel reads batched snapshots through useSceneStore", () => {
        const panel = read("src/ui/Recount/RecountPanel.tsx")
        expect(panel).toContain("useSceneStore(game, selectRecount)")
        expect(panel).not.toContain("EventBus")
    })

    it("the meter no longer emits per-hit events", () => {
        const chart = read("src/game/tools/DamageChart.ts")
        expect(chart).not.toContain("EventBus")
        expect(read("src/game/scenes/Game.ts")).not.toContain("emitDamageArray")
    })

    it("the scene publishes the final totals when a fight ends and resets on a new fight", () => {
        const game = read("src/game/scenes/Game.ts")
        // Behaviour of the final flush is covered in __tests__/game-scene/RecountRoundFlow.test.ts.
        // The deferred resolution (RoundFlow) publishes the totals before deciding the outcome.
        const flow = read("src/game/systems/Run/RoundFlow.ts")
        const resolve = flow.slice(flow.indexOf("    private resolve(token: number): void {"))
        expect(game).toContain("flushRoundTotals: () => this.playerTeam.damageChart.flush()")
        expect(resolve.indexOf("this.host.flushRoundTotals()")).toBeGreaterThan(-1)
        expect(resolve.indexOf("this.host.flushRoundTotals()")).toBeLessThan(resolve.indexOf("this.host.isEnemyWiped()"))

        // Only a new scene and a new fight zero the meter; game over keeps the last fight until startRound.
        expect(game.match(/damageChart\.reset\(\)/g)).toHaveLength(2)
        const create = game.slice(game.indexOf("    create() {"), game.indexOf("    disposeSceneBindings() {"))
        expect(create).toContain("this.playerTeam.damageChart.reset()")

        const prepare = game.slice(game.indexOf("            prepareBattle: () => {"), game.indexOf("            defer: (callback) => {"))
        expect(prepare).toContain("this.playerTeam.damageChart.reset()")
        const start = flow.slice(flow.indexOf("    start(): boolean {"), flow.indexOf("    requestEnd(): void {"))
        expect(start.indexOf("this.host.prepareBattle()")).toBeLessThan(start.indexOf('this.host.setState("fighting")'))

        const dispose = game.slice(game.indexOf("    disposeSceneBindings() {"), game.indexOf("    private resetRuntimeRunState() {"))
        expect(dispose).toContain("damageChart?.dispose")
    })
})
