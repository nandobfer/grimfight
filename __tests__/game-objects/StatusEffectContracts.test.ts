import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"

const root = process.cwd()
const statusDir = join(root, "src/game/objects/StatusEffect")

const contextPath = join(root, "aicontext/game-status-effects.md")

function readSource(path: string) {
    return readFileSync(path, "utf8")
}

describe("Status Effect aicontext", () => {
    it("documents status effect contracts without numeric balance values", () => {
        const context = readSource(contextPath)

        for (const heading of ["### Lifecycle And Cleanup", "### Condition", "### Dot And Hot", "### Freeze", "### FireEmpowerment"]) {
            expect(context).toContain(heading)
        }

        expect(context).not.toMatch(/[0-9]/)
        expect(context).not.toContain("%")
    })
})

describe("StatusEffect Base contracts", () => {
    const basePath = join(statusDir, "StatusEffect.ts")

    it("adds itself to target on start and removes on expire", () => {
        const source = readSource(basePath)
        expect(source).toContain("start()")
        expect(source).toContain("this.target.statusEffects.add(this)")
        expect(source).toContain("expire()")
        expect(source).toContain("this.target.statusEffects.delete(this)")
    })

    it("runs periodic work for the part of the frame inside its lifetime before expiring", () => {
        const source = readSource(basePath)
        const update = source.slice(source.indexOf("update(delta: number)"), source.indexOf("protected advance("))
        expect(update).toContain("Math.min(safeDelta, this.duration - frameStart)")
        expect(update.indexOf("this.advance(activeDelta)")).toBeGreaterThan(-1)
        expect(update.indexOf("this.advance(activeDelta)")).toBeLessThan(update.indexOf("this.expire()"))
    })

    it("registers and cleans up target destruction listeners", () => {
        const source = readSource(basePath)
        expect(source).toContain("this.target.once(\"died\", this.expire, this)")
        expect(source).toContain("this.target.once(\"destroy\", this.expire, this)")
        expect(source).toContain("this.target.off(\"died\", this.expire, this)")
        expect(source).toContain("this.target.off(\"destroy\", this.expire, this)")
    })
})

describe("Condition contracts", () => {
    const condPath = join(statusDir, "Condition.ts")

    it("stores and restores modified attributes", () => {
        const source = readSource(condPath)
        expect(source).toContain("onApply()")
        expect(source).toContain("this.target.conditions.apply(this, key, this.target[key], this.values[index])")
        expect(source).toContain("onExpire()")
        expect(source).toContain("this.target.conditions.release(this, attribute)")
    })
})

describe("Dot and Hot contracts", () => {
    it("Dot implements temporal damage ticking", () => {
        const source = readSource(join(statusDir, "Dot.ts"))
        expect(source).toContain("tick()")
        expect(source).toContain("this.user.calculateDamage")
        expect(source).toContain("emitDamageEvents?: boolean")
        expect(source).toContain("this.emitDamageEvents = params.emitDamageEvents ?? true")
        expect(source).toContain("this.target.takeDamage(damage, this.user, this.damageType, crit, this.emitDamageEvents")
        expect(source).toContain("protected override advance(activeDeltaMs: number)")
        expect(source).toContain("this.runPulses(this.timeSinceLastTick, activeDeltaMs, this.tickRate, () => this.tick())")
    })

    it("Hot implements temporal healing ticking", () => {
        const source = readSource(join(statusDir, "Hot.ts"))
        expect(source).toContain("tick()")
        expect(source).toContain("this.user.calculateDamage")
        expect(source).toContain("this.target.heal(value")
        expect(source).toContain("protected override advance(activeDeltaMs: number)")
        expect(source).toContain("this.runPulses(this.timeSinceLastTick, activeDeltaMs, this.tickRate, () => this.tick())")
    })
})

describe("Freeze contracts", () => {
    it("Freeze implements Condition logic for the frozen attribute", () => {
        const source = readSource(join(statusDir, "Freeze.ts"))
        expect(source).toContain("export class Freeze extends Condition")
        expect(source).toContain("attributes: [\"frozen\"]")
        expect(source).toContain("values: [true]")
    })
})

describe("FireEmpowerment contracts", () => {
    it("applies attack speed, adds on-hit damage, and owns cleanup", () => {
        const source = readSource(join(statusDir, "FireEmpowerment.ts"))
        const enchantment = readSource(join(statusDir, "WeaponEnchantment.ts"))

        expect(source).toContain("export class FireEmpowerment extends WeaponEnchantment")
        expect(enchantment).toContain("export abstract class WeaponEnchantment extends StatusEffect")
        expect(source).toContain("this.rebuildBonus()")
        expect(enchantment).toContain("this.target.attackSpeed += this.bonus")
        expect(source).toContain("this.removeBonus()")
        expect(enchantment).toContain("this.target.attackSpeed -= this.bonus")
        expect(source).toContain("this.target.on(\"afterAttack\", this.onAfterAttack)")
        expect(source).toContain("this.user.calculateDamage(this.user.abilityPower * this.damageApRatio)")
        expect(source).toContain("victim.takeDamage(value, this.target, \"fire\", crit, false")
        expect(source).toContain("this.target.off(\"afterAttack\", this.onAfterAttack)")
        // the battle ending expires it through the common path; no private round listener
        expect(source).not.toContain("gamestate")
        expect(source).toContain("this.aura?.destroy()")
    })
})
