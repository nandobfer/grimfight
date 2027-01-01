import type { Abel } from "../creature/classes/Abel"
import { absolutionRadius, martyrdom } from "../creature/classes/AbelFormulas"
import { Lifetime } from "../tools/Lifetime"
import { abelVisuals } from "./visual/EffectVisualRegistry"
import { anchors } from "./AbelAnchors"

export class AbelFx {
    private faith?: Phaser.GameObjects.Sprite
    private flail?: Phaser.GameObjects.Sprite
    private markings: Phaser.GameObjects.Sprite[] = []
    private flashes = new Set<Phaser.GameObjects.Sprite>()

    constructor(private owner: Abel) {
        const life = new Lifetime().bindTo(owner)
        life.bindTo(owner.scene.events, ["shutdown"])
        life.on(owner, "gain-shield", () => this.flash("ward"))
        life.on(owner, "revived", () => this.flash("rise"))
        life.on(owner, "died", this.clear)
        life.on(owner.scene.events, "postupdate", this.follow)
        life.on(owner.scene.events, "gamestate", () => {
            owner.empowered = false
            this.clear()
        })
        life.add(this.clear)
    }
    private clear = () => {
        this.faith?.destroy()
        this.flail?.destroy()
        this.faith = this.flail = undefined
        for (const s of this.markings) s?.destroy()
        this.markings.length = 0
        for (const s of this.flashes) s.destroy()
        this.flashes.clear()
    }
    private sprite(key: keyof typeof abelVisuals) {
        const u = this.owner, v = abelVisuals[key]
        const s = u.scene.add.sprite(u.x, u.y, v.textureKey, v.firstFrame)
        s.cameraFilter = u.cameraFilter
        s.setDepth(u.depth + 7)
        s.play(v.createAnimation(s))
        return s
    }
    flash(key: "grace" | "ward" | "rise" | "penance" | "impact", target: Phaser.GameObjects.Sprite = this.owner) {
        const u = this.owner
        if ((key !== "rise" && (!u.visible || !target.visible)) || !u.active || u.scene.state !== "fighting") return
        const s = this.sprite(key)
        u.scene.perRoundFx.add(s)
        this.flashes.add(s)
        s.cameraFilter |= target.cameraFilter
        s.setPosition(target.x, target.y - (key === "impact" ? 0 : 13))
        s.setScale(key === "impact" ? absolutionRadius / (2 * 96) : Math.abs(u.scaleX) / 2)
        s.once("destroy", () => this.flashes.delete(s))
        s.once("animationcomplete", () => s.destroy())
        s.once("animationstop", () => s.destroy())
    }
    // Both peers draw the continuous layers locally from the visible actor frame.
    private follow = () => {
        const u = this.owner
        const p = u.visible && u.active && u.presentingCombat && anchors[u.frame.name]
        if (!p) {
            this.faith?.setVisible(false)
            this.flail?.setVisible(false)
            for (const s of this.markings) s?.setVisible(false)
            return
        }
        const intensity = martyrdom(u.health, u.maxHealth) - 1
        if (intensity > 0) this.faith ??= this.sprite("faith")
        if (u.empowered) this.flail ??= this.sprite("flail")
        if (this.faith) this.place(this.faith, p[2], p[3], intensity)
        // The veil and four chains brighten later than the scars. Each segment follows its bone.
        const glow = intensity ** 3
        for (let i = 4, j = 0; i < p.length; i += 4, j++) {
            const width = p[i+3]
            if (!width || !glow) {
                this.markings[j]?.setVisible(false)
                continue
            }
            const s = this.markings[j] ??= this.sprite(j ? "links" : "veil")
            this.place(s, p[i], p[i+1], glow)
            s.setRotation(p[i+2])
            s.setScale(s.scaleX * width / (j ? 21 : 24), s.scaleY)
        }
        if (this.flail && !u.empowered) {
            this.flail.destroy()
            this.flail = undefined
        }
        if (this.flail) this.place(this.flail, p[0], p[1], 1)
    }
    private place(s: Phaser.GameObjects.Sprite, x: number, y: number, alpha: number) {
        const u = this.owner
        s.cameraFilter = u.cameraFilter
        s.setVisible(alpha > 0).setAlpha(alpha * u.alpha).setDepth(u.depth + 7)
            .setPosition(u.x + x * u.scaleX, u.y + y * u.scaleY).setScale(Math.abs(u.scaleX) / 2)
    }
}
