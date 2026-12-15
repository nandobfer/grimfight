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
        expect(recount).toContain("{expanded && <RecountPanel game={props.game} />}")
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
        const end = game.slice(game.indexOf("    endRoundSoon() {"), game.indexOf("    private finishRoundNow() {"))
        expect(end.indexOf("this.stopBattleTimer()")).toBeLessThan(end.indexOf("this.playerTeam.damageChart.flush()"))
        expect(end.indexOf("this.playerTeam.damageChart.flush()")).toBeLessThan(end.indexOf('this.changeState("idle")'))

        const start = game.slice(game.indexOf("    startRound() {"), game.indexOf("    spawnItem("))
        expect(start.indexOf("this.playerTeam.damageChart.reset()")).toBeLessThan(start.indexOf('this.changeState("fighting")'))

        const dispose = game.slice(game.indexOf("    disposeSceneBindings() {"), game.indexOf("    private resetRuntimeRunState() {"))
        expect(dispose).toContain("damageChart?.dispose")
    })
})
