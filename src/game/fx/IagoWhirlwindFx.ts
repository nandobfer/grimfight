import { during } from "../systems/Audio/CombatAudio"
import Phaser from "phaser"
import { Creature } from "../creature/Creature"
import { Game } from "../scenes/Game"
import { acquireDynamicLight, releaseDynamicLight, shouldAnimateDynamicLights } from "../systems/Graphics/SceneGraphics"
import { combatDelta } from "../systems/CombatClock"
import { iagoWhirlwindVisual as visual } from "./visual/EffectVisualRegistry"

const WHIRLWIND_SPEED = 420
const WHIRLWIND_RADIUS = 26
const WHIRLWIND_MAX_DISTANCE = 2400

/**
 * The sprite loops in place. Only the combat clock advances the center used
 * to sample victims, including on launch and on the last step out of the arena.
 */
export class IagoWhirlwindFx {
    static readonly active=new WeakMap<Creature,Set<IagoWhirlwindFx>>()
    snapshot(ids:Map<Creature,string>){
        return {x:this.x,y:this.y,angle:this.angle,damage:this.baseDamage,travelled:this.travelled,hit:[...this.hit].flatMap(u=>ids.get(u)??[])}
    }
    private readonly scene: Game
    private readonly caster: Creature
    private readonly sprite: Phaser.GameObjects.Sprite
    private readonly source: string
    private readonly baseDamage: number
    private readonly angle: number

    private x: number
    private y: number
    private travelled = 0
    private readonly hit = new Set<Creature>()

    private light?: Phaser.GameObjects.Light
    private lightTween?: Phaser.Tweens.Tween
    private cleaned = false
    private stopSound?:import("../systems/Audio/PhysicalHeroAudio").MotionSound

    private readonly stop = () => this.cleanup()

    /** A preset switch took the light back (already removed): drop its tween, keep the effect running unlit. */
    private readonly onLightRevoked = () => {
        if (this.lightTween) {
            this.lightTween.stop()
            this.scene.tweens.remove(this.lightTween)
            this.lightTween = undefined
        }
        this.light = undefined
    }

    constructor(caster: Creature, angle: number, baseDamage: number, source: string, saved?:{x:number;y:number;travelled:number;hit:Creature[]}) {
        this.caster = caster
        this.scene = caster.scene
        this.baseDamage = baseDamage
        this.source = source
        this.x = saved?.x??caster.x
        this.y = saved?.y??caster.y
        if(saved){this.travelled=saved.travelled;for(const u of saved.hit)this.hit.add(u)}
        this.angle = angle

        const depth = (this.scene.grid?.worldToCell(this.x, this.y)?.row ?? this.y/64) + 2
        this.sprite = this.scene.add.sprite(this.x, this.y, visual.textureKey, visual.firstFrame).setDepth(depth)
        this.sprite.play(visual.createAnimation(this.sprite))
        this.scene.perRoundFx.add(this.sprite)

        this.light = acquireDynamicLight(this.scene, this.x, this.y, WHIRLWIND_RADIUS * 2, 0x9ad8ff, 2, this.onLightRevoked)
        if (this.light && shouldAnimateDynamicLights(this.scene)) {
            this.lightTween = this.scene.tweens.add({
                targets: this.light,
                radius: { from: WHIRLWIND_RADIUS * 1.2, to: WHIRLWIND_RADIUS * 2.4 },
                intensity: { from: 2, to: 5 },
                duration: 400,
                yoyo: true,
                repeat: -1,
                ease: "Sine.easeInOut",
            })
        }

        this.scene.events.once("gamestate", this.stop)
        this.scene.events.once("shutdown", this.stop)
        this.scene.events.once("destroy", this.stop)
        this.sprite.once("animationstop", this.stop)
        this.sprite.once("destroy", () => this.cleanup(false))
        this.scene.events.on("update", this.onUpdate)

        if(caster.control){
            const group=IagoWhirlwindFx.active.get(caster)??new Set<IagoWhirlwindFx>()
            group.add(this)
            IagoWhirlwindFx.active.set(caster,group)
            caster.once('destroy',this.stop)
            this.sprite.once('destroy',()=>{group.delete(this);caster.off('destroy',this.stop)})
        }
        if(!saved && caster.target)this.scene.audioDirector?.emit("tempestCast",caster,caster,false,caster.target)
        this.stopSound=this.scene.audioDirector?.physical?.follow("tempestWind",caster,this.sprite)
        if(!saved)this.damageEnemies()
    }

    private readonly onUpdate = (_time: number, rawDelta: number): void => {
        const delta = combatDelta(this.scene, rawDelta)
        if (this.cleaned) return

        const step = (WHIRLWIND_SPEED * delta) / 1000
        const previous={x:this.x,y:this.y}
        this.x += Math.cos(this.angle) * step
        this.y += Math.sin(this.angle) * step
        this.travelled += step

        if (this.light) this.light.setPosition(this.x, this.y)
        if(this.caster.control?.clearLine(previous,{x:this.x,y:this.y})===false)return this.cleanup()
        this.sprite.setPosition(this.x, this.y).setDepth((this.scene.grid?.worldToCell(this.x, this.y)?.row ?? this.y/64) + 2)

        this.damageEnemies()

        if (this.travelled >= WHIRLWIND_MAX_DISTANCE || this.scene.grid?.worldToCell(this.x, this.y) === null) {
            this.cleanup()
        }
    }

    private damageEnemies(): void {
        for (const enemy of this.caster.getEnemyTeam().getChildren(true, true)) {
            if (!enemy.active || !enemy.canBeTargeted) continue
            if (this.hit.has(enemy)) continue
            if(this.caster.control?.clearLine({x:this.x,y:this.y},enemy)===false)continue
            if (Phaser.Math.Distance.Between(this.x, this.y, enemy.x, enemy.y) > WHIRLWIND_RADIUS) continue

            this.hit.add(enemy)
            const { value, crit } = this.caster.calculateDamage(this.baseDamage)
            during(this.caster,{victim:enemy,specific:"tempestCut",occurrence:this,motion:this.stopSound},()=>enemy.takeDamage(value, this.caster, "normal", crit, true, this.source))
        }
    }

    private cleanup(destroySprite = true): void {
        if (this.cleaned) return

        this.cleaned = true
        this.stopSound?.()
        this.scene.events.off("gamestate", this.stop)
        this.scene.events.off("shutdown", this.stop)
        this.scene.events.off("destroy", this.stop)
        this.scene.events.off("update", this.onUpdate)
        this.sprite.off("animationstop", this.stop)

        if (this.lightTween) {
            this.lightTween.stop()
            this.scene.tweens.remove(this.lightTween)
            this.lightTween = undefined
        }

        if (this.light) {
            releaseDynamicLight(this.scene, this.light)
            this.light = undefined
        }

        if (destroySprite) this.sprite.destroy()
    }
}
