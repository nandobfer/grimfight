import { EventEmitter } from "node:events"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { relocateBoardUnit } from "../../src/game/tools/boardRelocation"
import { bindDestroyCleanup } from "../../src/game/tools/destroyCleanup"

/** Unit whose stat refresh reapplies an item and a trait the way Item/Trait.cleanupOnDestroy do. */
class EquippedUnit extends EventEmitter {
    eventHandlers: Record<string, Function> = {}
    boardX = 64
    boardY = 100
    body = null
    cleanups: string[] = []

    setPosition() {}
    reset() {}
    onPlacementChange() {}

    refreshStats() {
        bindDestroyCleanup(this, "item_kraken", () => this.cleanups.push("item"))
        bindDestroyCleanup(this, "trait_holy", () => this.cleanups.push("trait"))
    }
}

describe("bindDestroyCleanup", () => {
    it("repeated swaps that refresh an equipped ally keep a stable number of destroy listeners", () => {
        const ally = new EquippedUnit()
        ally.refreshStats()
        const baseline = ally.listenerCount("destroy")

        for (let swap = 0; swap < 20; swap++) {
            relocateBoardUnit(ally, swap % 2 ? 64 : 128, 100, { refreshStats: true })
        }

        expect(ally.listenerCount("destroy")).toBe(baseline)
        expect(baseline).toBe(2)
    })

    it("runs each cleanup exactly once when the unit is destroyed and leaves no hook behind", () => {
        const ally = new EquippedUnit()
        for (let index = 0; index < 5; index++) ally.refreshStats()

        ally.emit("destroy")

        expect(ally.cleanups.sort()).toEqual(["item", "trait"])
        expect(ally.listenerCount("destroy")).toBe(0)
        expect(Object.keys(ally.eventHandlers)).toEqual([])
    })
})

describe("items and traits register destroy cleanup through the idempotent helper", () => {
    const root = process.cwd()

    function sources(dir: string): Array<[string, string]> {
        return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
            const path = join(dir, entry.name)
            if (entry.isDirectory()) return sources(path)
            return entry.name.endsWith(".ts") ? [[path, readFileSync(path, "utf8")] as [string, string]] : []
        })
    }

    it("no item or trait stacks a raw once(\"destroy\") cleanup on reapplication", () => {
        const offenders = [...sources(join(root, "src/game/systems/Items")), ...sources(join(root, "src/game/systems/Traits"))]
            .filter(([, source]) => /\.once\("destroy", \(\) => this\.cleanup\(/.test(source))
            .map(([path]) => path)

        expect(offenders).toEqual([])
    })
})
