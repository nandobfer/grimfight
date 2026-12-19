import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"

const root = process.cwd()
const read = (path: string) => readFileSync(join(root, path), "utf8")

function methodBody(source: string, signature: string) {
    const start = source.indexOf(signature)
    expect(start, `missing ${signature}`).toBeGreaterThanOrEqual(0)
    let depth = 0
    for (let index = source.indexOf("{", start); index < source.length; index++) {
        if (source[index] === "{") depth++
        if (source[index] === "}") depth--
        if (depth === 0) return source.slice(start, index + 1)
    }
    throw new Error(`unterminated ${signature}`)
}

describe("Temporary effect lifecycle contracts", () => {
    describe("FxSprite", () => {
        const source = read("src/game/fx/FxSprite.ts")

        it("tracks overlaps registered through addOverlap", () => {
            const body = methodBody(source, "protected addOverlap(")
            expect(body).toContain("physics.add.overlap(this")
            expect(body).toContain("this.colliders.push(")
        })

        it("removes its round-state listener when destroyed", () => {
            expect(source).not.toContain('EventBus.once("gamestate"')
            // the round-state listener is owned by FxLifecycle (see FxLifecycle.test.ts), released on destroy
            expect(source).toContain("this.lifecycle.start()")
            expect(methodBody(source, "override destroy(")).toContain("this.lifecycle.release()")
        })

        it("destroys tracked colliders when destroyed", () => {
            expect(methodBody(source, "override destroy(")).toContain("this.releaseOverlaps()")
            expect(methodBody(source, "protected releaseOverlaps(")).toMatch(/for \(const c of this\.colliders\)[\s\S]*c\.destroy\(\)/)
        })
    })

    describe("Blizzard", () => {
        const source = read("src/game/fx/Blizzard.ts")

        it("registers both team and summon overlaps in the FxSprite collider cycle", () => {
            expect(source).not.toContain("physics.add.overlap")
            expect(source).toContain("const enemies = this.caster.getEnemyTeam()")
            expect(source).toContain("this.addOverlap(enemies,")
            expect(source).toContain("this.addOverlap(enemies.minions,")
        })

        it("expires on its own lifespan even when it hits nobody", () => {
            expect(source).toContain('this.scene.events.on("update", this.onSceneUpdate, this)')
            expect(source).not.toContain("time.delayedCall")
            const destroy = methodBody(source, "override destroy(")
            expect(destroy).toContain('events.off("update", this.onSceneUpdate, this)')
            expect(destroy).toContain("this.releaseCaster()")
            expect(destroy).toContain("super.destroy(")
        })

        it("does not end the storm or the channel from the damage effects on targets", () => {
            const hit = methodBody(source, "hit(target: Creature)")
            expect(hit).not.toContain("onExpire")
            expect(hit).not.toContain("cleanup")
            expect(hit).not.toContain("stopChanneling")
        })

        it("releases the caster channel at most once", () => {
            const release = methodBody(source, "private releaseCaster()")
            expect(release).toContain("if (this.casterReleased) return")
            expect(release).toContain("stopChanneling()")
        })
    })

    // Creature aura glow: replacing, removing and destroying are exercised with real creatures in
    // __tests__/game-creatures/CreaturePresentation.test.ts and EffectLifecycleFlows (boss glow).

    describe("Banguela flaming orbs", () => {
        const source = read("src/game/creature/classes/Banguela.ts")
        const prepare = methodBody(source, "private prepareFlamingOrb()")

        it("ties formation, hidden fireball and launch timer to one round lifetime", () => {
            expect(prepare).toContain("lifetime.add(releaseFireball)")
            expect(prepare).toContain("orb.destroy(true)")
            expect(prepare).toContain("lifetime.addTween(orb.form())")
            expect(prepare).toContain("lifetime.add(this.scene.onRoundDispose(")
            expect(prepare).toContain("lifetime.addTimer(")
        })

        it("releases everything when the target is lost before launch", () => {
            expect(prepare).toContain("resolveBanguelaOrbTarget(this.active, this.target)")
            expect(prepare).toMatch(/if \(!target\) \{\s*lifetime\.dispose\(\)\s*return\s*\}/)
            expect(prepare).not.toContain("if (!this.target) return")
        })

        it("hands the fireball to its own lifecycle only when it fires", () => {
            expect(prepare).toMatch(/lifetime\.release\(releaseFireball\)\s*lifetime\.release\(releaseOrb\)\s*lifetime\.dispose\(\)\s*fireball\.fire\(target, x, y\)/)
        })

        it("releases prepared orbs on Banguela death, destruction and round changes", () => {
            expect(prepare).toContain('lifetime.bindTo(this, ["destroy", "died"])')
            expect(prepare).toContain('lifetime.listen(EventBus, "gamestate")')
        })
    })
})
