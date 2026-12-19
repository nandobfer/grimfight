import { Game } from "../../scenes/Game"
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

    override castAbility(): void {
        if (this.frozen || !this.active || this.health <= 0) return
        this.casting = true
        const life = new Lifetime().bindTo(this, ["frozen", "died", "destroy"]).bindTo(this.scene.events, ["gamestate", "shutdown"])
        const unlock = () => {
            this.casting = false
            this.manaLocked = false
        }
        life.add(unlock)

        const originalTarget = this.target
        const enemies = this.scene.enemyTeam.getChildren(true, true)

        const dashDuration = (to: { x: number; y: number }) => {
            const dist = Phaser.Math.Distance.Between(this.x, this.y, to.x, to.y)
            const pxPerSec = 1800 // tune this “speed”
            return Phaser.Math.Clamp((dist / pxPerSec) * 1000, 90, 180)
        }

        const returnToTarget = () => {
            if (life.disposed) return
            life.release(stopChain).release(unlock)
            unlock()
            const target = originalTarget?.randomPointAround()
            if (!target) return life.dispose()
            const back = this.scene.tweens.add({
                targets: this,
                x: target.x,
                y: target.y,
                repeat: 0,
                ease: "Sine.easeOut",
                duration: dashDuration(target),
                onStop: () => life.release(stopReturn).dispose(),
                onComplete: () => {
                    if (life.disposed) return
                    life.release(stopReturn).dispose()
                    this.emit("move", this, target.x, target.y)
                },
            })
            function stopReturn() { back.stop() }
            life.add(stopReturn)
        }

        const tweenChain = this.scene.tweens.chain({
            targets: this,
            tweens: [{}],
            paused: true,
            onComplete: () => returnToTarget(),
            onStop: () => life.release(stopChain).dispose(),
            onStart: () => {
                if (!life.disposed) this.manaLocked = true
            },
        })

        for (let count = 1; count <= Rukia.abilityAttacksCount; count++) {
            const target = RNG.pick(enemies)
            if (!target) continue

            const position = target.randomPointAround()
            tweenChain.add([
                {
                    targets: this,
                    duration: dashDuration(position),
                    repeat: 0,
                    yoyo: false,
                    x: position.x,
                    y: position.y,
                    ease: "Expo.easeOut",
                    onComplete: () => {
                        if (life.disposed) return
                        this.emit("move", this, position.x, position.y)
                        if (life.disposed) return
                        const physicalDamage = this.calculateDamage(this.attackDamage)
                        const coldDamage = this.calculateDamage(this.abilityPower * 0.1)
                        target.takeDamage(physicalDamage.value, this, "normal", physicalDamage.crit, true, this.abilityName)
                        if (life.disposed) return
                        target.takeDamage(coldDamage.value, this, "cold", coldDamage.crit, true, this.abilityName)
                        if (life.disposed) return
                        this.onHit(target)
                    },
                },
            ])
        }

        function stopChain() { tweenChain.stop() }
        life.add(stopChain)
        tweenChain.play()
    }

    override refreshStats(): void {
        super.refreshStats()
    }
}
