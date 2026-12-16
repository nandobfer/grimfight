import { Arrow } from "../../objects/Projectile/Arrow"
import { Game } from "../../scenes/Game"
import { acquireDynamicLight } from "../../systems/Graphics/SceneGraphics"
import { Character } from "../character/Character"
import { VANIA_ATTACK_ROW } from "../visual/LpcSpritesheetLayout"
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

    constructor(scene: Game, id: string) {
        super(scene, "vania", id)
    }

    static override describeAbility(sheet: CharacterSheet): string {
        return `Every [primary.main:3rd attack] shoots a silver arrow at the enemy, dealing [secondary.main:${Math.round(
            sheet.attackDamage + sheet.abilityPower * 0.7
        )}][error.main: (100% AD)][info.main: (70% AP)] true damage.`
    }

    /**
     * Legacy LPC sheet only (the rig atlas brings its own attacks and impact frames, GRI-58): both
     * attacks play the crossbow row, so Vania picks `attacking1`/`attacking2` like the others with
     * either visual and the bolt leaves on the same moment.
     */
    override extractAttackingAnimation() {
        const row = VANIA_ATTACK_ROW
        for (const key of ["attacking1", "attacking2"] as const) {
            this.extractAnimationsFromSpritesheet(key, row.startingFrame, row.usedFramesPerRow)
            this.setAttackAnimationImpactFrame(key, row.impactFrame)
        }
    }

    // levelUp(): void {
    //     super.levelUp()

    //     this.baseAttackDamage += 10
    // }

    override landAttack() {
        if (!this.target || !this?.active) return

        this.attacksCount += 1

        const arrow = new Arrow(this.scene, this.x, this.y, this)

        if (this.attacksCount === 3) {
            this.attacksCount = 0

            this.makeSilverBolt(arrow)
        }

        arrow.fire(this.target)
    }

    makeSilverBolt(arrow: Arrow) {
        arrow.setPipeline("Light2D")
        const light = acquireDynamicLight(this.scene, this.x, this.y, 45, 0xffffff, 10, () => {
            // taken back by a preset switch: the bolt keeps flying unlit
            if (arrow.light === light) arrow.light = undefined
        })
        arrow.light = light
        // arrow.setScale(0.15, 0.15)
        arrow.onHit = (target) => {
            const { value, crit } = this.calculateDamage(this.attackDamage + this.abilityPower * 0.7)
            target.takeDamage(value, this, "true", crit, true, this.abilityName)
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
