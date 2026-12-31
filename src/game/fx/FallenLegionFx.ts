import type { Creature } from "../creature/Creature"
import { Formation } from "../systems/FallenLegion/FallenLegionFormation"
import { legion } from "../systems/FallenLegion/FallenLegionRules"
import type { Point } from "../systems/Adventure/AdventureTypes"

// One pool per cast. All frames are sampled from the combat timeline, including on replicas.
export class FallenLegionFx {
    private pool: Phaser.GameObjects.Image[] = []
    private used = 0
    private readonly ranks?: { point: Point; index: number; start: number; end: number; visible: boolean }[]
    private replicaForm?: Formation
    private pulse?: Phaser.GameObjects.Image
    private depthOffset = 0
    private ownerDepth = 0
    constructor(private owner: Creature, replica = false) {
        if (replica) this.ranks = []
    }
    /** A rank gets a pool range only on its first appearance in the current frame. */
    refreshReplica(checkSight: boolean) {
        const u = this.owner, offset = u.depth - u.y
        if (!this.ranks || !this.replicaForm || (!checkSight && offset === this.depthOffset && u.depth === this.ownerDepth)) return
        for (const rank of this.ranks) {
            const visible = checkSight ? u.visible && (u.scene.legionSight?.(rank.point) ?? true) : rank.visible
            if (visible && rank.start === rank.end) {
                rank.start = this.used
                this.drawRank(this.replicaForm, rank.point, rank.index)
                rank.end = this.used
                rank.visible = true
            } else if (visible !== rank.visible || offset !== this.depthOffset) {
                for (let i = rank.start; i < rank.end; i++) {
                    const image = this.pool[i]
                    if (visible !== rank.visible) image.setVisible(visible)
                    if (offset !== this.depthOffset) image.setDepth(image.depth + (offset - this.depthOffset))
                }
                rank.visible = visible
            }
        }
        // The command pulse above the general has its own depth.
        if (this.pulse && u.depth !== this.ownerDepth) this.pulse.setDepth(u.depth + 1)
        this.depthOffset = offset
        this.ownerDepth = u.depth
    }
    private image(kind: string, p: Point, frame: number, depth: number, alpha: number) {
        const u = this.owner,
            key = "legion-" + kind,
            name = key + "-" + Math.floor(frame % 12)
        const i = this.used++
        const image = (this.pool[i] ??= u.scene.add.image(p.x, p.y, key, name))
        return image
            .setTexture(key, name)
            .setPosition(p.x, p.y)
            .setDepth(depth)
            .setAlpha(alpha)
            .setVisible(true)
            .setScale(1)
            .setRotation(0)
            .setFlipX(false)
    }
    draw(form: Formation) {
        const u = this.owner,
            s = form.frame
        if (!u.scene?.textures?.exists?.("legion-guard") || !u.scene.add.image) return
        this.used = 0
        this.pulse = undefined
        if (this.ranks) {
            this.replicaForm = form
            this.ranks.length = 0
            this.depthOffset = u.depth - u.y
            this.ownerDepth = u.depth
        }
        const march = s.phase === "march", fade = s.phase === "fade"
        if (u.visible)
            for (const slot of form.slots) {
                const p = march || fade ? form.at(slot, fade ? legion.advance : s.elapsed) : slot
                const visible = u.scene.legionSight?.(p) ?? true
                const start = this.used
                if (visible) this.drawRank(form, p, slot.index)
                this.ranks?.push({ point: p, index: slot.index, start, end: this.used, visible })
            }
        if (u.visible && (s.pulse > 0 || s.phase === "order"))
            this.pulse = this.image("dust", { x: s.x, y: s.y - 12 }, s.age / 42, u.depth + 1, 0.85)
        for (let i = this.used; i < this.pool.length; i++) if (this.pool[i].visible) this.pool[i].setVisible(false)
    }
    private drawRank(form: Formation, p: Point, index: number) {
        const u = this.owner, s = form.frame, age = s.age / 42
        const march = s.phase === "march", fade = s.phase === "fade"
        const a = fade ? 1 - s.elapsed / legion.fade : 1
        const depth = u.depth + p.y - u.y - 0.5
        const rising = s.pulse > 0 && index >= s.count - 2
        const alpha = 0.74 * a * Math.min(1, (rising ? 180 - s.pulse : s.age) / 145 + 0.16)
        const center = { x: p.x, y: p.y - 9 + (march ? 2 * Math.sin(age * 2) : Math.sin(age * 0.45)) }
        this.image("guard", center, age, depth, alpha)
            .setFlipX(form.dx < 0)
            .setRotation(march ? 0.19 * Math.sign(form.dx) : 0)
        const d = s.stab > 0 ? legion.reach - 48 * (1 - s.stab / 150) : 32
        const tip = form.tip(p, d), length = d * tip.t
        if (length > 2)
            this.image("spear", { x: (p.x + tip.x) / 2, y: (p.y + tip.y) / 2 }, age, depth + 0.1, alpha)
                .setRotation(s.angle)
                .setScale(length / 60, s.stab ? 1 : 0.65)
        if (fade || rising || s.age < 180)
            this.image(
                "dust",
                center,
                fade ? (s.elapsed * 11) / legion.fade : rising ? (180 - s.pulse) / 16 : s.age / 16,
                depth + 0.2,
                a,
            )
    }
    destroy() {
        for (const image of this.pool) image.destroy()
        this.pool = []
        this.replicaForm = undefined
        this.pulse = undefined
        if (this.ranks) this.ranks.length = 0
        this.used = 0
    }
}
