import { describe, expect, it } from "vitest"
import { grantedShield, healedHealth, mitigatedDamage, resolveIncomingDamage } from "../../src/game/creature/components/CreatureDamage"
import { deathPose, facingFromAngle, oppositeDirection, type Direction } from "../../src/game/creature/components/CreatureFacing"

describe("damage resolution", () => {
    it("uses the attacker's penetration before shield absorption, except for true damage", () => {
        const hit = { damage: 100, armor: 50, armorPenetration: 0.3, shield: 40 }
        expect(resolveIncomingDamage({ ...hit, type: "fire" })).toMatchObject({
            finalDamage: 65, absorbed: 40, healthDamage: 25, shieldBroken: true,
        })
        expect(resolveIncomingDamage({ ...hit, type: "true" }).finalDamage).toBe(hit.damage)
        expect(resolveIncomingDamage({ ...hit, type: "normal", armor: 0 }).finalDamage).toBe(hit.damage)
        expect(resolveIncomingDamage({ ...hit, type: "normal", armor: 150 })).toMatchObject({
            type: "block", finalDamage: 0, shieldLeft: hit.shield,
        })
    })

    it("mitigation is finite, never negative and shrinks as armor grows; true damage ignores armor", () => {
        const armors = [0, 10, 40, 80]
        const values = armors.map((armor) => mitigatedDamage(100, "normal", armor))
        for (const value of values) {
            expect(Number.isFinite(value)).toBe(true)
            expect(value).toBeGreaterThanOrEqual(0)
        }
        for (let index = 1; index < values.length; index++) expect(values[index]).toBeLessThan(values[index - 1])
        expect(mitigatedDamage(100, "normal", 1_000)).toBe(0)
        expect(mitigatedDamage(100, "true", 80)).toBe(100)
    })

    it("a hit stopped by the armor becomes a block", () => {
        expect(resolveIncomingDamage({ damage: 100, type: "normal", armor: 1_000, shield: 0 }).type).toBe("block")
        expect(resolveIncomingDamage({ damage: 100, type: "fire", armor: 0, shield: 0 }).type).toBe("fire")
    })

    it("the shield absorbs first, the remainder goes to health, and breaking is reported once it empties", () => {
        const partial = resolveIncomingDamage({ damage: 30, type: "true", armor: 0, shield: 50 })
        expect(partial).toMatchObject({ finalDamage: 30, absorbed: 30, healthDamage: 0, shieldLeft: 20, shieldBroken: false })

        const breaking = resolveIncomingDamage({ damage: 80, type: "true", armor: 0, shield: 50 })
        expect(breaking).toMatchObject({ absorbed: 50, healthDamage: 30, shieldLeft: 0, shieldBroken: true })
        expect(breaking.absorbed + breaking.healthDamage).toBe(breaking.finalDamage)

        const unshielded = resolveIncomingDamage({ damage: 80, type: "true", armor: 0, shield: 0 })
        expect(unshielded).toMatchObject({ absorbed: 0, healthDamage: 80, shieldBroken: false })
    })

    it("healing and shields are capped by max health", () => {
        expect(healedHealth(40, 100, 30)).toBe(70)
        expect(healedHealth(90, 100, 30)).toBe(100)
        expect(grantedShield(0, 500, 100)).toBe(100)
        expect(grantedShield(20, -50, 100)).toBe(0)
    })
})

describe("facing", () => {
    it("maps angles to the four sprite directions", () => {
        const cases: [number, Direction][] = [
            [0, "right"],
            [Math.PI / 2, "down"],
            [Math.PI, "left"],
            [-Math.PI, "left"],
            [-Math.PI / 2, "up"],
        ]
        for (const [angle, facing] of cases) expect(facingFromAngle(angle)).toBe(facing)
    })

    it("opposite directions pair up, and a dead unit lies left or right", () => {
        const all: Direction[] = ["up", "down", "left", "right"]
        for (const facing of all) expect(oppositeDirection(oppositeDirection(facing))).toBe(facing)
        expect(oppositeDirection("left")).toBe("right")
        expect(oppositeDirection("up")).toBe("down")

        expect(deathPose("up").facing).toBe("left")
        expect(deathPose("down").facing).toBe("right")
        expect(Math.sign(deathPose("left").rotation)).toBe(-Math.sign(deathPose("right").rotation))
    })
})
