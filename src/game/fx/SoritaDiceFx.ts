import type { Creature } from "../creature/Creature"
import { SORITA_CRIT_FACE } from "../creature/classes/SoritaDice"
import { FxLifecycle } from "./FxLifecycle"
import { soritaVisuals } from "./visual/EffectVisualRegistry"

const entry = 180,
    hold = 620,
    fade = 260

/** One scene tween drives both the die and its caption, independently of the hit. */
export class SoritaDiceFx {
    constructor(caster: Creature, value: number, x: number, y: number) {
        const scene = caster.scene
        const visual = soritaVisuals[value - 1]
        const die = scene.add.sprite(0, 0, visual.textureKey, visual.firstFrame)
        const key = visual.createAnimation(die)
        const frames = scene.anims.get(key).frames
        const number = scene.add
            .text(23, -2, String(value), {
                fontFamily: "Arial, Helvetica, sans-serif",
                fontSize: "22px",
                fontStyle: "bold",
                color: value === SORITA_CRIT_FACE ? "#ffe9a8" : "#f4ecd8",
                stroke: "#3d1226",
                strokeThickness: 3,
            })
            .setOrigin(0, 0.5)
        const group = scene.add.container(x, y, [die, number]).setDepth((scene.grid?.worldToCell(x, y)?.row ?? caster.depth) + 2)
        scene.perRoundFx.add(group)

        const clock = { ms: 0 }
        const duration = entry + hold + fade
        let current = 0
        let rendered = false
        let finalFrame = false
        const sample = () => {
            if (finalFrame) return
            const index = Math.min(frames.length - 1, Math.floor((clock.ms * frames.length) / duration))
            if (current !== index) die.setFrame(frames[index].textureFrame)
            current = index
            const remaining = Math.max(0, 1 - clock.ms / entry)
            const exit = Math.max(0, (clock.ms - entry - hold) / fade) ** 2
            group.setScale(1 + remaining ** 2 * (1.2 - 1.7 * remaining) + exit * 0.15)
            group.setAlpha((1 - remaining * 0.4) * (1 - exit))
            group.y = y - exit * 10
        }
        sample()

        const stop = () => {
            if (life.isReleased) return
            life.release()
            group.destroy()
        }
        const onFirstRender = () => {
            rendered = true
            if (finalFrame) stop()
        }
        const life = new FxLifecycle(scene.events, () => {
            if (rendered || !scene.roundFlow?.isEnding) return stop()
            // A lethal cast can enter idle before the first draw. Give the renderer
            // ownership of one fully legible frame, even if round cleanup runs first.
            scene.perRoundFx.remove(group)
            clock.ms = duration / 2
            sample()
            finalFrame = true
        })
        scene.game.events.once("postrender", onFirstRender)
        life.start()
        const release = () => life.release()
        // Container.preDestroy destroys children while they are still listed. Only an
        // independently destroyed sprite has already been detached by onChildDestroyed.
        const onDieDestroyed = () => {
            if (!group.list.includes(die)) stop()
        }
        group.once("destroy", release)
        die.once("destroy", onDieDestroyed)
        caster.once("destroy", stop)
        caster.once("died", stop)
        scene.events.once("shutdown", stop)
        const tween = scene.tweens.add({ targets: clock, ms: duration, duration, onUpdate: sample, onComplete: stop, onStop: stop })
        life.addDisposer(() => {
            scene.game.events.off("postrender", onFirstRender)
            group.off("destroy", release)
            die.off("destroy", onDieDestroyed)
            caster.off("destroy", stop)
            caster.off("died", stop)
            scene.events.off("shutdown", stop)
            tween.stop()
            scene.tweens.remove(tween)
        })
    }
}
