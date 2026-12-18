import { CrossbowMuzzleFlash } from "../../fx/CrossbowMuzzleFlash"
import { Arrow } from "../../objects/Projectile/Arrow"
import { Game } from "../../scenes/Game"
import { acquireDynamicLight } from "../../systems/Graphics/SceneGraphics"
import { Character } from "../character/Character"
import { vaniaMuzzle, vaniaShotFrame } from "./VaniaCrossbow"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"

export class Vania extends Character {
    static override readonly profile: CreatureProfileOverrides = {
        baseAttackSpeed: 1.35,
        baseAttackDamage: 15,
        baseAttackRange: 4,
        baseMaxHealth: 200,
        baseMaxMana: 0,
        abilityName: "Silver Bolt",
    }

    manaLocked: boolean = true
    attacksCount = 0
    /** Last attack variant drawn: the two shots alternate (a visual choice, never from the run RNG). */
    private attackVariant: 1 | 2 = 2

    constructor(scene: Game, id: string) {
        super(scene, "vania", id)
    }

    static override describeAbility(sheet: CharacterSheet): string {
        return `Every [primary.main:3rd attack] shoots a silver arrow at the enemy, dealing [secondary.main:${Math.round(
            sheet.attackDamage + sheet.abilityPower * 0.7
        )}][error.main: (100% AD)][info.main: (70% AP)] true damage.`
    }

    /**
     * The two shots only differ in how they look, so they alternate instead of drawing from
     * `Phaser.Math.RND`, the generator the run also uses for loot: attacking never moves its state.
     */
    override getAttackingAnimation(): string {
        this.attackVariant = this.attackVariant === 1 ? 2 : 1
        return `attacking${this.attackVariant}`
    }

    muzzle(): { x: number; y: number } {
        return vaniaMuzzle(this, vaniaShotFrame(this.anims?.currentAnim?.key))
    }

    // levelUp(): void {
    //     super.levelUp()

    //     this.baseAttackDamage += 10
    // }

    override landAttack() {
        if (!this.target || !this?.active) return

        this.attacksCount += 1

        const arrow = new Arrow(this.scene, this.x, this.y, this)
        const silver = this.attacksCount === 3

        if (silver) {
            this.attacksCount = 0

            this.makeSilverBolt(arrow)
        }

        arrow.fire(this.target)
        this.flashCrossbow(arrow.rotation, silver)
    }

    /** With the rig atlas, a short flash marks the drawn crossbow firing. */
    flashCrossbow(angle: number, silver: boolean): CrossbowMuzzleFlash | undefined {
        const muzzle = this.muzzle()
        if (muzzle.x === this.x && muzzle.y === this.y) return undefined
        return new CrossbowMuzzleFlash(this.scene, muzzle.x, muzzle.y, angle, this.depth + 1, silver)
    }

    makeSilverBolt(arrow: Arrow, from: { x: number; y: number } = this) {
        arrow.setPipeline("Light2D")
        const light = acquireDynamicLight(this.scene, from.x, from.y, 45, 0xffffff, 10, () => {
            // taken back by a preset switch: the bolt keeps flying unlit
            if (arrow.light === light) arrow.light = undefined
        })
        arrow.light = light
        // arrow.setScale(0.15, 0.15)
        arrow.onHit = (target) => {
            const { value, crit } = this.calculateDamage(this.attackDamage + this.abilityPower * 0.7)
            target.takeDamage(value, this, "true", crit, true, this.abilityName, "basic-attack")
            this.onHit(target)
            arrow.destroy()
        }

        const handleUpdate = () => {
            if (arrow.active && arrow.light) {
                arrow.light.setPosition(arrow.x, arrow.y)
            }
        }
        this.scene.events.on("update", handleUpdate)
        arrow.once("destroy", () => {
            this.scene.events.off("update", handleUpdate)
            if (arrow?.light) {
                arrow.light = undefined
            }
        })
    }

    override refreshStats(): void {
        super.refreshStats()
        this.attacksCount = 0
    }
}
