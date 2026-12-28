import { GameObjects } from "phaser"
import { Creature } from "../creature/Creature"
import { FxSprite } from "./FxSprite"
import { combatDelta } from "../systems/CombatClock"
import { during } from "../systems/Audio/CombatAudio"
import { applyCombatBounds } from "./CombatGeometry"
import { frostStrikeBounds, frostStrikeClock } from "./IceCombatGeometry"
import { LegacyFrameWindow } from "./LegacyFrameWindow"
import { iceVisuals } from "./visual/EffectVisualRegistry"

export type FrostArea = {
    target: string
    x: number
    y: number
    rotation: number
    damage: number
    scaleFactor: number
    hit: string[]
    clock: ReturnType<LegacyFrameWindow["snapshot"]>
}

export class FrostStrike extends FxSprite {
    private static readonly areas = new WeakMap<Creature, Set<FrostStrike>>()
    private readonly damagedEnemies = new Set<Creature>()
    private readonly window: LegacyFrameWindow
    private finished = false

    static snapshot(caster: Creature, ids: Map<Creature, string>) {
        const result: FrostArea[] = []
        for (const cut of this.areas.get(caster) ?? []) {
            const target = cut.target && ids.get(cut.target)
            if (!cut.active || !cut.window.active || !target) continue
            result.push({
                target,
                x: cut.x,
                y: cut.y,
                rotation: cut.rotation,
                damage: cut.baseDamage,
                scaleFactor: cut.scaleFactor,
                clock: cut.window.snapshot(),
                hit: Array.from(cut.damagedEnemies, (u) => ids.get(u)).filter((id): id is string => !!id),
            })
        }
        return result
    }

    static resume(caster: Creature, area: FrostArea, units: Map<string, Creature>) {
        const cut = new FrostStrike(caster, units.get(area.target)!, area.damage, area.scaleFactor, area)
        for (const id of area.hit) cut.damagedEnemies.add(units.get(id)!)
    }

    constructor(
        readonly caster: Creature,
        target: Creature,
        private readonly baseDamage: number,
        private readonly scaleFactor: number,
        saved?: FrostArea,
        followUp = false,
    ) {
        const visual = scaleFactor > 1 ? iceVisuals.froststrikeWide : iceVisuals.froststrike
        super(target.scene, saved?.x ?? target.x, saved?.y ?? target.y, visual.textureKey, 1)
        if(!saved) this.scene.audioDirector?.emit(scaleFactor>1?"frostWide":"frostCut",this,caster,false,target,undefined,followUp?1:0)
        this.window = new LegacyFrameWindow(
            saved?.clock.remaining ?? frostStrikeClock.frames,
            frostStrikeClock.frameMs,
            saved?.clock.accumulator,
        )
        // Keep the reference without subscribing to target movement in FxSprite.
        this.target = target
        this.setScale(this.scaleX * scaleFactor)
        applyCombatBounds(this, frostStrikeBounds(scaleFactor))

        this.setRotation(saved?.rotation ?? Phaser.Math.FloatBetween(0, Math.PI * 2))
        const progress = saved && 1 - (saved.clock.remaining - saved.clock.accumulator / frostStrikeClock.frameMs) / frostStrikeClock.frames
        if (progress) this.anims.setProgress(progress)
        if (visual === iceVisuals.froststrikeWide) {
            // The damage square stays axis-aligned while the blade turns. Keep
            // the last rim frame until the same clock releases the overlaps.
            const definition = iceVisuals.froststrikeRim
            const rim = new GameObjects.Sprite(this.scene, this.x, this.y, definition.textureKey, definition.firstFrame)
            this.scene.add.existing(rim)
            rim.play(definition.createAnimation(rim))
            if (progress) rim.anims.setProgress(progress)
            rim.setScale(rim.scaleX * scaleFactor)
                .setDepth(this.depth)
                .setPipeline("Light2D")
            this.lifecycle.addDisposer(() => rim.destroy())
        }

        this.addLightEffect({
            color: 0x66ddff,
            intensity: 10,
            radius: 45,
            duration: 300,
        })

        const hit: Phaser.Types.Physics.Arcade.ArcadePhysicsCallback = (_, enemyObj) => {
            const enemy = enemyObj as Creature
            if (this.caster.control?.local?.(enemy) === false) return
            if (this.damagedEnemies.has(enemy) || !this.window.active || !this.active) return

            const { value: damage, crit } = this.caster.calculateDamage(baseDamage)
            if (enemy.active) {
                during(this.caster,{victim:enemy,specific:"frostContact"},()=>
                    enemy.takeDamage(damage, this.caster, "cold", crit, true, this.caster.abilityName))
                this.damagedEnemies.add(enemy)
            }
        }
        this.addOverlap(target.team, hit)
        if (target.team.minions) this.addOverlap(target.team.minions, hit)
        if (caster.control) {
            const areas = FrostStrike.areas.get(caster) ?? new Set<FrostStrike>()
            FrostStrike.areas.set(caster, areas)
            areas.add(this)
            this.lifecycle.addDisposer(() => areas.delete(this))
        }
    }

    override onAnimationComplete() {
        if (!this.window.active) return super.onAnimationComplete()
        // Keep the last frame through the final overlap (one extra step at 50 Hz).
        this.finished = true
    }

    override preUpdate(time: number, delta: number) {
        super.preUpdate(time, delta)
        if (!this.active || !this.window.active) return
        this.window.advance(combatDelta(this.scene, delta))
        if (!this.window.active) {
            this.releaseOverlaps()
            if (this.finished) this.cleanup()
        }
    }
}
