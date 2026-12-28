import { during } from "../../systems/Audio/CombatAudio"
import type { MotionSound } from "../../systems/Audio/PhysicalHeroAudio"
import { Game } from "../../scenes/Game"
import type {Creature} from '../Creature'
import { RNG } from "../../tools/RNG"
import { Lifetime } from "../../tools/Lifetime"
import { Character } from "../character/Character"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"

export class Rukia extends Character {
    static override readonly profile: CreatureProfileOverrides = {
        baseAttackSpeed: 1.5,
        baseSpeed: 130,
        baseAttackDamage: 15,
        baseCritChance: 20,
        abilityName: "Frozen Blades",
    }

    static readonly abilityAttacksCount = 5

    constructor(scene: Game, id: string) {
        super(scene, "rukia", id)

        this.on("afterAttack", this.frostBlades, this)
        this.once("destroy", () => {
            this.off("afterAttack", this.frostBlades, this)
        })
    }

    frostBlades() {
        if (!this.target) return

        const damage = this.calculateDamage(this.abilityPower * 0.1)
        this.target.takeDamage(damage.value, this, "cold", damage.crit, false, `${this.abilityName}: Passive`)
    }

    static override describeAbility(sheet: CharacterSheet): string {
        return `Passive: Attacks deal [info.main:${Math.round(sheet.abilityPower * 0.1)}] additional damage.

Quickly dashes attacking a random enemy [warning.main:${Rukia.abilityAttacksCount} times], dealing [error.main:${Math.round(
            sheet.attackDamage
        )} (100%AD)] + [info.main:${Math.round(sheet.abilityPower * 0.1)} (10% AP)] with each attack.`
    }

    arrive(target:Creature,motion?:MotionSound){
        const physical=this.calculateDamage(this.attackDamage), cold=this.calculateDamage(this.abilityPower*0.1)
        during(this,{victim:target,specific:"frostCut",motion},()=>{
        target.takeDamage(physical.value,this,'normal',physical.crit,true,this.abilityName)
        if(!this.active||this.frozen)return
        if(target.active)target.takeDamage(cold.value,this,'cold',cold.crit,true,this.abilityName)
        if(this.active&&!this.frozen)this.onHit(target)
        })
    }
    override castAbility(): boolean | void {
        if(this.control?.motion&&this.target&&this.control.destination)return this.control.motion.start(this.target,this.control.destination,Rukia.abilityAttacksCount)
        const scene = this.scene
        if (scene?.state !== "fighting") return false
        if (this.frozen || !this.active || this.health <= 0) return false

        const cast = new Lifetime().bindTo(scene.events, ["gamestate", "shutdown", "destroy"]).bindTo(this, ["frozen", "died", "destroy"])
        cast.add(scene.onRoundDispose(() => cast.dispose()))
        const running = () => !cast.disposed && scene.state === "fighting"
        const unlock = () => {
            this.casting = false
            this.manaLocked = false
        }
        cast.add(unlock)
        this.casting = true

        const originalTarget = this.target
        let stopSound:(()=>void)|undefined
        let first=true
        cast.add(()=>stopSound?.())
        const enemies = this.scene.enemyTeam.getChildren(true, true)

        const dashDuration = (to: { x: number; y: number }) => {
            const dist = Phaser.Math.Distance.Between(this.x, this.y, to.x, to.y)
            const pxPerSec = 1800 // tune this “speed”
            return Phaser.Math.Clamp((dist / pxPerSec) * 1000, 90, 180)
        }

        const returnToTarget = () => {
            if (!running()) return cast.dispose()
            // The return still belongs to this battle, but a new cast can already own the locks.
            cast.release(stopChain).release(unlock)
            unlock()
            const target = originalTarget?.randomPointAround()
            if (!target) return cast.dispose()
            stopSound=scene.audioDirector?.physical?.follow("frostReturn",this,this)

            const tween = scene.tweens.add({
                targets: this,
                x: target.x,
                y: target.y,
                repeat: 0,
                ease: "Sine.easeOut",
                duration: dashDuration(target),
                onComplete: () => {
                    cast.release(stopReturn)
                    if (running()) this.emit("move", this, target.x, target.y)
                    cast.dispose()
                },
                onStop: () => cast.release(stopReturn).dispose(),
            })
            const stopReturn = () => tween.stop()
            cast.add(stopReturn)
        }

        const tweenChain = scene.tweens.chain({
            targets: this,
            tweens: [{}],
            paused: true,
            onComplete: returnToTarget,
            onStop: () => cast.release(stopChain).dispose(),
            onStart: () => {
                if (running()) this.manaLocked = true
            },
        })
        // stop() queues the chain for manager removal; chain.remove() only detaches a child.
        const stopChain = () => tweenChain.stop()
        cast.add(stopChain)

        for (let count = 1; count <= Rukia.abilityAttacksCount; count++) {
            const target = RNG.pick(enemies)
            if (!target) continue

            const position = target.randomPointAround()
            let motion:MotionSound|undefined
            tweenChain.add([
                {
                    targets: this,
                    duration: dashDuration(position),
                    repeat: 0,
                    yoyo: false,
                    x: position.x,
                    y: position.y,
                    ease: "Expo.easeOut",
                    onStart:()=>{
                        if(!running())return
                        if(first)scene.audioDirector?.emit("frostChain",this,this,false,target)
                        first=false
                        stopSound=motion=scene.audioDirector?.physical?.follow("frostRush",this,this,target)
                    },
                    onComplete: () => {
                        if (!running()) return
                        this.emit("move", this, position.x, position.y)
                        if (!running()) return
                        const physicalDamage = this.calculateDamage(this.attackDamage)
                        const coldDamage = this.calculateDamage(this.abilityPower * 0.1)
                        during(this,{victim:target,specific:"frostCut",motion},()=>{
                        motion?.()
                        target.takeDamage(physicalDamage.value, this, "normal", physicalDamage.crit, true, this.abilityName)
                        if (!running()) return
                        target.takeDamage(coldDamage.value, this, "cold", coldDamage.crit, true, this.abilityName)
                        if (running()) this.onHit(target)
                        })
                    },
                },
            ])
        }

        tweenChain.play()
    }

    override refreshStats(): void {
        super.refreshStats()
    }
}
