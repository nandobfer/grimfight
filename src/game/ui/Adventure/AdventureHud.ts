import {dungeons} from "../../systems/Adventure/Dungeon/DungeonThemeRegistry"
import { EventBus } from "../../tools/EventBus"
import { navigateSound, navigation } from "../../systems/Audio/NavigationAudio"
import type { AdventureView, Point, Rect } from "../../systems/Adventure/AdventureTypes"
import type { AdventureInput } from "../../systems/Adventure/AdventureInput"
import type { DungeonMinimap } from "../../systems/Adventure/Dungeon/DungeonMinimap"
import { rect } from "../../systems/Adventure/Economy/AdventureInventoryLayout"
import { allyLabel } from "../../systems/Adventure/Economy/AdventureItemTargets"
import { characterDisplayName, localizeCharacterText } from "../../creature/CharacterDisplayName"
import { rectContains } from "../../systems/Items/InventoryBagLayout"
import { command, type Layer } from "../../systems/Adventure/AdventureHudNavigation"
import {
    bossParts,
    cardParts,
    heroParts,
    hudLayout,
    partyLayout,
    resourceRow,
    secondaryAlpha,
    traitLayout,
    traitListArea,
    alertSpot,
    bagPanels,
    traitPanel,
    victoryLayout,
} from "../../systems/Adventure/AdventureHudLayout"
import { abilityRing, resourceLabel } from "../../systems/Adventure/AdventureCharacterPresentation"
import {
    activeTraits,
    blinkAlpha,
    fallen,
    MessageFade,
    traitBlink,
    traitCount,
    traitPages,
    traitRises,
    traitRow,
    traitSummary,
    type AllyRow,
    type TraitRow,
} from "../../systems/Adventure/AdventureHudPresentation"
import { bossBalance } from "../../systems/Adventure/Expedition/AdventureBalance"
import { AdventureHudPointer } from "./AdventureHudPointer"
import { actionBox } from '../../systems/Adventure/AdventureTouchLayout'
import { AdventureCharacterSheet, meter } from "./AdventureCharacterSheet"
import { requirement } from '../../systems/Adventure/Expedition/AdventureExperience'
import { AdventurePanel, cream, gold, muted, type Zone } from "./AdventurePanel"
import type { AdventureInventoryHud } from "./AdventureInventoryHud"

const act = (key: string) => EventBus.emit("expedition-action", key)
const bossDamageLabel = (total = 0) => `Dano do chefe: ${Math.round(total)}`
const toggle = () => EventBus.emit("adventure-toggle")
const provisionalLives = 1
const numbers = "#eadfcb"
export class AdventureHud {
    private root: Phaser.GameObjects.Container
    private shade: Phaser.GameObjects.Graphics
    private panel: AdventureCharacterSheet
    private pointer: AdventureHudPointer
    private feedback: AdventurePanel
    private pads: Phaser.GameObjects.Graphics
    private blink: Phaser.GameObjects.Graphics
    private blinkUntil = 0
    private seenTraits?: readonly TraitRow[]
    private traitsOpen = false
    private traitPage = 0
    private fade = new MessageFade()
    private messageUntil?: number
    private view?: AdventureView
    private character = false
    private confirm = ""
    private error = ""
    private unsaved = ""
    private covered = false
    private highlight?: string
    private pressed = false
    private touch = window.matchMedia("(any-pointer:coarse)").matches || navigator.maxTouchPoints > 0
    private layout: ReturnType<typeof hudLayout>
    private origin?: Point
    private buttonBox?: Rect
    private pressedBox?: Rect
    private readonly resize = () => {
        if (this.layout.w === this.scene.scale.width && this.layout.h === this.scene.scale.height) return
        this.origin = this.buttonBox = undefined
        this.pointer.clear()
        this.draw()
    }
    private get data() {
        return this.inventory.model.data
    }
    get zones() {
        return this.panel.zones
    }
    get layer(): Layer {
        const v = this.view,
            market = this.data?.panel
        if (!v) return "waiting"
        if (this.confirm) return "confirm"
        if (v.phase !== "playing") return "menu"
        if (market === "debug") return "debug"
        if ((v.notice && !v.notice.startsWith("Observando")) || !this.data) return "waiting"
        if (market === "recruit") return this.panel.choice ? "confirm" : "recruit"
        if (v.expedition?.ready) return "ready"
        if (this.character) return "character"
        if (this.map.expanded) return "map"
        return market || "world"
    }
    constructor(
        private scene: Phaser.Scene,
        private input: AdventureInput,
        private inventory: AdventureInventoryHud,
        private map: DungeonMinimap,
        private saved: () => boolean,
        private restart: () => void,
    ) {
        this.layout = hudLayout(scene.scale.width, scene.scale.height, false)
        this.shade = scene.add.graphics().setScrollFactor(0).setDepth(80000)
        this.root = scene.add.container().setScrollFactor(0).setDepth(85000)
        this.pads = scene.add.graphics()
        this.root.add(this.pads)
        this.panel = new AdventureCharacterSheet(scene, this.root)
        this.panel.refresh = this.draw
        this.blink = scene.add.graphics().setAlpha(0)
        this.root.add(this.blink)
        this.feedback = new AdventurePanel(scene, this.root)
        this.pointer = new AdventureHudPointer(scene, input, this.pointerHit, this.paint, (x,y) => {
            this.origin = {x,y}
            this.buttonBox = undefined
            // A visible XP alert moves away from a pad that starts under it.
            if (this.view?.actionTarget || this.gained) this.draw()
        }, () => {
            if (this.view?.actionTarget || this.gained) this.draw()
        })
        inventory.hudAt = this.hit
        inventory.character = () => this.key("KeyC")
        input.navigate = (e) => {
            const layer = this.layer
            if (layer === "debug") return e.code !== "Escape"
            if (e.code === "KeyR" && layer === "menu" && this.view?.phase !== "paused") {
                if (!e.repeat && this.view?.host !== false) this.request("restart")
                return true
            }
            if (!["KeyI", "KeyM", "KeyC", "Escape", "Tab"].includes(e.code))
                return (layer !== "world" && layer !== "map") || (layer === "map" && e.code === "KeyE")
            if (e.code === "Tab" && command(layer, e.code) === "map") e.preventDefault()
            if (!e.repeat) this.key(e.code)
            return true
        }
        EventBus.on("adventure-view", this.sync)
        EventBus.on("adventure-economy", this.draw)
        EventBus.on("adventure-restart", this.askRestart)
        scene.events.on("postupdate", this.anchor)
        scene.events.on('experience-gained', this.gain)
        scene.scale.on("resize", this.resize)
    }
    private askRestart = () => this.request("restart")
    private request(action: string) {
        if (action === "restart" ? this.saved() : this.view?.phase !== "defeat" && this.view?.host !== false) {
            this.confirm = action
            navigateSound("uiOpen")
            this.draw()
        } else this.execute(action)
    }
    private execute(action: string) {
        if (action !== "restart") {
            if (this.view?.phase !== "defeat" && this.view?.host !== false && this.unsaved !== action) {
                const result = { ok: false }
                EventBus.emit("adventure-save-exit", result)
                if (!result.ok) {
                    navigateSound("uiReject")
                    this.unsaved = action
                    this.error = "Não foi possível salvar. Cancele para tentar novamente ou confirme para sair perdendo as últimas alterações."
                    this.draw()
                    return
                }
            }
            this.unsaved = ""
            navigation.returnToMenu(this.confirm ? "uiConfirm" : "uiBack")
            return EventBus.emit("adventure-exit", action)
        }
        try {
            this.restart()
        } catch {
            navigateSound("uiReject")
            this.error = "Falha ao apagar checkpoint. Confira as outras abas e tente novamente."
            this.draw()
        }
    }
    private key(code: string) {
        const m = this.inventory.model,
            layer = this.layer
        if (m.selling) {
            if (code === "Escape") {
                m.pick()
                this.inventory.cover(false)
            }
            return
        }
        switch (command(layer, code)) {
            case "toggle":
                return toggle()
            case "bag":
                return this.inventory.toggle()
            case "ready":
                return act("cancel")
            case "confirm":
                if (this.confirm) navigateSound("uiCancel")
                this.confirm = this.error = this.unsaved = this.panel.choice = ""
                break
            case "character":
                if (layer === "world") {
                    m.focus = undefined
                    m.pick()
                }
                this.character = !this.character
                navigateSound(this.character ? "uiOpen" : "uiClose")
                this.panel.reset()
                break
            case "map":
                this.map.expanded = !this.map.expanded
                navigateSound(this.map.expanded ? "uiOpen" : "uiClose")
                break
            default:
                return
        }
        this.draw()
    }
    private pointerHit = (x: number, y: number, touch: boolean): Zone | undefined => {
        if (this.inventory.busy) return
        const zone = this.hit(x,y)
        const {w,move} = this.layout
        if (!touch || !this.view?.touch) return zone
        if (zone || this.layer !== 'world' || this.inventory.zones.some(z => rectContains(z,x,y))) return zone
        const size = move.width
        return {name:x < w/2 ? 'move' : 'aim', ...rect(x-size/2,y-size/2,size,size)}
    }
    private hit = (x: number, y: number) => {
        if (!this.covered && this.inventory.zones.some((z) => rectContains(z, x, y))) return
        for (let i = this.zones.length - 1; i >= 0; i--) {
            const z = this.zones[i]
            if (rectContains(z, x, y)) return z
        }
    }
    private sync = (v: AdventureView) => {
        this.view = v
        this.draw()
    }
    private gained = 0
    private gainSpot?: { x: number; y: number }
    private attained = 0
    private until = 0
    private gain = (amount: number, level: number) => {
        this.gained += amount
        this.attained = level || this.attained
        this.until = this.scene.time.now + 1350
        this.draw()
    }
    private anchor = () => {
        const now = this.scene.time.now
        const expired = this.messageUntil !== undefined && now >= this.messageUntil
        const gained = !!this.gained && now >= this.until
        if (expired) this.messageUntil = undefined
        if (gained) this.gained = this.attained = 0
        // draw() anchors again with nothing left to expire.
        if (expired || gained) return this.draw()
        const blink = blinkAlpha(this.blinkUntil - now)
        if (blink !== this.blink.alpha) this.blink.setAlpha(blink)
        const c = this.scene.cameras.main
        for (const root of [this.root, this.shade])
            root.setScale(1 / c.zoom).setPosition((c.width / 2) * (1 - 1 / c.zoom), (c.height / 2) * (1 - 1 / c.zoom))
    }
    private paint = (z?: Zone, down = false) => {
        if (this.pointer.actionPressed) {
            this.pressedBox ??= this.buttonBox
            z = this.zones.find(zone => zone.name === 'interact')
            down = true
        } else if (this.pressedBox) {
            // Keep the original hit area until release or cancellation, then apply the new layout.
            const changed = this.pressedBox !== this.buttonBox
            this.pressedBox = undefined
            if (changed) {
                this.highlight = undefined
                this.pressed = false
                return this.draw()
            }
        }
        this.highlight = z?.name
        this.pressed = down
        const { w } = this.layout,
            p = this.feedback
        p.clear()
        this.pads.clear()
        for (const name of ["move", "aim"] as const) {
            const r = this.input.touch.bounds(name)
            if (!r) continue
            const vector = this.input.touch.vector(name),
                radius = r.width / 2,
                x = r.left + radius,
                y = r.top + radius
            this.pads
                .fillStyle(0x110c16, 0.58)
                .fillCircle(x, y, radius)
                .lineStyle(2, vector ? 0xffda88 : 0xb99567, 0.85)
                .strokeCircle(x, y, radius)
                .fillStyle(0xffda88, vector ? 1 : 0.55)
                .fillCircle(x + (vector?.x ?? 0) * radius * 0.6, y + (vector?.y ?? 0) * radius * 0.6, radius * 0.35)
        }
        if (z?.hint) {
            const width = Math.min(316, w - 16),
                x = Math.max(8, Math.min(w - width - 8, z.x)),
                lines = z.hint.match(/.{1,40}(?:\s|$)|\S+/g) ?? [],
                height = lines.length * 19 + 16,
                y = z.y > height + 10 ? z.y - height - 6 : z.y + z.height + 6
            p.frame("hint", rect(x, y, width, height))
            lines.forEach((line, i) => p.label(line, x + 10, y + 16 + 19 * i, 13, gold, width - 20))
        } else if (z?.tap) {
            p.outline(z, down ? 0xffffff : 0xffdc91)
            if (down) p.g.fillStyle(0xffde89, 0.22).fillRoundedRect(z.x, z.y, z.width, z.height, 5)
        }
    }
    private draw = () => {
        const v = this.view
        if (!v) return
        const p = this.panel,
            m = this.inventory.model,
            d = this.data,
            e = v.expedition
        const { width: w, height: h } = this.scene.scale
        if (v.phase !== "playing" || (v.notice && !v.notice.startsWith("Observando")) || e?.ready || d?.panel === "recruit" || d?.panel === "debug")
            this.character = this.map.expanded = false
        if (d?.panel !== "recruit") p.choice = ""
        const cover = this.character || this.map.expanded || !!this.confirm || !!e?.ready
        if (cover || d?.panel || v.phase !== "playing" || v.notice) this.traitsOpen = false
        if (this.covered !== cover) {
            this.covered = cover
            this.inventory.cover(cover)
            if (cover && !this.map.expanded) this.pointer.clear()
            EventBus.emit("adventure-overlay", cover)
        }
        const l = (this.layout = hudLayout(w, h, e?.phase === "battle", this.inventory.layout, d?.panel === "shop"))
        const world = this.layer === 'world' && !!v.touch
        this.pointer.sync(world, this.layer === 'map' && !!v.touch, v.actionTarget)
        if (!this.pointer.actionPressed) this.pressedBox = undefined
        this.anchor()
        p.clear()
        this.blink.clear()
        this.shade.clear()
        const modal = this.character || v.phase !== "playing" || d?.panel === "recruit" || !!this.confirm || !!e?.ready
        const victory = !modal && !this.map.expanded && !d?.panel && !v.notice && e?.phase === "won" && e.warning?.startsWith("Vitória!") && e.progress === undefined
            ? victoryLayout(l, this.touch) : undefined
        if (modal || this.map.expanded) {
            this.shade.fillStyle(0x090611, modal ? 0.78 : 0.68).fillRect(0, 0, w, h)
            p.zone(modal ? "block" : "map-surface", rect(0, 0, w, h))
        }
        let hud = false
        if (this.confirm || v.phase !== "playing") this.menu(v)
        else if (this.character) p.character(m, v, l.modal, () => this.key("KeyC"),()=>this.inventory.economy.submit({op:'use',id:'stance',other:m.focus||undefined}))
        else if (d?.panel === "recruit") p.recruit(m, v, l.modal, toggle)
        else if (e?.ready) {
            const width = Math.min(430, w - 18),
                x = (w - width) / 2,
                y = h / 2 - 72,
                title = v.group ? "Estou pronto" : e.phase === "won" ? "Descer" : "Enfrentar"
            p.frame("ready", rect(x, y, width, 144))
            p.label(
                e.phase === "won" ? `Descer para o andar ${v.config.floor + 1}` : e.title ?? dungeons[v.config.theme].title,
                w / 2,
                y + 28,
                20,
                gold,
                width - 18,
                true,
            )
            p.label(`${e.names?.map(characterDisplayName).join(" · ")} · ${e.ready.length}/${e.names?.length} prontos`, w / 2, y + 62, 14, cream, width - 16, true)
            p.button(title, title, rect(x + 12, y + 88, width / 2 - 18, 40), () => act("ready"))
            p.button("Cancelar", "Cancelar", rect(w / 2 + 6, y + 88, width / 2 - 18, 40), () => act("cancel"))
        } else if (this.map.expanded) p.button("close-map", "Mapa · M / Tab    ×", rect(w / 2 - 85, 9, 170, 36), () => this.key("KeyM"))
        else if (d) {
            hud = true
            this.status(v)
            if (!d.panel && !v.notice) {
                p.zone("map", l.map, () => this.key("KeyM"))
                if (v.action && !this.touch) {
                    const width = Math.min(260, w - 2 * (l.move.x + l.move.width) - 12)
                    p.button("interact", v.action + " · E", rect((w - width) / 2, victory?.buttonY ?? h - 56, width, victory?.buttonHeight ?? 40), () =>
                        this.input.interact(),
                    )
                }
            }
        }
        let message: Rect | undefined
        // Blocking states, revival progress and the recruitment prompt stay; warnings fade on their own.
        const persistent = !!v.notice || e?.progress !== undefined || d?.panel === "recruit"
        const published =
            v.notice ||
            (e?.progress !== undefined ? `Reanimando · ${e.progress}%` : e?.warning) ||
            (d?.panel === "recruit" ? d.message : "")
        const now = this.scene.time.now
        const msg = this.fade.show(published ?? "", persistent, now, published === e?.warning ? e?.warned : undefined) ? published : ""
        this.messageUntil = this.fade.expiry(now)
        if (msg && v.phase === "playing") {
            if (victory) this.inventory.dismissVictoryReward(msg)
            const text = victory?.lines === 2 ? msg.replace(/ · ([^·]+)$/, "\n$1") : msg
            const label = p.label(text, w / 2, victory?.y ?? (modal ? 18 : h - 82), victory?.lines === 2 ? 11 : Math.round(12 * l.s), gold, victory?.width ?? w - 24, true)
                .setBackgroundColor("rgba(24, 14, 34, 0.72)")
            message = rect(label.x-label.displayWidth/2,label.y-label.displayHeight/2,label.displayWidth,label.displayHeight)
            if (victory) {
                const damage = p.label(bossDamageLabel(e?.bossDamage), w / 2, victory.y, 11, gold, victory.beside ? 118 : victory.width, true)
                    .setBackgroundColor("rgba(24, 14, 34, 0.72)")
                if (victory.beside) {
                    label.x -= damage.displayWidth / 2 + 4
                    damage.x += label.displayWidth / 2 + 4
                    message.x -= damage.displayWidth / 2 + 4
                    message.width += damage.displayWidth + 8
                } else {
                    label.y -= damage.displayHeight / 2 + 1
                    damage.y += label.displayHeight / 2 + 1
                    const width = Math.max(label.displayWidth, damage.displayWidth)
                    message = rect(w / 2 - width / 2, label.y - label.displayHeight / 2, width, label.displayHeight + damage.displayHeight + 2)
                }
            }
        }
        // The XP gain is a brief alert in the message area, stacked above a visible message. It moves to the
        // nearest free spot when the HUD, the open bag (with its inspector or shop) or the touch pads cover it.
        let gain: Rect | undefined
        if (this.gained && hud) {
            const label = p.label(`+${this.gained} XP` + (this.attained ? ` · Nível ${this.attained}!` : ""), w / 2, 0, Math.round(11 * l.s), gold, w - 24, true, 2)
                .setBackgroundColor("rgba(24, 14, 34, 0.85)")
            const obstacles: Rect[] = [...p.zones, ...this.inventory.zones, ...bagPanels(l, d?.panel === "shop")].filter((z) => z.width < w || z.height < h)
            if (message) obstacles.push(message)
            const feedback = this.inventory.messageBounds
            if (feedback) obstacles.push(feedback)
            if (this.touch) obstacles.push(l.move, l.aim)
            // Floating pads start anywhere free, so their real bounds count too.
            for (const name of ["move", "aim"] as const) {
                const pad = this.input.touch.bounds(name)
                if (pad) obstacles.push(rect(pad.left, pad.top, pad.width, pad.height))
            }
            const preferred = { x: w / 2, y: message ? message.y - 4 - label.displayHeight / 2 : victory?.y ?? h - 82 }
            const spot = (this.gainSpot = alertSpot(w, h, label.displayWidth, label.displayHeight, preferred, obstacles, this.gainSpot))
            label.setPosition(spot.x, spot.y)
            gain = rect(label.x - label.displayWidth / 2, label.y - label.displayHeight / 2, label.displayWidth, label.displayHeight)
        } else this.gainSpot = undefined
        const target = v.actionTarget
        if (world && this.touch && target?.verb) {
            const obstacles: Rect[] = [...p.zones, ...this.inventory.zones]
            const move = this.input.touch.bounds('move')
            if (move) obstacles.push(rect(move.left, move.top, move.width, move.height))
            if (message) obstacles.push(message)
            if (gain) obstacles.push(gain)
            const feedback = this.inventory.messageBounds
            if (feedback) obstacles.push(feedback)
            const radius = l.aim.width/2
            const origin = this.origin ?? {x:l.aim.x+radius,y:l.aim.y+radius}
            this.buttonBox = actionBox(w,h,origin,radius,obstacles,this.scene.game.canvas.getBoundingClientRect(),this.buttonBox)
            p.button('interact',target.verb,this.pressedBox ?? this.buttonBox,() => this.input.tap(target)).target = target
        }
        this.paint(this.highlight ? this.zones.find(z => z.name === this.highlight) : undefined, this.pressed)
    }
    // Numbers sit above a thin bar; the shield keeps its own segment outside the label.
    private bar(r: Rect, current: number, max: number, extra: number, color: number, alpha: number) {
        const label = resourceLabel(current, max) + (extra > 0 ? ` +${Math.ceil(extra)} 🛡` : "")
        if (!label) return
        const row = resourceRow(r)
        meter(this.panel, row.bar, current, max, extra, color, alpha)
        this.panel.label(label, r.x + r.width / 2, row.textY, Math.max(10, 10 * this.layout.s), numbers, r.width, true, 2).setAlpha(alpha)
    }
    private resources(health: Rect, mana: Rect, unit: Pick<AdventureView, "hp" | "max" | "shield" | "mana" | "capacity">, passive: boolean, alpha = 1) {
        this.bar(health, unit.hp, unit.max, unit.shield, 0x359568, alpha)
        if (!passive) this.bar(mana, unit.mana, unit.capacity, 0, 0x3882d9, alpha)
    }
    // Light translucent backing shared by counters, cards and the trait pill.
    private chip(r: Rect, alpha = 1) {
        const s = this.layout.s
        this.panel.g
            .fillStyle(0x110c16, 0.6 * alpha)
            .fillRoundedRect(r.x, r.y, r.width, r.height, 4 * s)
            .lineStyle(1, 0x8a6a45, 0.55 * alpha)
            .strokeRoundedRect(r.x, r.y, r.width, r.height, 4 * s)
    }
    private counters(v: AdventureView) {
        const { counters, menu, s } = this.layout,
            p = this.panel,
            d = this.data!
        const values = [String(v.config.floor), String(provisionalLives), String(d.wallet.gold)]
        const names = ["floor", "lives", "gold"],
            hints = ["Andar", "Vidas", "Ouro"],
            icon = 14 * s
        counters.forEach((r, i) => {
            const y = r.y + r.height / 2,
                x = r.x + 3 * s + icon / 2
            this.chip(r)
            p.zone(names[i], r).hint = hints[i]
            if (i === 2) p.coin(x, y, icon)
            else p.icon(i ? "health" : "floor", x, y, icon, "hud-")
            p.label(values[i], x + icon / 2 + 2 * s, y, Math.round(11 * s), gold, r.x + r.width - (x + icon / 2 + 4 * s))
        })
        if (!menu || d.panel) return
        this.chip(menu)
        const cx = menu.x + menu.width / 2,
            cy = menu.y + menu.height / 2,
            half = 6 * s
        p.g.lineStyle(Math.max(1.5, 1.6 * s), 0xffda88, 1)
        for (const dy of [-4, 0, 4]) p.g.lineBetween(cx - half, cy + dy * s, cx + half, cy + dy * s)
        p.zone("menu", menu, () => this.key("Escape")).hint = v.group ? "Menu · Esc" : "Pausa · Esc"
    }
    private hero(v: AdventureView, local?: AllyRow) {
        const { hero: r, s } = this.layout,
            p = this.panel,
            d = this.data!,
            parts = heroParts(r, s)
        this.chip(r)
        p.zone("hero", r)
        const zone = p.zone("hero-sheet", r, () => this.key("KeyC"))
        zone.ally = local?.id
        const ring = abilityRing(d.details, v.mana, v.capacity),
            portrait = parts.portrait,
            cx = portrait.x + portrait.width / 2,
            cy = portrait.y + portrait.height / 2,
            radius = portrait.width / 2 + 1.5 * s
        zone.hint =
            `${allyLabel(v.hero, "")} · Nv. ${local?.level ?? ""} — Character · C — ${localizeCharacterText(v.ability)} · ${ring.state}` +
            (d.details.passive ? "" : ` · ${v.mana}/${v.capacity}`)
        p.icon(v.hero, cx, cy, portrait.width - 2 * s, "hud-")
        if (ring.state !== "Passiva") {
            const color = ring.state === "Ativa" ? 0x8fe6ff : 0xffda88
            p.g.lineStyle(2 * s, 0x2a2233, 0.9).strokeCircle(cx, cy, radius)
            p.g.lineStyle(2 * s, color, 1).beginPath()
            p.g.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * ring.progress, false).strokePath()
        }
        this.resources(parts.health, parts.mana, v, d.details.passive)
        if (d.formation) {
            const { xp, level } = d.formation
            meter(p, parts.xp, xp, requirement(level), 0, 0xe5b552)
            zone.hint += ` · XP ${xp}/${requirement(level)}`
        }
    }
    private boss(v: AdventureView) {
        const e = v.expedition!,
            { boss: b, s } = this.layout,
            p = this.panel,
            parts = bossParts(b, s)
        p.zone("boss", b)
        p.label(e.title ?? dungeons[v.config.theme].title, parts.name.x, parts.name.y, Math.max(10, Math.round(10 * s)), cream, b.width, true, 2)
        const bar = parts.bar
        meter(p, bar, e.hp, e.max, 0, e.rage ? 0x226dac : 0xae2840)
        p.g.lineStyle(1, 0x4a3328, 0.9).strokeRect(bar.x, bar.y, bar.width, bar.height)
        p.g.fillStyle(0xf2e2c4, 0.9).fillRect(Math.round(bar.x + bar.width * bossBalance.enrage) - 1, bar.y - 2 * s, 2, bar.height + 4 * s)
    }
    private card(a: AllyRow, box: Rect, alpha: number) {
        const p = this.panel,
            s = this.layout.s,
            parts = cardParts(box, s),
            down = fallen(a)
        this.chip(box, alpha)
        p.zone("member", box)
        const z = p.zone("party:" + a.id, box, () => {})
        z.ally = a.id
        z.hint = `${allyLabel(a.name, a.id)} · Nv. ${a.level} · ${a.state}`
        const r = parts.portrait
        if (r) p.icon(a.name, r.x + r.width / 2, r.y + r.height / 2, r.width, "hud-", down).setAlpha(alpha * (down ? 0.75 : 1))
        this.resources(parts.health, parts.mana, a, a.passive, alpha)
    }
    private traits(v: AdventureView, next: number, alpha: number) {
        const p = this.panel,
            l = this.layout,
            s = l.s,
            list = v.formation?.traits ?? [],
            { pill, debugY } = traitLayout(l, next),
            open = this.traitsOpen
        const shown = open ? 1 : alpha
        this.chip(pill, shown)
        p.label(`Traits · ${activeTraits(list).length}`, pill.x + 6 * s, pill.y + pill.height / 2, Math.round(11 * s), gold, pill.width - 24 * s).setAlpha(shown)
        p.label(open ? "▴" : "▾", pill.x + pill.width - 9 * s, pill.y + pill.height / 2, Math.round(11 * s), gold, 12 * s, true).setAlpha(shown)
        const zone = p.zone("traits", pill, () => {
            this.traitsOpen = !this.traitsOpen
            this.traitPage = 0
            this.draw()
        })
        if (!open) zone.hint = traitSummary(list)
        this.blink.clear().fillStyle(0xffda88, 1).fillRoundedRect(pill.x, pill.y, pill.width, pill.height, 4 * s)
        if (open) return this.traitList(list, pill)
        if (v.touch && debugY + 30 < (this.touch ? l.move.y : l.h))
            p.button("debug", "</>", rect(pill.x, debugY, 44, 28), () => EventBus.emit("adventure-item", { op: "debug", id: "" }))
    }
    private traitList(list: readonly TraitRow[], pill: Rect) {
        const p = this.panel,
            l = this.layout,
            s = l.s,
            r = traitPanel(l, pill),
            font = Math.max(10, Math.round(10 * s)),
            active = activeTraits(list)
        p.frame("traits-panel", r)
        p.label(`Traits ativos · ${active.length}`, r.x + 8 * s, r.y + 12 * s, Math.round(12 * s), gold, r.width - 40 * s)
        p.button("traits-close", "×", rect(r.x + r.width - 26 * s, r.y + 3 * s, 22 * s, 18 * s), () => {
            this.traitsOpen = false
            this.draw()
        })
        let box = traitListArea(r, s, false),
            pages = traitPages(list, box.width, box.height, font)
        if (pages.length > 1) pages = traitPages(list, (box = traitListArea(r, s, true)).width, box.height, font)
        if (!active.length) p.label("Nenhum trait ativo", box.x, box.y + font, font, muted, box.width)
        const page = (this.traitPage = Math.min(this.traitPage, Math.max(0, pages.length - 1)))
        for (const entry of pages[page] ?? []) {
            const y = box.y + entry.y,
                t = entry.trait
            p.zone("trait:" + t.name, rect(box.x, y, box.width, entry.height))
            p.label(`${t.name} · ${traitCount(t)}` + (entry.continued ? " (cont.)" : ""), box.x, y + (traitRow.title * font) / 2, Math.round(11 * s), gold, box.width)
            entry.lines.forEach((line, i) =>
                p.label(line, box.x, y + (traitRow.title + traitRow.line * (i + 0.5)) * font, font, cream, box.width),
            )
        }
        if (pages.length < 2) return
        const y = r.y + r.height - 22 * s,
            turn = (step: number) => () => {
                this.traitPage = (page + step + pages.length) % pages.length
                this.draw()
            }
        p.button("traits-previous", "‹", rect(r.x + 8 * s, y, 30 * s, 18 * s), turn(-1))
        p.label(`${page + 1}/${pages.length}`, r.x + r.width / 2, y + 9 * s, font, muted, 60 * s, true)
        p.button("traits-next", "›", rect(r.x + r.width - 38 * s, y, 30 * s, 18 * s), turn(1))
    }
    private status(v: AdventureView) {
        const l = this.layout,
            d = this.data!,
            e = v.expedition,
            party = v.formation,
            battle = e?.phase === "battle",
            alpha = secondaryAlpha(battle)
        this.counters(v)
        const local = party?.rows.find((a) => a.human && a.name === party.local)
        this.hero(v, local)
        if (battle) this.boss(v)
        if (party?.traits !== this.seenTraits) {
            if (party && traitRises(this.seenTraits, party.traits)) this.blinkUntil = this.scene.time.now + traitBlink.duration
            this.seenTraits = party?.traits
        }
        if (d.panel && d.panel !== "bag") return
        const others = party?.rows.filter((a) => !a.human || a !== local) ?? []
        let group = partyLayout(l, others.length)
        // The equipment selector already offers NPCs, but never other players.
        const allies = d.panel === "bag" && group.capacity < others.length ? others.filter((a) => a.human) : others
        if (allies !== others) group = partyLayout(l, allies.length)
        allies.forEach((a, i) => this.card(a, group.box(i), alpha))
        if (!d.panel) this.traits(v, group.next, alpha)
    }
    private menu(v: AdventureView) {
        const { w, h } = this.layout,
            p = this.panel,
            ww = Math.min(w - 16, 420),
            x = (w - ww) / 2,
            y = (h - 292) / 2
        p.frame("menu-dialog", rect(x, y, ww, 292))
        const title = this.confirm
            ? this.confirm === "restart"
                ? "Apagar checkpoint?"
                : `Sair${v.group ? " e encerrar a sala" : ""}?`
            : v.phase === "paused"
              ? v.group
                  ? "Menu"
                  : "Pausa"
              : v.phase === "defeat"
                ? "Expedição encerrada"
                : "Vitória"
        p.label(title, w / 2, y + 29, 23, gold, ww - 30, true)
        const line = this.confirm
            ? this.error ||
              (this.confirm === "restart"
                  ? "Iniciar nova partida?"
                  : `Você poderá continuar de onde parou no andar ${v.config.floor}.`)
            : `Andar ${v.config.floor} · Inimigos restantes: ${v.remaining}`
        p.label(line, w / 2, y + 60, 14, cream, ww - 22, true)
        if (v.phase === "defeat")
            p.label(
                `Chefes derrotados: ${v.expedition?.bossesDefeated ?? v.config.floor - 1} · ${v.formation?.rows.map((a) => characterDisplayName(a.name)).join(", ")}`,
                w / 2,
                y + 79,
                13,
                muted,
                ww - 18,
                true,
            )
        let yy = y + 97
        if (!this.confirm && v.phase === 'defeat' && v.expedition?.phase === 'lost' && v.expedition.bossDamage) {
            p.label(bossDamageLabel(v.expedition.bossDamage), w / 2, y + 100, 14, gold, ww - 22, true)
            yy += 21
        }
        const button = (name: string, tap: () => void) => {
            p.button(name, name, rect(x + 20, yy, ww - 40, 38), tap)
            yy += 46
        }
        if (this.confirm) {
            button("Confirmar", () => this.execute(this.confirm))
            button("Cancelar", () => this.key("Escape"))
            return
        }
        if (v.phase === "paused") {
            p.button("Continuar","Continuar",rect(x+20,yy,ww/2-24,38),toggle)
            p.button("Áudio","Áudio",rect(x+ww/2+4,yy,ww/2-24,38),()=>EventBus.emit("audio-settings"))
            yy+=46
        }
        if (v.host !== false) button(v.phase === "defeat" ? "Nova partida" : "Reiniciar encontro", this.askRestart)
        button(v.group ? "Sair para o lobby" : "Trocar de herói", () => this.request("choose"))
        button("Voltar ao menu", () => this.request("quit"))
    }
    dispose() {
        this.input.navigate = undefined
        this.pointer.dispose()
        this.scene.events.off("postupdate", this.anchor)
        this.scene.events.off('experience-gained', this.gain)
        this.scene.scale.off("resize", this.resize)
        EventBus.off("adventure-view", this.sync)
        EventBus.off("adventure-economy", this.draw)
        EventBus.off("adventure-restart", this.askRestart)
        EventBus.emit("adventure-overlay", false)
        this.root.destroy()
        this.shade.destroy()
    }
}
