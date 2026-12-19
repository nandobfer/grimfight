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

    constructor(caster: Creature, angle: number, baseDamage: number, source: string) {
        this.caster = caster
        this.scene = caster.scene
        this.baseDamage = baseDamage
        this.source = source
        this.x = caster.x
        this.y = caster.y
        this.angle = angle

        const depth = (this.scene.grid.worldToCell(this.x, this.y)?.row ?? 0) + 2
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

        this.damageEnemies()
    }

    private readonly onUpdate = (_time: number, rawDelta: number): void => {
        const delta = combatDelta(this.scene, rawDelta)
        if (this.cleaned) return

        const step = (WHIRLWIND_SPEED * delta) / 1000
        this.x += Math.cos(this.angle) * step
        this.y += Math.sin(this.angle) * step
        this.travelled += step

        if (this.light) this.light.setPosition(this.x, this.y)
        this.sprite.setPosition(this.x, this.y).setDepth((this.scene.grid.worldToCell(this.x, this.y)?.row ?? 0) + 2)

        this.damageEnemies()

        if (this.travelled >= WHIRLWIND_MAX_DISTANCE || this.scene.grid.worldToCell(this.x, this.y) === null) {
            this.cleanup()
        }
    }

    private damageEnemies(): void {
        for (const enemy of this.caster.getEnemyTeam().getChildren(true, true)) {
            if (!enemy.active || !enemy.canBeTargeted) continue
            if (this.hit.has(enemy)) continue
            if (Phaser.Math.Distance.Between(this.x, this.y, enemy.x, enemy.y) > WHIRLWIND_RADIUS) continue

            this.hit.add(enemy)
            const { value, crit } = this.caster.calculateDamage(this.baseDamage)
            enemy.takeDamage(value, this.caster, "normal", crit, true, this.source)
        }
    }

    private cleanup(destroySprite = true): void {
        if (this.cleaned) return

        this.cleaned = true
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
