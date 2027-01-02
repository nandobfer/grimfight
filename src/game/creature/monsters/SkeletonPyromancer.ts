import {CombatThreatRegistry} from "../../systems/CombatThreats/CombatThreatRegistry"
import { attackVariantAt } from "../AttackVariant"
import { ExplosivePumpkinFx } from "../../fx/ExplosivePumpkinFx"
import { during, occurrenceId } from "../../systems/Audio/CombatAudio"
import { Fireball } from "../../objects/Projectile/Fireball"
import { Game } from "../../scenes/Game"
import { Skeleton } from "./Skeleton"
import type { CreatureProfileOverrides } from "../CreatureProfile"

// Original 256 px frame at double scale, 80% of the half-width.
const PUMPKIN_RADIUS = 204.8

export class SkeletonPyromancer extends Skeleton {
    static override readonly profile: CreatureProfileOverrides = {
        baseMaxHealth: 400,
        baseAttackDamage: 30,
        baseAttackSpeed: 0.75,
        baseAttackRange: 2,
        abilityName: "Explosive Pumpkin",
    }

    constructor(scene: Game) {
        super(scene, "skeleton_pyromancer")
        this.preferredPosition = "middle"
    }

    private attacksPlayed = 0

    override getAttackingAnimation(): string {
        return attackVariantAt(this.attacksPlayed++)
    }

    override landAttack(target = this.target) {
        if (!target || !this.active) return

        new Fireball(this.scene, this.x, this.y, this).fire(target)
    }

    override castAbility(): void {
        if (!this.target || !this.active) return

        this.casting = true

        const point = this.target.randomPointAround()
        const { x, y } = this.control?.clearLine(this.target, point) === false ? this.target : point
        this.plant(x, y)
        this.casting = false
    }

    private readonly pumpkins = new Set<ExplosivePumpkinFx>()

    pendingPumpkins() {
        return [...this.pumpkins].flatMap((p) => (p.pendingMs === undefined ? [] : [{ x: p.x, y: p.y, elapsed: p.pendingMs }]))
    }

    plant(x: number, y: number, elapsed?: number) {
        const pumpkin = new ExplosivePumpkinFx(this.scene, x, y, 1)
        const director = this.scene.audioDirector
        const id = occurrenceId(pumpkin)
        if(elapsed === undefined) director?.emit("pumpkinFuse",pumpkin,this,false,undefined,id)
        pumpkin.once("destroy",()=>director?.cancelCue?.(id))
        if (this.control) {
            // A pumpkin dies with its planter: a dismissed Adventure summon leaves no fuse behind.
            const defuse = () => pumpkin.cleanup()
            this.pumpkins.add(pumpkin)
            this.once("destroy", defuse)
            pumpkin.once("destroy", () => {
                this.pumpkins.delete(pumpkin)
                this.off("destroy", defuse)
            })
        }
        pumpkin.onExplode = () => {
            untrack()
            if (!this.scene) return
            director?.cancelCue?.(id)
            director?.emit("pumpkinBlast",pumpkin,this)
            const enemyTeam = this.getEnemyTeam()
            const enemies = enemyTeam.getChildren(true, true)

            for (const enemy of enemies) {
                const distance = Phaser.Math.Distance.Between(x, y, enemy.x, enemy.y)
                if (distance <= PUMPKIN_RADIUS && this.control?.clearLine({ x, y }, enemy) !== false) {
                    const damage = this.calculateDamage(this.abilityPower * 2)
                    during(this,{victim:enemy,occurrence:pumpkin},()=>enemy.takeDamage(damage.value, this, "fire", damage.crit, true, this.abilityName))
                }
            }
        }

        const untrack=CombatThreatRegistry.of(this.scene).track(this,pumpkin,()=>pumpkin.cleanup())
        if(pumpkin.active)pumpkin.once("destroy",untrack)
        if (elapsed && pumpkin.active) pumpkin.advanceFuse(elapsed)
    }
}
