import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const root = process.cwd()

function read(path: string) {
    return readFileSync(join(root, path), "utf8")
}

function sources(dir: string): Array<[string, string]> {
    return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
        const path = join(dir, entry.name)
        if (entry.isDirectory()) return sources(path)
        return entry.name.endsWith(".ts") ? [[path, read(path)] as [string, string]] : []
    })
}

describe("modifier resources go through the shared scopes", () => {
    it("no item, trait or aura keeps per-handler bookkeeping or raw registrations on its holder", () => {
        const offenders = [...sources("src/game/systems/Items"), ...sources("src/game/systems/Traits"), ...sources("src/game/systems/Aura")]
            .filter(([, source]) => /eventHandlers|timeEvents|cleanupOnDestroy|bindAuraListener|bindDestroyCleanup|\b(creature|character)(\.team)?\.(on|once)\(|this\.scene\.events\.(on|once)\(/.test(source))
            .map(([path]) => path)

        expect(offenders).toEqual([])
    })

    it("the creature releases every modifier scope once when it is destroyed", () => {
        const source = read("src/game/creature/Creature.ts")

        expect(source).toContain("readonly resourceScopes = new ResourceScopes()")
        expect(source).toMatch(/override destroy\(fromScene\?: boolean\): void \{\n\s*\/\/[^\n]*\n\s*if \(this\.scene\) \{\n\s*this\.releaseModifiers\(\)\n\s*this\.resourceScopes\?\.releaseAll\(\)/)
        expect(source).toContain("this.items.forEach((item) => item.reapply(this))")
        expect(source).toContain("item.removeFrom(this)")
        expect(source).toContain("aura.removeFrom(this)")
    })

    it("rebuilding the active traits first removes the previous instances from their units", () => {
        const source = read("src/game/creature/character/PlayerTeam.ts")
        const body = source.slice(source.indexOf("    resetTraits() {"))

        expect(body.indexOf("trait.removeFrom(character)")).toBeGreaterThan(0)
        expect(body.indexOf("trait.removeFrom(character)")).toBeLessThan(body.indexOf("TraitsRegistry.compTraits("))
    })
})

describe("input listeners never remove third-party listeners", () => {
    it.each(["src/game/systems/Items/Item.ts", "src/game/creature/Creature.ts", "src/game/creature/character/Character.ts"])("%s never calls off(event) without its handler", (path) => {
        expect(read(path)).not.toMatch(/\.off\("[^"]+"\)/)
    })
})

describe("scene teardown order", () => {
    it("gameOver emits the scene teardown after clearing the floor and before building the next one", () => {
        const source = read("src/game/scenes/Game.ts")
        const body = source.slice(source.indexOf("    gameOver(saveRecord = true) {"))
        const clear = body.indexOf("this.clearFloor()")
        const teardown = body.indexOf('this.events.emit("gameover")')
        const build = body.indexOf("this.buildFloor()")

        expect(clear).toBeGreaterThan(0)
        expect(teardown).toBeGreaterThan(clear)
        expect(build).toBeGreaterThan(teardown)
        expect(body.indexOf('EventBus.emit("gameover")')).toBeGreaterThan(build)
    })
})
