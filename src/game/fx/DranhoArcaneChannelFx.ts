import type { Creature } from "../creature/Creature"
import { ArcanePath, isDranhoDecorDue, planDranhoChannelFx } from "../creature/classes/DranhoChannelFx"
import { graphicsProfileOf } from "../systems/Graphics/SceneGraphics"
import { EventBus } from "../tools/EventBus"
import { FxLifecycle } from "./FxLifecycle"
import { dranhoVisuals } from "./visual/EffectVisualRegistry"
import type { JsonAtlasEffectVisualDefinition } from "./visual/JsonAtlasEffectVisualDefinition"

type Sprite = Phaser.GameObjects.Sprite
type Graphics = Phaser.GameObjects.Graphics

export class DranhoArcaneChannelFx {
    /** Simulated time already scaled by CreatureGroup. */
    time = 0
    private readonly lifecycle = new FxLifecycle(EventBus, () => this.destroy())
    private readonly path = new ArcanePath()
    private readonly beam: Graphics
    private readonly decor: Graphics
    private readonly core: Sprite
    private readonly receiver: Sprite
    private readonly pulses: Sprite[] = []
    private readonly motes: Sprite[] = []
    private readonly fragments: Sprite[] = []
    private profile?: ReturnType<typeof graphicsProfileOf>
    private plan!: ReturnType<typeof planDranhoChannelFx>
    private lastDecor?: number
    private readonly drawn: Creature[] = []

    constructor(
        private readonly caster: Creature,
        readonly target: Creature,
        private readonly sources: (limit: number) => Creature[],
        onRelease: () => void,
        private readonly remote=false
    ) {
        this.lifecycle.addDisposer(onRelease)
        const scene = caster.scene
        this.decor = scene.add.graphics()
        this.beam = scene.add.graphics()
        this.core = this.part(dranhoVisuals.core)
        this.receiver = this.part(dranhoVisuals.receiver)
        const end = () => this.destroy()
        const release = () => this.lifecycle.release()
        this.beam.once("destroy", release)
        this.lifecycle.addDisposer(() => this.decor.destroy())
        scene.perRoundFx.add(this.beam)
        for (const unit of [caster, target])
            for (const event of ["died", "destroy"]) {
                unit.once(event, end)
                this.lifecycle.addDisposer(() => unit.off(event, end))
            }
        for (const event of ["shutdown", "destroy"]) {
            scene.events.once(event, end)
            this.lifecycle.addDisposer(() => scene.events.off(event, end))
        }
        scene.events.on("postupdate", this.draw)
        this.lifecycle.addDisposer(() => scene.events.off("postupdate", this.draw))
        this.lifecycle.start()
    }

    get released() {
        return this.lifecycle.isReleased
    }

    destroy() {
        if (this.released) return
        this.lifecycle.release()
        this.beam.destroy()
    }

    private part(visual: JsonAtlasEffectVisualDefinition) {
        const sprite = this.caster.scene.add.sprite(0, 0, visual.textureKey, visual.firstFrame)
        sprite.play(visual.createAnimation(sprite))
        this.lifecycle.addDisposer(() => sprite.destroy())
        return sprite
    }

    private resize(pool: Sprite[], count: number, visual: JsonAtlasEffectVisualDefinition) {
        while (pool.length < count) pool.push(this.part(visual))
        for (let i = 0; i < pool.length; i++) pool[i].setVisible(i < count).setActive(i < count)
    }

    private readonly draw = () => {
        if (this.released) return
        const { caster, target, time, path } = this
        if (!caster.active || caster.target !== target || !target.active || !target.canBeTargeted || (!this.remote&&caster.scene.state !== "fighting"))
            return this.destroy()
        // Arcade may have moved the victim since Dranho's combat update.
        if (!caster.isInAttackRange()) return this.destroy()
        const profile = graphicsProfileOf(caster.scene)
        if (profile !== this.profile || this.lastDecor === undefined) {
            this.profile = profile
            this.plan = planDranhoChannelFx(profile)
            this.lastDecor = undefined
            this.resize(this.pulses, Math.ceil(this.plan.beamStrands / 2), dranhoVisuals.pulse)
            this.resize(this.motes, this.plan.orbitMotes, dranhoVisuals.mote)
        }
        const { plan } = this
        const depth = Math.max(caster.depth, target.depth) + 8
        this.beam.clear()
        this.beam.setDepth(depth)
        this.core.setPosition(caster.x, caster.y - 18).setDepth(depth + 1)
        this.receiver.setPosition(target.x, target.y - 18).setDepth(depth + 1)
        for (let i = 0; i < plan.beamStrands; i++) {
            path.beam(caster, target, plan, i, time)
            const main = i === Math.floor(plan.beamStrands / 2)
            if (plan.beamLayers >= 3) this.stroke(this.beam, 9, 0x401287, 0.2)
            if (plan.beamLayers >= 2) this.stroke(this.beam, main ? 6 : 3, 0x9835fc, main ? 0.9 : 0.55)
            this.stroke(this.beam, main ? 2.2 : 1, 0xffedff, main ? 1 : 0.74)
            if (i % 2 === 0) this.travel(this.pulses[i / 2], (time / 570 + i * 0.17) % 1, depth + 1, 1)
        }
        if (isDranhoDecorDue(this.lastDecor, time, plan.decorIntervalMs) || this.drawn.some(inactive)) this.drawDecor(depth)
    }

    private drawDecor(depth: number) {
        const { time, plan, caster, decor, path } = this
        this.lastDecor = time
        decor.clear()
        decor.setDepth(depth)
        this.drawn.length = 0
        const sources = plan.allyFlowSources ? this.sources(plan.allyFlowSources) : undefined
        if (sources) for (const ally of sources) if (ally.active) this.drawn.push(ally)
        this.resize(this.fragments, this.drawn.length * plan.allyFlowParticles, dranhoVisuals.ally)
        // Keep the cached slot for bend and phase; pack only the live sprites.
        let next = 0
        for (let i = 0; sources && i < sources.length; i++) {
            if (!sources[i].active) continue
            path.ally(sources[i], caster, plan, i)
            this.stroke(decor, 1.25, 0x87ddff, 0.54)
            for (let j = 0; j < plan.allyFlowParticles; j++) {
                const t = (time * 0.00042 + i * 0.19 + j * 0.31) % 1
                this.travel(this.fragments[next++], t, depth, 0.58 + 0.42 * t)
            }
        }
        for (let i = 0; i < plan.orbitMotes; i++) {
            const angle = time * 0.004 + i * 0.9
            const r = (16 + Math.sin(time * 0.006 + i) * 5) * (1 - (Math.sin(time * 0.008 + i * 1.7) + 1) * 0.225)
            this.motes[i].setPosition(caster.x + Math.cos(angle) * r, caster.y - 18 + Math.sin(angle) * r * 0.65).setDepth(depth + 1)
        }
    }

    private travel(sprite: Sprite, t: number, depth: number, alpha: number) {
        const angle = this.path.sample(t)
        sprite
            .setPosition(this.path.point.x, this.path.point.y)
            .setRotation(angle)
            .setDepth(depth)
            .setAlpha(alpha * Math.min(1, t * 12, (1 - t) * 12))
    }

    private stroke(g: Graphics, width: number, color: number, alpha: number) {
        const p = this.path.points
        g.lineStyle(width, color, alpha)
        g.beginPath()
        g.moveTo(p[0], p[1])
        for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1])
        g.strokePath()
    }
}

function inactive(unit: Creature) {
    return !unit.active
}
