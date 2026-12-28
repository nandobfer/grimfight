import { MagicShieldFx } from "../../fx/MagicShieldFx"
import { FreezingNovaFx } from "../../fx/FreezingNovaFx"
import { ColdHit } from "../../fx/ColdHit"
import { Lifetime } from "../../tools/Lifetime"
import { sustain } from "../../systems/Audio/IceLightningAudio"
import { Freeze } from "../../objects/StatusEffect/Freeze"
import { Game } from "../../scenes/Game"
import { RNG } from "../../tools/RNG"
import { Character } from "../character/Character"
import { Creature } from "../Creature"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"

const novaDuration = 420
const novaRadius = 260
const freezeDuration = 1000
const shieldRatio = 0.75

export class Ymir extends Character {
    static override readonly profile: CreatureProfileOverrides = {
        baseMaxHealth: 425,
        baseArmor: 10,
        baseAttackDamage: 15,
        baseMaxMana: 100,
        abilityName: "Freezing Nova",
    }

    constructor(scene: Game, id: string) {
        super(scene, "ymir", id)

        this.on("damage-taken", this.tryFreezeAttacker, this)
        this.on("freeze-applied", this.gainShieldOnFreeze, this)
        this.once("destroy", () => {
            this.off("damage-taken", this.tryFreezeAttacker, this)
            this.off("freeze-applied", this.gainShieldOnFreeze, this)
        })
    }

    static override describeAbility(sheet: CharacterSheet): string {
        return `Passive: When attacked, has a 10% chance to freeze the attacker for ${freezeDuration / 1000} second. Whenever Ymir freezes an enemy, he immediately gains a shield that absorbs [success.main:${Math.round(
            sheet.abilityPower * shieldRatio
        )}] [info.main:(${shieldRatio * 100}% AP)].

Releases a freezing wave that expands around Ymir, freezing each enemy it reaches for ${freezeDuration / 1000} second.`
    }

    override castAbility(): boolean | void {
        // A lethal basic attack can still grant its victim mana after death.
        if (!this.active || this.health <= 0) return false

        this.beginNovaCast()
        this.releaseNova()
    }

    novaCastSnapshot() {
        if (!this.casting) return
        const { currentFrame, accumulator, nextTick } = this.anims
        if (this.castingClipPending || !currentFrame) return { pending: true } as const
        return { pending: false, startFrame: currentFrame.index - 1, accumulator, nextTick } as const
    }

    beginNovaCast(saved?: ReturnType<Ymir["novaCastSnapshot"]>) {
        const cast = this.roundEffect().bindTo(this, ["died", "destroy", "frozen"])
        this.casting = true
        this.moveLocked = true
        this.stopMoving()
        cast.add(() => {
            this.moveLocked = false
            this.casting = false
            this.castingClipPending = undefined
        })
        this.playCastingAnimation(cast, saved)
    }

    private roundEffect(): Lifetime {
        const effect = new Lifetime().bindTo(this.scene.events, ["gamestate", "shutdown", "destroy"])
        return effect.add(this.scene.onRoundDispose(() => effect.dispose()))
    }

    readonly waves=new Set<{x:number;y:number;progress:number;hit:Set<Creature>}>()
    releaseNova(saved?:{x:number;y:number;progress:number;hit:Set<Creature>}): void {
        const {scene}=this
        const state=saved??{x:this.x,y:this.y,progress:0,hit:new Set<Creature>()}
        const {x,y,progress}=state
        const enemies = this.getEnemyTeam()
        const enemiesFrozen = new WeakSet<Creature>(state.hit)
        const lifetime = this.roundEffect()
        if(!saved) scene.audioDirector?.emit("novaStart",state,this)
        lifetime.add(sustain(this,"novaWave",state,()=>state.progress))
        if(this.control){this.waves.add(state);lifetime.bindTo(this,['destroy']).add(()=>this.waves.delete(state))}
        const wave = new FreezingNovaFx(scene, x, y, this.depth + 1)
        lifetime.add(() => wave.destroy())

        // Phaser retires completed/stopped counters itself. Only external teardown cancels a live one.
        const finish = () => lifetime.release(cancel).dispose()
        const cancel = () => {
            tween.stop()
            tween.remove()
        }

        const tween = this.scene.tweens.addCounter({
            from: novaRadius*(1-(1-progress)**3),
            to: novaRadius,
            duration: novaDuration*(1-progress),
            ease: "Cubic.easeOut",
            onUpdate: (tween: Phaser.Tweens.Tween) => {
                if (lifetime.disposed) return
                const radius = tween.getValue() as number
                state.progress=progress+(1-progress)*tween.progress
                wave.sample(x, y, radius, state.progress)

                for (const enemy of enemies.getChildren(true, true)) {
                    if (lifetime.disposed) return
                    if (!enemy.active || enemiesFrozen.has(enemy)) continue

                    const distance = Phaser.Math.Distance.Between(x, y, enemy.x, enemy.y)
                    if (distance <= radius && this.control?.clearLine({x,y},enemy)!==false) {
                        this.freezeWithNova(scene, enemy, enemiesFrozen)
                        if(enemiesFrozen.has(enemy))state.hit.add(enemy)
                    }
                }
            },
            onComplete: finish,
            onStop: finish,
        })
        lifetime.add(cancel)
    }

    private freezeWithNova(scene: Game, enemy: Creature, contacts: WeakSet<Creature>): void {
        new Freeze(enemy, this, freezeDuration, contacts).start()
        scene.perRoundFx.add(new ColdHit(scene, enemy.x, enemy.y - 15).setDepth(enemy.depth + 3))
    }

    private gainShieldOnFreeze(target: Creature): void {
        if (!target.active || !this.active || this.health <= 0 || this.scene.state !== "fighting") return
        const enemies = this.getEnemyTeam()
        if (!enemies.contains(target) && !enemies.minions?.contains(target)) return

        this.scene.perRoundFx.add(new MagicShieldFx(this.scene, this.x, this.y, 0.4))
        const before=this.shield
        this.gainShield(this.abilityPower * shieldRatio, { healer: this, source: this.abilityName })
        if(this.shield>before) this.scene.audioDirector?.emit("novaGuard",this,this,false,this)
    }

    /**
     * The rig atlas has a channel clip for the nova (arms out inside a ring of frost).
     *
     * A full mana bar can start the nova in the middle of a basic attack. Replacing that animation
     * would stop it before its impact frame and drop the hit, so the clip is left pending until the
     * attack has ended (impact landed, or another animation replaced it) and is decided at the end of
     * his frame update, after any animation swap of that frame (a new target plays idle) is done.
     */
    private playCastingAnimation(cast: Lifetime, saved?: ReturnType<Ymir["novaCastSnapshot"]>): void {
        if (this.attacking) {
            this.castingClipPending = cast
            return
        }
        const key = this.castingAnimationKey()
        const finish = (animation: Phaser.Animations.Animation) => {
            if (animation.key === key) cast.dispose()
        }
        cast.on(this, "animationcomplete", finish).on(this, "animationstop", finish)
        if (saved && !saved.pending) {
            this.play({ key, repeat: 0, startFrame: saved.startFrame })
            this.anims.accumulator = saved.accumulator
            this.anims.nextTick = saved.nextTick
        } else this.play({ key, repeat: 0 }, true)
    }

    private castingClipPending: Lifetime | undefined = undefined

    private castingAnimationKey(): string {
        return `${this.getAnimationTextureName()}-casting-${this.facing}`
    }

    override newTarget(): void {
        // Retargeting plays idle, which would interrupt the active casting clip.
        if (this.casting && !this.castingClipPending) return
        super.newTarget()
    }

    override update(time: number, delta: number): void {
        super.update(time, delta)
        if (!this.castingClipPending || this.attacking) return

        const cast = this.castingClipPending
        this.castingClipPending = undefined
        if (this.active && this.casting) this.playCastingAnimation(cast)
    }

    tryFreezeAttacker(_damage: number, attacker: Creature) {
        if (this.control?.local?.(attacker)!==false && RNG.chance() <= 10 && attacker.active) {
            new Freeze(attacker, this, freezeDuration).start()
        }
    }
}
