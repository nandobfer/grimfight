import type { Creature } from "../../../creature/Creature"
import { Stun } from "../../../objects/StatusEffect/Stun"
import { Knight } from "../../../creature/classes/Maximus"
import { FallenLegionFx } from "../../../fx/FallenLegionFx"
import { Formation } from "../../FallenLegion/FallenLegionFormation"
import { Battlefield } from "../../FallenLegion/FallenLegionCollision"
import { validFrame, type LegionFrame } from "../../FallenLegion/FallenLegionRules"
import type { DungeonGeometry } from "../Dungeon/DungeonGeometry"

export class AdventureFallenLegion {
    static commands(u: Creature) {
        return u instanceof Knight && u.legion.commands
    }
    private stars = new Map<Creature, Phaser.GameObjects.Image>()
    captureStuns(actors: Creature[]) {
        const stuns: [number, number][] = []
        actors.forEach((u, i) => {
            if (!u.visible || !u.active) return
            for (const effect of u.statusEffects ?? [])
                if (effect instanceof Stun && effect.isActive) {
                    stuns.push([i, effect.totalTimePassed])
                    break
                }
        })
        return stuns
    }
    applyStuns(stuns: [number, number][] | undefined, actors: Creature[], seen: Set<Creature>) {
        const next = new Set<Creature>()
        if (Array.isArray(stuns) && stuns.length <= actors.length)
            for (const item of stuns) {
                if (!Array.isArray(item) || !Number.isSafeInteger(item[0]) || !Number.isFinite(item[1]) || item[1] < 0) continue
                const u = actors[item[0]],
                    t = item[1]
                if (!u?.active || !seen.has(u) || !u.scene.textures?.exists?.("legion-stun")) continue
                const key = "legion-stun-" + Math.floor((t / 40) % 12)
                const stars = this.stars.get(u) ?? u.scene.add.image(u.x, u.y - 42, "legion-stun", key)
                stars
                    .setFrame(key)
                    .setPosition(u.x, u.y - 42)
                    .setDepth(u.depth + 2)
                    .setVisible(u.visible)
                this.stars.set(u, stars)
                next.add(u)
            }
        for (const [u, stars] of this.stars)
            if (!next.has(u)) {
                stars.destroy()
                this.stars.delete(u)
            }
    }
    private views = new Map<Creature, { fx: FallenLegionFx; frame: LegionFrame; field: Battlefield }>()
    redraw() {
        for (const [u, stars] of this.stars)
            stars.setPosition(u.x, u.y - 42).setDepth(u.depth + 2).setVisible(u.active && u.visible)
        for (const [u, { fx, frame, field }] of this.views) {
            if (frame.phase === "guard") {
                frame.x = u.x
                frame.y = u.y
            }
            fx.draw(new Formation(field, frame))
        }
    }
    capture(actors: Creature[]) {
        const frames: LegionFrameWithActor[] = []
        actors.forEach((u, index) => {
            if (!(u instanceof Knight) || !u.visible || !u.active || !u.legion.state) return
            const { id, x, y, count, phase, angle, elapsed, age, pulse, stab } = u.legion.state
            frames.push({ index, id, x, y, count, phase, angle, elapsed, age, pulse, stab })
        })
        return frames
    }
    apply(frames: LegionFrameWithActor[] | undefined, actors: Creature[], seen: Set<Creature>, geo: DungeonGeometry) {
        const next = new Set<Creature>()
        if (Array.isArray(frames) && frames.length <= actors.length)
            for (const frame of frames) {
                if (!validFrame(frame) || !Number.isSafeInteger(frame.index)) continue
                const u = actors[frame.index]
                if (!u?.active || u.name !== "maximus" || !seen.has(u) || next.has(u)) continue
                next.add(u)
                const fx = this.views.get(u)?.fx ?? new FallenLegionFx(u)
                this.views.set(u, { fx, field: new Battlefield(undefined, geo), frame: { ...frame } })
            }
        for (const [u, view] of this.views)
            if (!next.has(u)) {
                view.fx.destroy()
                this.views.delete(u)
            }
    }
    dispose() {
        for (const stars of this.stars.values()) stars.destroy()
        this.stars.clear()
        for (const view of this.views.values()) view.fx.destroy()
        this.views.clear()
    }
}
type LegionFrameWithActor = LegionFrame & { index: number }
