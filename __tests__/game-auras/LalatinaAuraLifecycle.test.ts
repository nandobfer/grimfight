import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"

const root = process.cwd()

function readSource(path: string) {
    return readFileSync(join(root, path), "utf8")
}

/** Returns the body of the first method whose declaration starts with `signature`, using brace matching. */
function methodBody(source: string, signature: string): string {
    const start = source.indexOf(signature)
    expect(start, `missing ${signature}`).toBeGreaterThanOrEqual(0)

    const open = source.indexOf("{", start + signature.replace(/\{\s*$/, "").length)
    let depth = 0
    for (let index = open; index < source.length; index++) {
        if (source[index] === "{") depth++
        if (source[index] === "}") depth--
        if (depth === 0) return source.slice(open, index + 1)
    }
    throw new Error(`unbalanced body for ${signature}`)
}

/** Asserts `after` appears after `before` inside `body`. */
function expectOrder(body: string, before: string, after: string) {
    const beforeIndex = body.indexOf(before)
    const afterIndex = body.indexOf(after, beforeIndex)
    expect(beforeIndex, `missing ${before}`).toBeGreaterThanOrEqual(0)
    expect(afterIndex, `${after} must come after ${before}`).toBeGreaterThan(beforeIndex)
}

describe("Lalatina aura sync entry points", () => {
    it("CreatureGroup.add syncs placement after assigning the team", () => {
        const body = methodBody(readSource("src/game/creature/CreatureGroup.ts"), "override add(child: Creature")
        expectOrder(body, "child.team = this", "child.onPlacementChange()")
    })

    it("PlayerTeam.add relocates through the shared helper on the auto-placement path (team reset refreshes after)", () => {
        const source = readSource("src/game/creature/character/PlayerTeam.ts")
        const body = methodBody(source, "add(child: Character")
        // The auto-placement goes through placeCharacter -> placeAt -> relocateBoardUnit, before the team reset.
        expectOrder(body, "this.placeCharacter(child, exact)", "this.reset()")
        expect(methodBody(source, "    placeCharacter(child: Character,")).toContain("this.placeAt(child, ")
        expect(source).toContain("relocateBoardUnit(character, x, y, { refreshStats: options.refreshStats ?? false })")
    })

    it("PlayerTeam.normalizeBoardPlacements relocates through the shared placement point", () => {
        const body = methodBody(readSource("src/game/creature/character/PlayerTeam.ts"), "    normalizeBoardPlacements()")
        expect(body).toContain("this.placeAt(character, placement.position)")
    })

    it("PlayerTeam.reset refreshes stats after relocating units", () => {
        const body = methodBody(readSource("src/game/creature/character/PlayerTeam.ts"), "    reset() {")
        expectOrder(body, "this.normalizeBoardPlacements()", "this.resetTraits()")
    })

    it("Grid.snapCharacter relocates the displaced unit and refreshes its stats (nothing refreshes it later)", () => {
        const body = methodBody(readSource("src/game/tools/Grid.ts"), "snapCharacter(")
        expect(body).toContain("team.placeAt(other, boardCellToCenter(geometry, plan.previousCell), { refreshStats: true })")
    })

    it("Character dragend syncs the dragged unit after the grid confirmed its board cell", () => {
        const source = readSource("src/game/creature/character/Character.ts")
        const dragEnd = source.slice(source.indexOf('this.inputListeners.on(this, "dragend"'))
        expectOrder(dragEnd, "const grid = this.scene.grid", "grid.snapCharacter(")
        expectOrder(dragEnd, "grid.snapCharacter(", "this.onPlacementChange()")
        expect(methodBody(readSource("src/game/tools/Grid.ts"), "snapCharacter(")).toContain("team.placeAt(character, ")
    })
})

describe("Lalatina aura ownership", () => {
    const source = readSource("src/game/creature/classes/Lalatina.ts")

    it("delegates sync and release to the PaladinAuraController (exercised in PaladinAuraController.test.ts)", () => {
        expect(source).not.toContain("previousPlacement")
        expect(source).toContain("new PaladinAuraController<PaladinAura, Creature>(")
        expect(methodBody(source, "override onPlacementChange()")).toContain("this.auraController?.sync()")
        expect(methodBody(source, "override refreshStats()")).not.toContain("onPlacementChange")
        expect(source).toContain('this.once("destroy", () => this.auraController.release(true))')
    })

    it("defers the announcement to the next tick and only refreshes allies while the scene runs outside hydration", () => {
        expect(source).toContain("this.scene?.time.delayedCall(0, task)")
        expect(source).toContain("canRefreshAllies: () => this.scene?.usesBoard !== false && !!this.scene?.sys?.isActive() && !this.scene.isHydratingSavedRun")
    })

    it("the vow follows the active aura's row", () => {
        expect(methodBody(source, "override castAbility()")).toContain("this.aura?.placement")
    })
})

describe("aura FX and cleanup contracts", () => {
    it("PaladinAura.applyModifier only applies bonuses; FX lives in announce with a capped lifetime", () => {
        const source = readSource("src/game/systems/Aura/PaladinAura.ts")
        expect(methodBody(source, "applyModifier(")).not.toContain("new this.fx")
        const announce = methodBody(source, "announce(creatures: Creature[])")
        expectOrder(announce, "announcementAnchor(creature)", "new this.fx")
        expectOrder(announce, "new this.fx", "fx.setMaxLifetime(")
        expect(methodBody(source, "dismissFx()")).toContain("fx.cleanup()")
    })

    it("FxSprite delegates round end, lifetime and light/tween release to FxLifecycle (exercised in FxLifecycle.test.ts)", () => {
        const source = readSource("src/game/fx/FxSprite.ts")
        expect(source).not.toContain('EventBus.once("gamestate"')
        expect(source).toContain("new FxLifecycle(EventBus, () => this.onLifecycleEnd())")
        expect(methodBody(source, "protected onLifecycleEnd()")).toContain("this.cleanup()")
        expect(source).toContain("this.lifecycle.start()")
        expect(methodBody(source, "override destroy(")).toContain("this.lifecycle.release()")
        expect(methodBody(source, "addLightEffect(")).toContain("registerLightResources(this.lifecycle, this.scene, light, lightTween, undefined")
    })

    it("re-firing a projectile (ricochets) re-arms its flight limit instead of stacking timers", () => {
        const body = methodBody(readSource("src/game/objects/Projectile/Projectile.ts"), "fireAtAngle(")
        expect(body).toContain("this.lifecycle.armFlight(")
        expect(body).not.toContain("time.addEvent(")
    })

    it("CreatureGroup.removeAura cleans every child, including inactive ones", () => {
        const body = methodBody(readSource("src/game/creature/CreatureGroup.ts"), "removeAura(aura: Aura)")
        expect(body).toContain("this.getChildren(true)")
        expect(body).not.toContain("this.getChildren(true, true)")
    })
})
