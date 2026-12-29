import { during } from "../../systems/Audio/CombatAudio"
import { Game } from "../../scenes/Game"
import { ShadowStepSmokeFx } from "../../fx/ShadowStepSmokeFx"
import { replayTeleportSmoke } from "../../fx/Blood"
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
        const target = this.control ? this.target : this.getFartestEnemy()

        if (target) {
            this.target = target
            const direction = target.getOppositeDirection()
            const directionFactor = (target.avoidanceRange - 15) * (direction === "down" || direction === "right" ? 1 : -1)
            replayTeleportSmoke(this.scene)
            const smoke = new ShadowStepSmokeFx(this.scene, this)
            const point=this.control?.destination
            if(target.active)this.scene.audioDirector?.emit("shadowOut",this,this,false,target)
            this.teleportTo(point?.x ?? target.x + directionFactor, point?.y ?? target.y + directionFactor)
            if(target.active)this.scene.audioDirector?.emit("shadowIn",this,this,false,target)
            // Faces the target from behind right away: the pose shown when the damage lands already looks at it.
            this.updateFacingDirection()
            this.faceCurrentDirection()
            const damage = this.calculateDamage(this.attackDamage * 4)
            during(this,{victim:target,specific:"shadowCut"},()=>target.takeDamage(damage.value, this, "normal", damage.crit, true, this.abilityName))
            replayTeleportSmoke(this.scene)
            smoke.arrive(this)
        }

        // on animation complete, if any
        this.casting = false
    }

    override refreshStats(): void {
        super.refreshStats()
        this.mana = this.maxMana * 0.9
    }
}
