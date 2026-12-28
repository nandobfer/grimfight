import { canReach } from "../../systems/Adventure/Heroes/AdventureRangedGeometry"
import { FlamingOrbFx } from "../../fx/FlamingOrbFx"
import { Fireball } from "../../objects/Projectile/Fireball"
import { Game } from "../../scenes/Game"
import { EventBus } from "../../tools/EventBus"
import { Lifetime } from "../../tools/Lifetime"
import type { DamageType } from "../../ui/DamageNumbers"
import { resolveBanguelaOrbTarget } from "./BanguelaOrbs"
import { AlternatingAttackCharacter } from "../character/AlternatingAttackCharacter"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"

export class Banguela extends AlternatingAttackCharacter {
    private static readonly FIREBALL_VISUAL_SCALE = 0.65
    private static readonly ORB_EXIT_DISTANCE = 48

    static override readonly profile: CreatureProfileOverrides = {
        baseAttackSpeed: 1,
        baseAttackRange: 3,
        baseManaPerSecond: 10,
        baseMaxMana: 125,
        baseMaxHealth: 400,
        baseAttackDamage: 25,
        abilityName: "Flaming Orbs",
    }

    constructor(scene: Game, id: string) {
        super(scene, "banguela", id)
    }

    static override describeAbility(sheet: CharacterSheet): string {
        return `Launches [info.main:${Math.floor(sheet.abilityPower * 0.05)} (5% AP)] fireballs at the target, each dealing [error.main:${Math.round(
            sheet.attackDamage * 1,
        )} (100% AD)] damage.`
    }

    override get basicAttackHitFx(): DamageType {
        return "fire"
    }

    createFireball() {
        return new Fireball(this.scene, this.x, this.y, this, Banguela.FIREBALL_VISUAL_SCALE)
    }

    override landAttack() {
        if (!this.target || !this?.active) return

        const fireball = this.createFireball()
        fireball.damageType = "normal"
        fireball.fire(this.target)
    }

    override castAbility(_multiplier = 1): void {
        this.casting = true

        const fireballsCount = Math.floor(this.abilityPower * 0.05)
        for (let count = 1; count <= fireballsCount; count++) {
            if (!this?.active) break
            this.prepareFlamingOrb()
            if (count === 1) this.scene.audioDirector?.emit("orbIgnite", this, this, false, this.target)
        }

        this.casting = false
    }

    /**
     * Each prepared orb owns its charge sprite, growth tween, hidden fireball and
     * launch timer. If the target is lost, Banguela dies or the round ends before launch,
     * everything is released without firing.
     */
    readonly preparing = new Set<{ x: number; y: number; until: number }>()
    orbShot() {
        const fireball = this.createFireball().asOrb()
        fireball.onHit = (target) => {
            fireball.destroy(true)
            const { value, crit } = this.calculateDamage(this.attackDamage * 1)
            target.takeDamage(value, this, "fire", crit, true, this.abilityName)
        }

        return fireball
    }
    prepareFlamingOrb(point = this.randomPointAround(), remaining?: number) {
        const { x, y } = point
        const lifetime = new Lifetime()
        const fireball = this.orbShot()
        const releaseFireball = () => fireball.destroy(true)
        lifetime.add(releaseFireball)
        const orb = new FlamingOrbFx(this.scene, x, y)
        orb.setDepth(fireball.depth)
        fireball.light?.setPosition(x, y)
        this.scene.perRoundFx.add(orb)
        const group = this.scene.perRoundFx
        const releaseOrb = () => {
            group.remove(orb, false, false)
            orb.destroy(true)
        }
        lifetime.add(releaseOrb)

        lifetime.addTween(orb.form())
        lifetime.bindTo(this, ["frozen"])
        lifetime.add(this.scene.onRoundDispose(() => lifetime.dispose()))

        const delay = remaining ?? Phaser.Math.FloatBetween(200, 1200)
        if (this.control) {
            const state = { x, y, until: this.scene.combatClock.nowMs + delay }
            this.preparing.add(state)
            lifetime.add(() => this.preparing.delete(state))
        }
        lifetime.addTimer(
            this.scene.time.delayedCall(delay, () => {
                if (lifetime.disposed) return
                const target = resolveBanguelaOrbTarget(this.active, this.target)
                if (!target) {
                    lifetime.dispose()
                    return
                }
                if (this.control && (!canReach(this, target) || !this.control.clearLine({ x, y }, target))) {
                    lifetime.dispose()
                    return
                }

                lifetime.release(releaseFireball)
                lifetime.release(releaseOrb)
                lifetime.dispose()
                fireball.fire(target, x, y)
                if (!fireball.active) return releaseOrb()

                // Follow the actual physics displacement, including accelerated combat.
                const exit = new Lifetime()
                exit.add(releaseOrb)
                exit.add(() => {
                    fireball.alpha = 1
                })
                exit.bindTo(fireball)
                exit.add(this.scene.onRoundDispose(() => exit.dispose()))
                fireball.alpha = 0
                // At 10× a single physics step can cover the entire exit before the first render.
                let blendRendered = false
                exit.on(this.scene.events, "render", () => {
                    if (fireball.alpha > 0 && orb.alpha > 0) blendRendered = true
                })
                exit.on(this.scene.events, "postupdate", () => {
                    const travelled = Math.hypot(fireball.x - x, fireball.y - y) / Banguela.ORB_EXIT_DISTANCE
                    const progress = blendRendered ? travelled : Math.min(travelled, 0.5)
                    if (progress >= 1) return exit.dispose()
                    orb.setPosition(fireball.x, fireball.y)
                    orb.alpha = 1 - progress * progress
                    fireball.alpha = progress
                })
            }),
        )

        lifetime.bindTo(this, ["destroy", "died"])
        lifetime.listen(EventBus, "gamestate")
    }
}
