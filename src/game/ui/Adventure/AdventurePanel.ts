import { rect, type inventoryLayout } from "../../systems/Adventure/Economy/AdventureInventoryLayout"
import type { Rect } from "../../systems/Items/InventoryBagLayout"
import type { Copy } from "../../systems/Adventure/Economy/AdventureInventory"
import { goldCoin } from "../GoldCoinVisual"
import { panelFrame, slotFrame } from "../Inventory/InventoryPanel"
import { PreparationCharacterSprite } from "../Preparation/PreparationCharacterSprite"
import { AdventureHealthPotion as Potion } from "../../systems/Adventure/Economy/AdventureHealthPotion"
import { ItemRegistry } from "../../systems/Items/ItemRegistry"
import { economy } from "../../systems/Adventure/Economy/AdventureEconomyBalance"

export const describe = (key: string) => (key === Potion.key ? Potion : ItemRegistry.describe(key))
export const price = (i: Copy) => economy[ItemRegistry.isComponent(i) ? "component" : "complete"].sell
export type Layout = ReturnType<typeof inventoryLayout>
export type Zone = Rect & { name: string; item?: Copy; tap?: () => void; ally?: string; image?: Phaser.GameObjects.Image; hint?: string; target?: import('../../systems/Adventure/AdventureInteraction').Interactive }
export const gold = "#ffda88",
    cream = "#f2e2c4",
    muted = "#c4ac8a"
export const descriptionLines = (key: string) => describe(key).descriptionLines.flatMap((line) => line.match(/.{1,36}(?:\s|$)|\S+/g) ?? [])

// Canvas renderers ignore tints, so fallen portraits use a luminance copy created once per texture.
export function greyTexture(scene: Phaser.Scene, key: string) {
    const grey = key + "-grey"
    if (scene.textures.exists(grey)) return grey
    const source = scene.textures.get(key).getSourceImage() as HTMLImageElement | HTMLCanvasElement
    const canvas = scene.textures.createCanvas(grey, source.width, source.height)
    if (!canvas) return key
    const ctx = canvas.context
    ctx.drawImage(source, 0, 0)
    try {
        const image = ctx.getImageData(0, 0, source.width, source.height),
            data = image.data
        for (let i = 0; i < data.length; i += 4) {
            const l = 0.3 * data[i] + 0.59 * data[i + 1] + 0.11 * data[i + 2]
            data[i] = data[i + 1] = data[i + 2] = l * 0.7
        }
        ctx.putImageData(image, 0, 0)
    } catch {
        // A tainted source keeps its colours; the caller still dims the portrait.
    }
    canvas.refresh()
    return grey
}

// Keep display objects stable across selections, wallet snapshots and pointer moves.
export class AdventurePanel {
    readonly root: Phaser.GameObjects.Container
    readonly g: Phaser.GameObjects.Graphics
    readonly zones: Zone[] = []
    private texts: Phaser.GameObjects.Text[] = []
    private icons: Phaser.GameObjects.Image[] = []
    private coins: Phaser.GameObjects.Sprite[] = []
    private portraits = new Map<string, PreparationCharacterSprite>()
    private textIndex = 0
    private iconIndex = 0
    private coinIndex = 0
    constructor(
        private scene: Phaser.Scene,
        parent: Phaser.GameObjects.Container,
    ) {
        this.root = scene.add.container()
        parent.add(this.root)
        this.g = scene.add.graphics()
        this.root.add(this.g)
    }
    clear() {
        this.zones.length = 0
        this.g.clear()
        this.root.each((o: Phaser.GameObjects.Image) => o.setVisible(false))
        this.g.setVisible(true)
        this.textIndex = this.iconIndex = this.coinIndex = 0
    }
    zone(name: string, r: Rect, tap?: () => void, item?: Copy) {
        const z: Zone = { ...r, name, tap, item }
        this.zones.push(z)
        return z
    }
    frame(name: string, r: Rect) {
        panelFrame(this.g, r)
        return this.zone(name, r)
    }
    outline(r: Rect, color = 0xffd98a) {
        this.g.lineStyle(2, color, 1).strokeRoundedRect(r.x, r.y, r.width, r.height, 6)
    }
    label(value: string, x: number, y: number, size = 13, color = cream, max = Infinity, center = false, stroke = 0) {
        const i = this.textIndex++
        let t = this.texts[i]
        if (!t) {
            t = this.texts[i] = this.scene.add.text(0, 0, "", { fontFamily: "Poppins, sans-serif", fontStyle: "bold", resolution: 2 })
            this.root.add(t)
        }
        if (t.style.backgroundColor) t.setBackgroundColor("")
        if (t.style.strokeThickness !== stroke) t.setStroke("#100c17", stroke)
        if (t.style.fontSize !== `${size}px`) t.setFontSize(size)
        if (t.style.color !== color) t.setColor(color)
        t.setText(value)
            .setOrigin(center ? 0.5 : 0, 0.5)
            .setPosition(Math.round(x), Math.round(y))
            .setAlpha(1)
            .setVisible(true)
        t.setScale(Math.min(1, max / Math.max(1, t.width)))
        return t
    }
    icon(key: string, x: number, y: number, size = 36, prefix = "item-", grey = false) {
        const i = this.iconIndex++
        const texture = grey ? greyTexture(this.scene, prefix + key) : prefix + key
        let o = this.icons[i]
        if (!o) {
            o = this.icons[i] = this.scene.add.image(x, y, texture)
            this.root.add(o)
        }
        if (o.texture.key !== texture) o.setTexture(texture)
        return o.clearTint().setPosition(x, y).setAlpha(1).setVisible(true).setDisplaySize(size, size)
    }
    portrait(id: string, name: string, r: Rect, active: boolean, tap: () => void) {
        let p = this.portraits.get(name + ":" + id)
        if (!p) {
            p = new PreparationCharacterSprite(this.scene, name, 0, 0, 48, this.portraits.size)
            this.portraits.set(name + ":" + id, p)
            this.root.add(p)
        }
        p.setVisible(true)
            .setPosition(r.x + r.width / 2, r.y + r.height - 2)
            .setScale(r.height / 52)
        slotFrame(this.g, r, true)
        if (active) this.outline(r)
        this.zone("ally:" + id, r, tap).ally = id
    }
    coin(x: number, y: number, size = 18) {
        const i = this.coinIndex++
        if (!this.coins[i]) {
            this.coins[i] = goldCoin(this.scene, x, y)
            this.root.add(this.coins[i])
        }
        this.coins[i].setVisible(true).setPosition(x, y).setDisplaySize(size, size)
    }
    slot(name: string, r: Rect, item: Copy | undefined, selected: boolean, tap: () => void, linked = false) {
        slotFrame(this.g, r, !!item)
        const z = this.zone(name, r, tap, linked ? undefined : item)
        if (item) z.image = this.icon(item.key, r.x + r.width / 2, r.y + r.height / 2, Math.min(r.width, r.height) - 6)
        if (selected || linked) this.outline(r, selected ? 0xffd98a : 0xb593e0)
    }
    button(name: string, title: string, r: Rect, tap?: () => void) {
        this.g.fillStyle(tap ? 0x654525 : 0x332e28).fillRoundedRect(r.x, r.y, r.width, r.height, 6)
        this.g.lineStyle(1, tap ? 0xc49654 : 0x514435).strokeRoundedRect(r.x, r.y, r.width, r.height, 6)
        this.label(title, r.x + r.width / 2, r.y + r.height / 2, 13, tap ? gold : muted, r.width - 8, true)
        return this.zone(name, r, tap)
    }
    tooltip(text: string, x: number, y: number, w: number, h: number, key?: string) {
        this.clear()
        if (!text) return
        const width = Math.min(w - 8, 282),
            lines = key ? descriptionLines(key).slice(0, Math.floor((h - 80) / 18)) : []
        const height = 40 + lines.length * 18
        // Leave space for the hero strip and for the fingertip below the dragged sprite.
        const reserved = w < 620 ? 148 : 52
        const left = Math.min(w - width - 4, Math.max(4, x - width / 2))
        const above = y - height - 36
        const top = Math.max(4, Math.min(h - height - 4, above >= reserved ? above : Math.max(reserved, y + 76)))
        panelFrame(this.g, rect(left, top, width, height))
        if (key) this.icon(key, left + 20, top + 20, 26)
        this.label(text, left + (key ? 40 : 10), top + 20, 14, gold, width - (key ? 50 : 20))
        lines.forEach((line, i) => this.label(line, left + 10, top + 46 + i * 18, 12, cream, width - 20))
    }
}
