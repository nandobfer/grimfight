import { goldCoin } from "../GoldCoinVisual"
import type { Game } from "../../scenes/Game"
import type { CharacterDto } from "../../creature/character/Character"
import { center, type PlaceRect } from "../../systems/Arena/ArenaPreparationLayout"
import { colorFromLevel, convertColorToString } from "../../tools/RarityColors"
import { PreparationCharacterSprite } from "./PreparationCharacterSprite"
import type { Zone } from "./PreparationDragController"
import type { StoreOfferHighlight } from './StoreOfferHighlight'
import { StoreOfferHighlightVisual } from './StoreOfferHighlightVisual'
import { StoreDetailsButton } from './StoreDetailsButton'
import { characterDisplayName } from "../../creature/CharacterDisplayName"
import type { Rect } from '../../systems/Arena/ArenaPreparationLayout'

type Point = { x: number; y: number }
export function inscription(parent: Phaser.GameObjects.Container, x: number, y: number, size: number) {
    const label = new Phaser.GameObjects.Text(parent.scene, x, y, "", {
        fontFamily: "Georgia,serif",
        fontStyle: "bold",
        fontSize: size,
        stroke: "#100b14",
        strokeThickness: 3,
        resolution: 2,
    }).setOrigin(0.5)
    parent.add(label)
    return label
}
export type Place = {
    key: string
    rect: PlaceRect
    dto: CharacterDto
    sub: string
    highlight?: StoreOfferHighlight
    poor?: boolean
    sold?: boolean
    details?: { rect: Rect; tap: () => void }
    tap: () => void
}
class Guest {
    readonly root: Phaser.GameObjects.Container
    readonly sprite?: PreparationCharacterSprite
    private name: Phaser.GameObjects.Text
    private sub: Phaser.GameObjects.Text
    private coin: Phaser.GameObjects.Sprite
    private readonly highlight?: StoreOfferHighlightVisual
    readonly details?: StoreDetailsButton
    private shadow?: Phaser.GameObjects.Ellipse
    motion?: Phaser.Tweens.Tween
    readonly home: Point
    private detach(tween?: Phaser.Tweens.Tween) {
        if (!tween?.parent) return
        // stop() alone leaves every interrupted walk queued until the next tick on theme changes.
        tween.stop()
        this.scene.tweens.remove(tween)
    }
    constructor(
        private scene: Game,
        private group: Phaser.GameObjects.Container,
        place: Place,
        index: number,
    ) {
        const { rect, dto, sold } = place
        const foot = rect.foot
        this.home = { x: center(rect).x, y: foot }
        this.root = new Phaser.GameObjects.Container(scene, this.home.x, foot)
        group.add(this.root)
        if (!sold) {
            this.shadow = new Phaser.GameObjects.Ellipse(scene, 0, 0, rect.shadow * 0.65, 5, 0x050311, 0.64)
            this.root.add(this.shadow)
            if (place.highlight !== undefined) this.highlight = new StoreOfferHighlightVisual(this.root)
            this.sprite = new PreparationCharacterSprite(scene, dto.name, 0, 0, rect.size, index)
            this.root.add(this.sprite)
            if (place.details) this.details = new StoreDetailsButton(this.root)
        }
        this.name = inscription(this.root, 0, 6, 12)
        this.sub = inscription(this.root, 0, 18, 11)
        this.coin = goldCoin(scene, -8, 18).setDisplaySize(10, 10)
        this.root.add(this.coin)
    }
    position(rect: PlaceRect, settle: boolean) {
        const x = center(rect).x
        if (!settle && x === this.home.x && rect.foot === this.home.y) return
        if (this.motion) {
            this.detach(this.motion)
            this.motion = undefined
            this.sprite?.rest()
            this.name.visible = this.sub.visible = true
        }
        this.home.x = x
        this.home.y = rect.foot
        this.root.setPosition(x, rect.foot).setAlpha(1)
        this.sprite?.setScale(rect.size / 64)
        this.shadow?.setDisplaySize(rect.shadow * 0.65, 5)
    }
    sync(p: Place, store: boolean) {
        const { dto, sub, rect, poor, sold } = p
        this.name
            .setText(sold ? "Vendido" : `${characterDisplayName(dto.name)} · ${dto.level}`)
            .setColor(sold ? "#c2b098" : convertColorToString(colorFromLevel(dto.level)))
        this.sub
            .setText(sold ? "" : sub)
            .setColor(poor ? "#ff8374" : "#ffe590")
            .setX(store ? 8 : 0)
        const small = rect.h < 40
        this.name.setFontSize(small ? 10 : Math.min(14, Math.max(11, rect.w * 0.16)))
        this.sub.setFontSize(small ? 10 : 11).setY(small ? 16 : 18)
        this.coin.setPosition(-this.sub.width / 2, this.sub.y)
        for (const t of [this.name, this.sub]) t.setScale(Math.min(1, (rect.w - 2) / Math.max(1, t.width)))
        this.coin.setVisible(store && !sold).setAlpha(poor ? 0.38 : 1)
        this.highlight?.sync(p.highlight ?? 'none', rect)
        if (p.details) this.details?.sync(p.details.rect, this.home)
    }
    travel(door: Point, out: boolean, delay: number, done: () => void) {
        const target = out ? door : this.home
        this.detach(this.motion)
        if (!out) this.root.setPosition(door.x, door.y).setAlpha(0)
        this.sprite?.walk(target.x - this.root.x, target.y - this.root.y)
        this.name.visible = this.sub.visible = false
        this.coin.visible = false
        this.highlight?.hide()
        this.details?.hide()
        this.motion = this.scene.tweens.add({
            targets: this.root,
            ...target,
            alpha: out ? 0 : 1,
            duration: 305,
            delay,
            ease: "Sine.easeInOut",
            onUpdate: () => this.group.sort("y"),
            onComplete: () => {
                this.motion = undefined
                if (!out) {
                    this.sprite?.rest()
                    this.name.visible = this.sub.visible = true
                }
                done()
            },
        })
    }
    dispose() {
        this.detach(this.motion)
        this.highlight?.dispose()
        this.motion = undefined
        this.root.destroy()
    }
}

/** Keep the same sprite when only price, ownership, copy selection or count changes. */
export class CourtyardGroup {
    private guests = new Map<string, Guest>()
    private leaving = new Set<Guest>()
    private group: Phaser.GameObjects.Container
    constructor(
        private scene: Game,
        parent: Phaser.GameObjects.Container,
        private source: "store" | "bench",
        private door: Point,
        private refresh: () => void,
    ) {
        this.group = new Phaser.GameObjects.Container(scene)
        parent.add(this.group)
    }
    get moving() {
        return this.leaving.size > 0 || [...this.guests.values()].some((g) => g.motion)
    }
    private reposition = false
    reflow(door: Point) {
        this.door = door
        this.reposition = true
        for (const g of this.leaving) g.dispose()
        this.leaving.clear()
    }
    sync(places: Place[], zones: Zone[]) {
        for (const [key, g] of this.guests) {
            if (places.some((p) => p.key === key)) continue
            this.guests.delete(key)
            if (
                this.reposition ||
                !g.sprite ||
                places.some((p) => p.sold && p.dto.id === key) ||
                (this.source === "bench" && this.scene.playerTeam.bench.characters.every((u) => u.name !== key))
            )
                g.dispose()
            else {
                this.leaving.add(g)
                g.travel(this.door, true, 0, () => {
                    this.leaving.delete(g)
                    g.dispose()
                    this.refresh()
                })
            }
        }
        if (this.leaving.size) return
        places.forEach((p, i) => {
            let guest = this.guests.get(p.key)
            if (!guest) {
                guest = new Guest(this.scene, this.group, p, i)
                this.guests.set(p.key, guest)
                if (!p.sold && !this.reposition) guest.travel(this.door, false, i * 37, this.refresh)
            }
            guest.position(p.rect, this.reposition)
            if (guest.motion) return
            guest.sync(p, this.source === "store")
            if (p.sold) return
            const identity = { dto: p.dto, source: this.source, offerIndex: p.details ? i : undefined }
            if (p.details) zones.push({ ...identity, ...p.details, tapOnly: true, details: guest.details })
            zones.push({ ...identity, rect: p.rect, tap: p.tap, figure: guest.sprite })
        })
        if (this.reposition) this.group.sort("y")
        this.reposition = false
    }
    dispose() {
        for (const g of [...this.guests.values(), ...this.leaving]) g.dispose()
        this.guests.clear()
        this.leaving.clear()
        this.group.destroy()
    }
}
