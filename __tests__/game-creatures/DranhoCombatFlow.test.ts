import { afterAll, describe, expect, it, vi } from "vitest"
import type { Game } from "../../src/game/scenes/Game"
import type { Creature } from "../../src/game/creature/Creature"
import { DRANHO_CHANNEL_TICK_MS } from "../../src/game/creature/classes/DranhoChannel"
import { applyThresholdUntargetable } from "../../src/game/systems/Combat/ThresholdUntargetable"

// Phaser boundary double for Character: mirrors the Creature contracts Dranho relies on
// (update dispatch, channel locks, target search, damage and death).
vi.mock("../../src/game/creature/character/Character", async () => {
    const { EventEmitter } = await import("node:events")
    return {
        Character: class extends EventEmitter {
            x = 0
            y = 0
            depth = 1
            facing = "down"
            active = true
            health = 1000
            maxHealth = 1000
            abilityPower = 100
            attackLocked = false
            moveLocked = false
            manaLocked = false
            frozen = false
            attacking = false
            canBeTargeted = true
            target?: Creature
            anims: { currentAnim?: { key: string } } = {}
            team = { getChildren: () => [this] }
            constructor(public scene: { state: string; enemies: Creature[]; finishRound(): void }) {
                super()
            }
            getAnimationTextureName() {
                return "dranho"
            }
            play(config: { key: string } | string) {
                this.anims.currentAnim = { key: typeof config === "string" ? config : config.key }
                return this
            }
            idle() {
                this.play(`dranho-idle-${this.facing}`)
            }
            stopMoving() {}
            updateFacingDirection() {}
            isInAttackRange() {
                return true
            }
            moveToTarget() {}
            avoidOtherCharacters() {}
            startChanneling() {
                this.attackLocked = true
                this.manaLocked = true
                this.moveLocked = true
            }
            stopChanneling() {
                this.attackLocked = false
                this.manaLocked = false
                this.moveLocked = false
            }
            calculateDamage(value: number) {
                return { value, crit: false }
            }
            newTarget() {
                this.stopMoving()
                this.idle()
                this.target = this.scene.enemies.find((enemy) => enemy.active && enemy.canBeTargeted)
            }
            refreshStats() {}
            takeDamage(damage: number) {
                this.health -= damage
                if (this.health <= 0) this.die()
                return damage
            }
            die() {
                this.active = false
                this.scene.finishRound()
            }
            withTargetUpdate() {}
            update() {
                if (this.scene.state === "idle") return
                if (this.target) this.withTargetUpdate()
                else this.newTarget()
            }
        },
    }
})

import { Dranho } from "../../src/game/creature/classes/Dranho"

vi.stubGlobal("Phaser", {
    BlendModes: { ADD: 1 },
    Math: {
        Vector2: class {
            constructor(public x: number, public y: number) {}
        },
    },
})
afterAll(() => vi.unstubAllGlobals())

type FakeGraphic = ReturnType<typeof createGraphic>

function createGraphic() {
    const graphic = {
        destroyed: false,
        draws: 0,
        setDepth: () => graphic,
        setBlendMode: () => graphic,
        clear: () => {},
        fillStyle: () => {},
        fillCircle: () => {},
        lineStyle: () => {},
        strokeCircle: () => {},
        beginPath: () => {},
        moveTo: () => {},
        lineTo: () => {},
        strokePath: () => {
            if (graphic.destroyed) throw new Error("drawing on a destroyed beam")
            graphic.draws++
        },
        destroy: () => {
            graphic.destroyed = true
        },
    }
    return graphic
}

class FakeEnemy {
    active = true
    canBeTargeted = true
    x = 100
    y = 0
    depth = 1
    armor = 0
    shield = 0
    health: number
    target?: unknown
    damageTaken = 0
    onDamaged?: (attacker: Dranho) => void

    constructor(public scene: FakeScene, public name: string, public maxHealth = 10_000) {
        this.health = maxHealth
    }

    takeDamage(damage: number, attacker: Dranho) {
        this.damageTaken += damage
        this.health -= damage
        if (this.health <= 0) {
            this.die()
            return damage
        }
        this.onDamaged?.(attacker)
        return damage
    }

    /** Same contract as Creature.removeFromEnemyTarget */
    removeFromEnemyTarget(untargetable?: number) {
        for (const enemy of this.scene.players) {
            if (enemy.target === (this as unknown as Creature)) enemy.target = undefined
        }
        if (untargetable) {
            this.canBeTargeted = false
            this.scene.time.delayedCall(untargetable, () => {
                this.canBeTargeted = true
            })
        }
    }

    glowTemporarily() {}

    die() {
        this.active = false
        this.scene.finishRound()
    }
}

class FakeScene {
    state: "idle" | "fighting" = "fighting"
    enemies: FakeEnemy[] = []
    players: Dranho[] = []
    graphics: FakeGraphic[] = []
    roundsFinished = 0
    timers: { at: number; callback: () => void }[] = []
    now = 0

    add = {
        graphics: () => {
            const graphic = createGraphic()
            this.graphics.push(graphic)
            return graphic
        },
        particles: () => ({ explode: () => {}, destroy: () => {} }),
    }

    time = {
        delayedCall: (delay: number, callback: () => void) => {
            this.timers.push({ at: this.now + delay, callback })
        },
    }

    /** Same shape as Game.finishRound → endRoundSoon: leave fighting once a side is wiped. */
    finishRound() {
        const enemiesWiped = this.enemies.every((enemy) => !enemy.active)
        const playersWiped = this.players.every((player) => !player.active)
        if (this.state === "fighting" && (enemiesWiped || playersWiped)) {
            this.state = "idle"
            this.roundsFinished++
        }
    }

    /** Phaser only updates active group members. */
    frame(delta: number) {
        this.now += delta
        const due = this.timers.filter((timer) => timer.at <= this.now)
        this.timers = this.timers.filter((timer) => timer.at > this.now)
        due.forEach((timer) => timer.callback())
        for (const player of this.players) {
            if (player.active) player.update(this.now, delta)
        }
    }
}

function setup(enemies: (scene: FakeScene) => FakeEnemy[]) {
    const scene = new FakeScene()
    const dranho = new Dranho(scene as unknown as Game, "test")
    scene.players.push(dranho)
    scene.enemies = enemies(scene)
    return { scene, dranho }
}

function currentBeam(scene: FakeScene) {
    return scene.graphics.at(-1)
}

function expectChannelReleased(scene: FakeScene, dranho: Dranho) {
    expect(scene.graphics.every((graphic) => graphic.destroyed)).toBe(true)
    expect(dranho.attackLocked).toBe(false)
    expect(dranho.moveLocked).toBe(false)
}

describe("Dranho combat flow when the channel target is lost", () => {
    it("Slime split from the channel tick: no exception, beam and locks released, loop moves on and the round ends", () => {
        const { scene, dranho } = setup((scene) => [new FakeEnemy(scene, "slime"), new FakeEnemy(scene, "other", 1)])
        const [slime, other] = scene.enemies
        slime.onDamaged = () => {
            // Slime.trySplit → enterSplitSplashState
            const clone = new FakeEnemy(scene, "slime-clone", 1)
            clone.canBeTargeted = false
            scene.time.delayedCall(DRANHO_CHANNEL_TICK_MS * 2, () => {
                clone.canBeTargeted = true
            })
            scene.enemies.push(clone)
            slime.removeFromEnemyTarget(DRANHO_CHANNEL_TICK_MS * 2)
            slime.onDamaged = undefined
        }

        scene.frame(0)
        expect(dranho.target).toBe(slime)

        expect(() => scene.frame(DRANHO_CHANNEL_TICK_MS)).not.toThrow()
        expect(slime.damageTaken).toBeGreaterThan(0)
        expectChannelReleased(scene, dranho)
        expect(dranho.target).toBe(other)

        expect(() => scene.frame(DRANHO_CHANNEL_TICK_MS)).not.toThrow()
        expect(other.active).toBe(false)

        for (let i = 0; i < 20 && scene.state === "fighting"; i++) {
            for (const enemy of scene.enemies) enemy.health = Math.min(enemy.health, 1)
            expect(() => scene.frame(DRANHO_CHANNEL_TICK_MS)).not.toThrow()
        }

        expect(scene.state).toBe("idle")
        expect(scene.roundsFinished).toBe(1)
        expectChannelReleased(scene, dranho)
    })

    it("Night Edge from the channel tick: no exception, beam and locks released, no damage on the untargetable enemy", () => {
        const { scene, dranho } = setup((scene) => [new FakeEnemy(scene, "nightedge", 100), new FakeEnemy(scene, "other")])
        const [bearer, other] = scene.enemies
        applyThresholdUntargetable(bearer as unknown as Creature, { key: "nightedge", threshold: 0.99, duration: DRANHO_CHANNEL_TICK_MS * 10, source: "Night Edge" })

        scene.frame(0)
        expect(() => scene.frame(DRANHO_CHANNEL_TICK_MS)).not.toThrow()

        expect(bearer.canBeTargeted).toBe(false)
        expectChannelReleased(scene, dranho)
        expect(dranho.target).toBe(other)

        const bearerDamage = bearer.damageTaken
        scene.frame(DRANHO_CHANNEL_TICK_MS)
        scene.frame(DRANHO_CHANNEL_TICK_MS)
        expect(bearer.damageTaken).toBe(bearerDamage)
        expect(other.damageTaken).toBeGreaterThan(0)
        expect(currentBeam(scene)?.destroyed).toBe(false)
    })

    it("death of the target by the channel tick ends the round without drawing a beam on the corpse, and the next fight channels again", () => {
        const { scene, dranho } = setup((scene) => [new FakeEnemy(scene, "last", 1)])
        const [last] = scene.enemies

        scene.frame(0)
        scene.frame(DRANHO_CHANNEL_TICK_MS / 2)
        const beam = currentBeam(scene)
        const drawsBeforeKill = beam?.draws ?? 0

        expect(() => scene.frame(DRANHO_CHANNEL_TICK_MS)).not.toThrow()

        expect(last.active).toBe(false)
        expect(scene.state).toBe("idle")
        expect(scene.roundsFinished).toBe(1)
        expect(beam?.draws).toBe(drawsBeforeKill)
        expectChannelReleased(scene, dranho)

        // next fight
        const fresh = new FakeEnemy(scene, "fresh")
        scene.enemies = [fresh]
        dranho.refreshStats()
        dranho.target = undefined
        scene.state = "fighting"

        scene.frame(0)
        scene.frame(DRANHO_CHANNEL_TICK_MS)
        expect(fresh.damageTaken).toBeGreaterThan(0)
        expect(currentBeam(scene)?.destroyed).toBe(false)
        expect(dranho.attackLocked).toBe(true)
    })

    it("Dranho dying from thorns triggered by his own channel tick removes the beam and the locks", () => {
        const { scene, dranho } = setup((scene) => [new FakeEnemy(scene, "thorny")])
        const [thorny] = scene.enemies
        thorny.onDamaged = (attacker) => {
            attacker.takeDamage(attacker.health, thorny as unknown as Creature, "normal")
        }

        scene.frame(0)
        expect(() => scene.frame(DRANHO_CHANNEL_TICK_MS)).not.toThrow()

        expect(dranho.active).toBe(false)
        expect(scene.state).toBe("idle")
        expectChannelReleased(scene, dranho)
    })

    it("Dranho killed by an enemy while channeling removes the beam at once, even though dead units stop updating", () => {
        const { scene, dranho } = setup((scene) => [new FakeEnemy(scene, "killer")])
        const [killer] = scene.enemies

        scene.frame(0)
        scene.frame(DRANHO_CHANNEL_TICK_MS / 2)
        expect(currentBeam(scene)?.destroyed).toBe(false)

        dranho.takeDamage(dranho.health, killer as unknown as Creature, "normal")
        scene.frame(DRANHO_CHANNEL_TICK_MS)

        expect(dranho.active).toBe(false)
        expectChannelReleased(scene, dranho)
    })

    it("round ending from outside while channeling removes the beam and the locks", () => {
        const { scene, dranho } = setup((scene) => [new FakeEnemy(scene, "enemy")])

        scene.frame(0)
        scene.frame(DRANHO_CHANNEL_TICK_MS / 2)
        expect(currentBeam(scene)?.destroyed).toBe(false)

        scene.state = "idle"
        scene.frame(DRANHO_CHANNEL_TICK_MS / 2)

        expectChannelReleased(scene, dranho)
    })
})

describe("Dranho combat flow when an ally invalidates the target between frames", () => {
    it("releases the beam and locks while no enemy is valid, then resumes on the same enemy with a fresh cadence", () => {
        const { scene, dranho } = setup((scene) => [new FakeEnemy(scene, "nightedge", 100)])
        const [bearer] = scene.enemies
        const untargetableMs = DRANHO_CHANNEL_TICK_MS * 3
        applyThresholdUntargetable(bearer as unknown as Creature, { key: "nightedge", threshold: 0.99, duration: untargetableMs, source: "Night Edge" })

        scene.frame(0)
        scene.frame(DRANHO_CHANNEL_TICK_MS * 0.9)
        expect(currentBeam(scene)?.destroyed).toBe(false)
        const damageBeforeAlly = bearer.damageTaken

        // an ally's hit triggers Night Edge outside Dranho's update
        bearer.takeDamage(2, dranho)
        expect(dranho.target).toBeUndefined()

        expect(() => scene.frame(DRANHO_CHANNEL_TICK_MS * 0.05)).not.toThrow()
        expectChannelReleased(scene, dranho)
        expect(dranho.target).toBeUndefined()

        // stays released while searching
        scene.frame(DRANHO_CHANNEL_TICK_MS)
        expectChannelReleased(scene, dranho)

        // enemy targetable again: Dranho picks it up and channels from zero
        while (!bearer.canBeTargeted) scene.frame(DRANHO_CHANNEL_TICK_MS)
        scene.frame(0)
        expect(dranho.target).toBe(bearer)

        const damageOnResume = bearer.damageTaken
        scene.frame(DRANHO_CHANNEL_TICK_MS * 0.2)
        expect(bearer.damageTaken).toBe(damageOnResume)
        expect(currentBeam(scene)?.destroyed).toBe(false)
        expect(damageOnResume).toBeGreaterThanOrEqual(damageBeforeAlly)

        scene.frame(DRANHO_CHANNEL_TICK_MS)
        expect(bearer.damageTaken).toBeGreaterThan(damageOnResume)
    })
})
