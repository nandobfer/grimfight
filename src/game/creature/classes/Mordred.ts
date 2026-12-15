import { Game } from "../../scenes/Game"
import { Character } from "../character/Character"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"

export class Rogue extends Character {
    static override readonly profile: CreatureProfileOverrides = {
        baseAttackSpeed: 1.5,
        baseSpeed: 130,
        baseAttackDamage: 15,
        baseCritChance: 20,
        abilityName: "Shadow Step",
    }

    constructor(scene: Game, id: string) {
        super(scene, "mordred", id)
    }

    static override describeAbility(sheet: CharacterSheet): string {
        return `Teleports behind the [primary.main:most distant] target and immediately attacks, dealing [error.main:${Math.round(
            sheet.attackDamage * 4
        )} (400% AD)] damage.`
    }

    override castAbility(): void {
        this.casting = true
        this.removeFromEnemyTarget(1000)
        const target = this.getFartestEnemy()

        if (target) {
            this.target = target
            const direction = target.getOppositeDirection()
            const directionFactor = (target.avoidanceRange - 15) * (direction === "down" || direction === "right" ? 1 : -1)
            this.createTeleportSmoke()
            this.teleportTo(target.x + directionFactor, target.y + directionFactor)
            const damage = this.calculateDamage(this.attackDamage * 4)
            target.takeDamage(damage.value, this, "normal", damage.crit, true, this.abilityName)
            this.createTeleportSmoke()
        }

        // on animation complete, if any
        this.casting = false
    }

    // Add this method for teleport smoke effect
    private createTeleportSmoke(): void {
        const smokeParticles = this.scene.add.particles(this.x, this.y, "blood", {
            lifespan: { min: 300, max: 600 },
            speed: { min: 20, max: 60 },
            scale: { start: 0.4, end: 0 },
            alpha: { start: 0.8, end: 0 },
            quantity: 8,
            // blendMode: "NORMAL",
            tint: 0xfff,
            angle: { min: 0, max: 360 },
            gravityY: -20,
        })

        // Explode the particles (one-time burst)
        smokeParticles.explode(15)

        // Auto-destroy after particles finish
        this.scene.time.delayedCall(600, () => {
            smokeParticles.destroy()
        })
    }

    override refreshStats(): void {
        super.refreshStats()
        this.mana = this.maxMana * 0.9
    }
}
