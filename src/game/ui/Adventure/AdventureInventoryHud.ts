import { EventBus } from "../../tools/EventBus"
import { economy } from "../../systems/Adventure/Economy/AdventureEconomyBalance"
import { AdventureInventoryPresentation } from "../../systems/Adventure/Economy/AdventureInventoryPresentation"
import { inventoryLayout, rect } from "../../systems/Adventure/Economy/AdventureInventoryLayout"
import { AdventureHealthPotion as Potion } from "../../systems/Adventure/Economy/AdventureHealthPotion"
import type { AdventureEconomyReplication, EconomyView } from "../../systems/Adventure/Multiplayer/AdventureEconomyReplication"
import type { AdventureView } from "../../systems/Adventure/AdventureTypes"
import type { Action } from "../../systems/Adventure/Economy/AdventureEconomy"
import type { Destination, Intent } from "../../systems/Adventure/Economy/AdventureItemDrag"
import { ItemRegistry } from "../../systems/Items/ItemRegistry"
import { rectCenter, rectContains, type Point } from "../../systems/Items/InventoryBagLayout"
import { ChestAnimation } from "../../systems/Arena/ChestAnimation"
import { dungeon } from "../../systems/Arena/themes/DarkDungeon"
import { canvasPoint, interruptions, moved, release } from "../PointerGesture"
import { chestFrame, itemFlight, flightDuration, refusal } from "../Inventory/InventoryPanel"
import { AdventureInventoryPanel } from "./AdventureInventoryPanel"
import { AdventurePanel, describe, price, gold, type Layout, type Zone } from "./AdventurePanel"

type Press = Point & { id: number; source: Zone; event: PointerEvent; drag: boolean; scroll: number; page: number }
type Pending = { seq: number; action: Action; from?: Point; key?: string; end?: Point }
const chest = dungeon.interactives.chest

export class AdventureInventoryHud {
    readonly model = new AdventureInventoryPresentation(ItemRegistry)
    private readonly root: Phaser.GameObjects.Container
    private readonly access: AdventurePanel
    private panel?: AdventureInventoryPanel
    private readonly tip: AdventurePanel
    private readonly icon: Phaser.GameObjects.Image
    private readonly lid = new ChestAnimation()
    private readonly highlight: Phaser.GameObjects.Graphics
    private readonly ghost: Phaser.GameObjects.Image
    private readonly feedback: Phaser.GameObjects.Text
    private readonly abort = new AbortController()
    private view?: AdventureView
    layout?: Layout
    character?: () => void
    hudAt?: (x: number, y: number) => Zone | undefined
    get busy() {
        return !!this.press
    }
    toggle() {
        this.economy.toggle()
    }
    cover(value: boolean) {
        this.cancel()
        this.root.setVisible(!value)
        if (!value) this.draw()
    }
    private press?: Press
    private pending?: Pending
    private flight?: { from: Point; to: Point; elapsed: number; arrival?: EconomyView["arrival"]; moved: boolean }
    private suppress = false
    private width = 0
    private height = 0
    private edgeTime = 0
    private feedbackTime = 0
    get messageBounds() {
        const t = this.feedback
        if (t.visible) return rect(t.x - t.displayWidth/2,t.y - t.displayHeight/2,t.displayWidth,t.displayHeight)
    }
    dismissVictoryReward(message: string) {
        if (this.feedback.visible && message.includes(this.feedback.text)) this.feedback.setVisible(false)
    }
    private focus?: string
    private tipX = 0
    private tipY = 0
    hint = ""
    get opened() {
        return !!this.panel
    }
    get zones() {
        return this.panel?.zones ?? this.access.zones
    }
    get dragging() {
        return !!this.press?.drag
    }
    constructor(
        private scene: Phaser.Scene,
        readonly economy: AdventureEconomyReplication,
    ) {
        this.root = scene.add.container().setDepth(90000).setScrollFactor(0)
        this.access = new AdventurePanel(scene, this.root)
        this.icon = scene.add.image(0, 0, dungeon.id, chest.active[0]).setDisplaySize(54, 54)
        this.root.add(this.icon)
        this.highlight = scene.add.graphics()
        this.ghost = scene.add.image(0, 0, "item-vest").setVisible(false)
        this.root.add([this.highlight, this.ghost])
        this.tip = new AdventurePanel(scene, this.root)
        this.feedback = scene.add
            .text(0, 0, "", {
                fontFamily: "Poppins, sans-serif",
                fontSize: 15,
                color: gold,
                backgroundColor: "#201610",
                padding: { x: 12, y: 8 },
                resolution: 2,
            })
            .setOrigin(0.5)
            .setVisible(false)
        this.root.add(this.feedback)
        EventBus.on("adventure-economy", this.sync)
        EventBus.on("adventure-view", this.updateView)
        scene.events.on("postupdate", this.frame)
        scene.scale.on("resize", this.resize)
        this.resize()
        const canvas = scene.game.canvas,
            options = { signal: this.abort.signal, capture: true }
        canvas.addEventListener("pointerdown", this.down, options)
        window.addEventListener("pointermove", this.move, options)
        window.addEventListener("pointerup", this.up, options)
        canvas.addEventListener(
            "pointerleave",
            () => {
                if (!this.press) this.clearTip()
            },
            options,
        )
        canvas.addEventListener(
            "click",
            (e) => {
                if (this.suppress || this.hit(e)) {
                    e.stopImmediatePropagation()
                    e.preventDefault()
                }
                this.suppress = false
            },
            options,
        )
        canvas.addEventListener(
            "wheel",
            (e) => {
                const z = this.hit(e)
                if (!z) return
                e.preventDefault()
                e.stopImmediatePropagation()
                if (this.layout && !this.press) {
                    const { x, y } = canvasPoint(this.scene, e)
                    if (this.model.selected && rectContains(this.layout.info, x, y)) this.model.page += Math.sign(e.deltaY)
                    else this.model.scroll += Math.sign(e.deltaY)
                    this.clearTip()
                    this.draw()
                }
            },
            { ...options, passive: false },
        )
        for (const type of ["mousedown", "touchstart"])
            canvas.addEventListener(
                type,
                (e) => {
                    if (this.press) e.stopImmediatePropagation()
                },
                options,
            )
        window.addEventListener(
            "keydown",
            (e) => {
                if (e.code === "KeyI" || e.code === "Escape") this.cancel()
            },
            options,
        )
        interruptions((e) => {
            if (!("pointerId" in e) || e.pointerId === this.press?.id) this.cancel()
        }, options)
    }
    private resize = () => {
        const { width, height } = this.scene.scale
        if (width === this.width && height === this.height) return
        this.width = width
        this.height = height
        this.cancel()
        this.stopFlight()
        this.draw()
    }
    private updateView = (v: AdventureView) => {
        const old = this.view
        this.view = v
        const roster = old?.formation?.rows
        const changed =
            old?.formation !== v.formation &&
            (roster?.length !== v.formation?.rows.length || roster?.some((r, i) => r.id !== v.formation?.rows[i].id))
        const living = v.hp > 0
        if (
            !old ||
            old.phase !== v.phase ||
            old.expedition?.phase !== v.expedition?.phase ||
            !!old.notice !== !!v.notice ||
            old.hp > 0 !== living ||
            changed
        )
            this.draw()
    }
    private sync = (data: EconomyView) => {
        const m = this.model,
            old = m.data,
            source = this.press?.source.item
        const reset = m.sync(data)
        if (reset || (source && !m.find(source.id))) this.cancel()
        else if (!this.press) this.clearTip()
        if (data.full || old?.panel !== data.panel) {
            this.pending = undefined
            this.stopFlight()
            this.clearTip()
            this.feedback.setVisible(false)
        }
        const pending = this.pending
        const ack = pending && data.seq >= pending.seq
        if (ack) {
            this.pending = undefined
            if (!data.purchase && !m.owned(pending.action.id) && !m.offers.some((o) => o.id === pending.action.id)) m.pick()
            if (pending.action.op === "sell") m.selling = false
        }
        if (!data.full && data.message && data.panel !== "debug" && data.panel !== "recruit") {
            this.feedback.setText(data.message).setVisible(true)
            this.feedbackTime = 2300
        }
        this.draw()
        if (this.press?.drag && this.press.source.item) this.preview(this.press)
        if (ack && pending.key && pending.from && this.panel) {
            const { action, from, key } = pending
            const id = data.purchase?.id ?? action.id
            const destination = this.zones.find((z) => z.item?.id === id)
            const accepted =
                action.op === "buy"
                    ? !!data.purchase
                    : action.op === "sell" || action.op === "drop" || action.op === "drink" || action.op === "combine"
                      ? !m.owned(id)
                      : action.op === "equip"
                        ? m.gear.some((i) => i.id === id)
                        : action.op === "remove"
                          ? m.bag.some((i) => i.id === id)
                          : action.op === "move" &&
                            old?.wallet.inventory.findIndex((i) => i.id === id) !== m.bag.findIndex((i) => i.id === id)
            if (!accepted && destination?.image) {
                const sprite = destination.image
                sprite.setTint(0xff6666)
                this.scene.tweens.add({ targets: sprite, ...refusal, onComplete: () => sprite.clearTint() })
            }
            const to = destination && accepted ? rectCenter(destination) : accepted ? (action.op === "buy" ? this.icon : pending.end) : from
            const start = accepted ? from : pending.end
            if (start && to) {
                this.fly(key, start, to, accepted ? data.arrival : undefined, accepted && action.op === "move")
                return
            }
        } else if (!reset && !data.panel && old && m.bag.length > old.wallet.inventory.length) {
            const item = m.bag.find((i) => !old.wallet.inventory.some((j) => j.id === i.id))
            if (item) this.fly(item.key, { x: this.width / 2, y: this.height / 2 }, this.icon)
        }
        data.arrival?.(!!ack)
    }
    private fly(key: string, from: Point, to: Point, arrival?: EconomyView["arrival"], moved = false) {
        if (this.press) return arrival?.(moved)
        if (this.flight) this.stopFlight(this.flight.moved)
        this.flight = { from, to, elapsed: 0, arrival, moved }
        this.ghost
            .setTexture("item-" + key)
            .setPosition(from.x, from.y)
            .setDisplaySize(38, 38)
            .setVisible(true)
    }
    private stopFlight(arrived = false) {
        const contact = this.flight?.arrival
        this.flight = undefined
        this.ghost.setVisible(false)
        contact?.(arrived)
    }
    private draw() {
        const m = this.model,
            v = this.view,
            d = m.data
        const available = !!v && !!d && v.phase === "playing" && !v.notice && v.hp > 0
        const open = available && (d.panel === "shop" || d.panel === "bag")
        this.icon
            .setVisible(available && (!d.panel || open))
            .setPosition(this.width - 48, 80)
            .setDisplaySize(66, 66)
        this.access.clear()
        this.access.root.setVisible(this.icon.visible)
        if (this.icon.visible && !open) {
            this.access.zone("chest", rect(this.width - 84, 51, 72, 72), () => this.economy.toggle())
            this.access.label(`I · ${m.bag.length}/${economy.capacity}`, this.icon.x, 114, 12, gold, 72, true).setBackgroundColor("#21160f")
        }
        this.feedback.setPosition(this.width / 2, this.height - 34).setScale(Math.min(1, (this.width - 20) / this.feedback.width))
        if (!open) {
            if (!this.icon.visible || this.opened) this.cancel()
            if (!available) {
                this.stopFlight()
                this.pending = undefined
            }
            if (this.panel) {
                this.stopFlight()
                this.panel.root.each((o: Phaser.GameObjects.GameObject) => this.scene.tweens.killTweensOf(o))
                this.panel.root.destroy()
                this.panel = undefined
                this.layout = undefined
            }
            return
        }
        if (!this.panel) {
            this.panel = new AdventureInventoryPanel(this.scene, this.root)
            this.panel.onCancelConfirmation = () => this.economy.commerce?.report("cancelled")
            this.root.sendToBack(this.panel.root)
        }
        const l = (this.layout = inventoryLayout(this.width, this.height, d.panel === "shop", m.scroll, v.expedition?.phase === "battle"))
        this.panel.character = this.character
        m.scroll = l.first
        this.panel.draw(l, m, v, this.send)
        this.icon.setPosition(l.bag.x + 25, l.bag.y + 22).setDisplaySize(40, 40)
        this.panel.zone("chest", rect(l.bag.x + 5, l.bag.y + 2, 40, 38), () => this.economy.toggle())
    }
    private frame = (_time: number, ms: number) => {
        const c = this.scene.cameras.main
        this.root.setPosition((c.width / 2) * (1 - 1 / c.zoom), (c.height / 2) * (1 - 1 / c.zoom)).setScale(1 / c.zoom)
        chestFrame(this.icon, chest.active, this.lid, ms, this.opened, !!this.flight)
        if (this.feedback.visible && (this.feedbackTime -= ms) <= 0) this.feedback.setVisible(false)
        this.advanceFlight(ms)
        const p = this.press,
            l = this.layout
        if (p?.drag && p.source.item && l) {
            const { x, y } = canvasPoint(this.scene, p.event),
                g = l.grid
            const edge = rectContains(g, x, y) ? (y < g.y + 12 ? -1 : y > g.y + g.height - 14 ? 1 : 0) : 0
            if (edge && l.first + edge >= 0 && l.first + edge <= l.max && (this.edgeTime += ms) > 220) {
                this.model.scroll += edge
                this.draw()
                this.edgeTime = 0
                this.preview(p)
            }
            if (!edge) this.edgeTime = 0
            if (p.source.item.key === Potion.key) this.preview(p)
        }
    }
    private advanceFlight(ms: number) {
        const f = this.flight
        if (!f) return
        itemFlight(this.ghost, f.from, f.to, (f.elapsed += ms))
        if (f.elapsed >= flightDuration) {
            this.stopFlight(true)
            this.lid.land()
        }
    }
    private hit(e: MouseEvent) {
        if (!this.root.visible || (!this.opened && !this.icon.visible)) return
        const { x, y } = canvasPoint(this.scene, e)
        for (let i = this.zones.length - 1; i >= 0; i--) if (rectContains(this.zones[i], x, y)) return this.zones[i]
    }
    private down = (e: PointerEvent) => this.beginPress(e)
    private beginPress(e: PointerEvent) {
        if (this.press) {
            e.stopImmediatePropagation()
            e.preventDefault()
            return
        }
        if (e.button || (!e.isPrimary && e.pointerType !== 'touch')) return
        const source = this.hit(e)
        this.suppress = !!source
        if (!source) return
        e.preventDefault()
        e.stopImmediatePropagation()
        // A new press reveals the already applied swap. Its contact is its only confirmation.
        this.stopFlight(this.flight?.moved)
        this.clearTip()
        this.scene.game.canvas.setPointerCapture(e.pointerId)
        this.press = {
            x: e.clientX,
            y: e.clientY,
            id: e.pointerId,
            source,
            event: e,
            drag: false,
            scroll: this.model.scroll,
            page: this.model.page,
        }
    }
    private move = (e: PointerEvent) => {
        const p = this.press
        if (!p) {
            if (e.pointerType === "touch") return
            const z = e.target === this.scene.game.canvas && this.hit(e)
            if (!z) return this.clearTip()
            e.stopImmediatePropagation()
            const { x, y } = canvasPoint(this.scene, e)
            this.highlight.clear().lineStyle(2, 0xffda88).strokeRoundedRect(z.x, z.y, z.width, z.height, 6)
            this.show(z.item ? describe(z.item.key).name : z.name === "chest" ? "Mochila · I" : "", x, y, z.item?.key)
            return
        }
        if (e.pointerId !== p.id) return
        e.stopImmediatePropagation()
        p.event = e
        if (!p.drag && !moved(e, p)) return
        if (!p.drag && p.source.item) this.economy.commerce?.touch("lift", p.source.item.key)
        p.drag = true
        if (p.source.item) this.preview(p)
        else if (this.layout) {
            const l = this.layout,
                dy = e.clientY - p.y
            if (p.source.name === "scroll" && l.bar) this.model.scroll = p.scroll + (dy * l.max) / Math.max(1, l.bar.thumbTravel)
            else if (p.source.name === "info") this.model.page = p.page - Math.round(dy / 50)
            else this.model.scroll = p.scroll - dy / l.step
            this.draw()
        }
    }
    private show(text: string, x: number, y: number, key?: string) {
        if (text === this.hint && (!text || (x === this.tipX && y === this.tipY))) return
        this.tipX = x
        this.tipY = y
        this.hint = text
        this.tip.tooltip(text, x, y, this.width, this.height, key)
    }
    private preview(p: Press) {
        const e = p.event,
            item = p.source.item!,
            m = this.model,
            l = this.layout!
        const { x, y } = canvasPoint(this.scene, e)
        const canvas = x >= 0 && y >= 0 && x < this.width && y < this.height
        const z = canvas ? (this.hit(e) ?? this.hudAt?.(x, y)) : undefined
        const portrait = z?.ally
        const match = z?.name.match(/^(bag|gear):(\d+)$/)
        let dest: Destination = "cancel"
        if (match && !(match[1] === "gear" && m.linked[+match[2] - m.gear.length]))
            dest = { area: match[1] === "gear" ? "gear" : "bag", index: +match[2] }
        else if (canvas && m.data?.panel === "shop" && rectContains(l.shopBox, x, y)) dest = "shop"
        else if (canvas && !z) dest = "world"
        const { intent, patient } = m.resolve(item, dest, e, portrait)
        const py = y - (e.pointerType === "touch" ? 42 : 0)
        if (!this.ghost.visible)
            this.ghost
                .setTexture("item-" + item.key)
                .setDisplaySize(40, 40)
                .setVisible(true)
        this.ghost.setPosition(x, py)
        this.zones.find((slot) => slot.item?.id === item.id)?.image?.setAlpha(0.35)
        const g = this.highlight.clear()
        if (ItemRegistry.isComponent(item))
            for (const slot of this.zones) {
                if (
                    slot.item &&
                    slot.item.id !== item.id &&
                    (slot.name.startsWith("bag:") || slot.name.startsWith("gear:")) &&
                    ItemRegistry.combinationResultFor(item.key, slot.item.key)
                ) {
                    g.lineStyle(1, 0xffda88).strokeRoundedRect(slot.x, slot.y, slot.width, slot.height, 6)
                }
            }
        const target = dest === "shop" ? l.shopBox : z
        if (target && intent.op !== "cancel") g.lineStyle(3, 0xffda88).strokeRoundedRect(target.x, target.y, target.width, target.height, 6)
        if (patient?.visible && !portrait) {
            const r = this.scene.game.canvas.getBoundingClientRect()
            g.lineStyle(3, patient.valid ? 0x9ada94 : 0xff8877).strokeCircle(
                ((patient.left - r.left) * this.width) / r.width,
                ((patient.top - r.top) * this.height) / r.height,
                (patient.radius * this.width) / r.width,
            )
        }
        if (this.focus !== patient?.id) EventBus.emit("potion-focus", (this.focus = patient?.id))
        if (this.panel) this.panel.root.setAlpha(patient && !portrait ? 0.25 : 1)
        const label =
            patient?.hint ??
            intent.hint ??
            (intent.result
                ? describe(intent.result).name
                : ((
                      {
                          sell: `Vender · ${price(item)}`,
                          drop: "Soltar no chão",
                          buy: "Comprar",
                          move: "Trocar",
                          remove: "Remover",
                          equip: "Equipar",
                      } as Partial<Record<Intent["op"], string>>
                  )[intent.op] ?? ""))
        this.show(label, patient ? this.width / 2 : x, patient ? this.height - 24 : py, intent.result)
        return intent
    }
    private up = (e: PointerEvent) => {
        const p = this.press
        if (!p || p.id !== e.pointerId) return
        e.stopImmediatePropagation()
        p.event = e
        const item = p.source.item,
            intent = p.drag && item ? this.preview(p) : undefined
        const hit = this.hit(e)
        this.cancel(true)
        if (!p.drag && !moved(e, p) && hit?.name === p.source.name && hit.item?.id === item?.id) hit.tap?.()
        else if (item && intent) {
            const { op, other, target } = intent,
                id = item.id,
                m = this.model
            if (op === "pair") m.pick(id, other)
            else if (op === "sell" && m.gear.some((i) => i.id === id)) {
                m.pick(id)
                m.selling = true
            } else if (op === "cancel" || op === "preview") {
                this.economy.commerce?.report(intent.hint ? "refused" : "cancelled")
                this.fly(item.key, canvasPoint(this.scene, e), rectCenter(p.source))
            }
            else
                this.send(
                    { op, id, other, target: op === "drink" ? target : op === "equip" || op === "remove" ? m.focus : undefined },
                    canvasPoint(this.scene, e),
                )
        }
        if (!intent || intent.op === "pair" || intent.op === "sell") this.draw()
    }
    private send = (action: Action, end?: Point) => {
        if (action.op === "close") return this.economy.toggle()
        if (this.pending) return
        const source = this.zones.find((z) => z.item?.id === action.id)
        const seq = this.economy.nextSequence
        this.pending = { seq, action, from: source && rectCenter(source), end, key: source?.item?.key }
        this.economy.submit(action)
        if (this.economy.nextSequence === seq) this.pending = undefined
    }
    private clearTip() {
        this.highlight.clear()
        if (this.hint) this.tip.clear()
        this.hint = ""
        if (this.focus) EventBus.emit("potion-focus", (this.focus = undefined))
    }
    private cancel(released = false) {
        const p = this.press
        if (!released && p?.drag && p.source.item) this.economy.commerce?.report("cancelled")
        this.press = undefined
        this.edgeTime = 0
        if (p) {
            release(this.scene.game.canvas, p.id)
            this.panel?.root.setAlpha(1)
            const id = p.source.item?.id
            if (id) this.zones.find((slot) => slot.item?.id === id)?.image?.setAlpha(1)
            this.ghost.setVisible(false)
        }
        this.clearTip()
    }
    dispose() {
        this.abort.abort()
        this.cancel()
        this.stopFlight()
        this.pending = undefined
        EventBus.off("adventure-economy", this.sync)
        EventBus.off("adventure-view", this.updateView)
        this.scene.events.off("postupdate", this.frame)
        this.scene.scale.off("resize", this.resize)
        this.panel?.root.each((o: Phaser.GameObjects.GameObject) => this.scene.tweens.killTweensOf(o))
        this.root.destroy()
    }
}
