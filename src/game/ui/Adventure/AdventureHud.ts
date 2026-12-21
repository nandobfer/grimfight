import {dungeons} from "../../systems/Adventure/Dungeon/DungeonThemeRegistry"
import { EventBus } from "../../tools/EventBus"
import type { AdventureView, Point, Rect } from "../../systems/Adventure/AdventureTypes"
import type { AdventureInput } from "../../systems/Adventure/AdventureInput"
import type { DungeonMinimap } from "../../systems/Adventure/Dungeon/DungeonMinimap"
import { rect } from "../../systems/Adventure/Economy/AdventureInventoryLayout"
import { allyLabel } from "../../systems/Adventure/Economy/AdventureItemTargets"
import { rectContains } from "../../systems/Items/InventoryBagLayout"
import { command, type Layer } from "../../systems/Adventure/AdventureHudNavigation"
import { hudLayout, partyLayout, traitLayout, victoryLayout } from "../../systems/Adventure/AdventureHudLayout"
import { abilityState, resourceLabel } from "../../systems/Adventure/AdventureCharacterPresentation"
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
export class AdventureHud {
    private root: Phaser.GameObjects.Container
    private shade: Phaser.GameObjects.Graphics
    private panel: AdventureCharacterSheet
    private pointer: AdventureHudPointer
    private feedback: AdventurePanel
    private pads: Phaser.GameObjects.Graphics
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
        this.feedback = new AdventurePanel(scene, this.root)
        this.pointer = new AdventureHudPointer(scene, input, this.pointerHit, this.paint, (x,y) => {
            this.origin = {x,y}
            this.buttonBox = undefined
            if (this.view?.actionTarget) this.draw()
        }, () => {
            if (this.view?.actionTarget) this.draw()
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
            this.draw()
        } else this.execute(action)
    }
    private execute(action: string) {
        if (action !== "restart") {
            if (this.view?.phase !== "defeat" && this.view?.host !== false && this.unsaved !== action) {
                const result = { ok: false }
                EventBus.emit("adventure-save-exit", result)
                if (!result.ok) {
                    this.unsaved = action
                    this.error = "Não foi possível salvar. Cancele para tentar novamente ou confirme para sair perdendo as últimas alterações."
                    this.draw()
                    return
                }
            }
            this.unsaved = ""
            return EventBus.emit("adventure-exit", action)
        }
        try {
            this.restart()
        } catch {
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
                this.confirm = this.error = this.unsaved = this.panel.choice = ""
                break
            case "character":
                if (layer === "world") {
                    m.focus = undefined
                    m.pick()
                }
                this.character = !this.character
                this.panel.reset()
                break
            case "map":
                this.map.expanded = !this.map.expanded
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
    private attained = 0
    private until = 0
    private gain = (amount: number, level: number) => {
        this.gained += amount
        this.attained = level || this.attained
        this.until = this.scene.time.now + 1350
    }
    private anchor = () => {
        if (this.gained && this.scene.time.now >= this.until) {
            this.gained = this.attained = 0
            this.draw()
        }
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
        this.shade.clear()
        const modal = this.character || v.phase !== "playing" || d?.panel === "recruit" || !!this.confirm || !!e?.ready
        const victory = !modal && !this.map.expanded && !d?.panel && !v.notice && e?.phase === "won" && e.warning?.startsWith("Vitória!") && e.progress === undefined
            ? victoryLayout(l, this.touch) : undefined
        if (modal || this.map.expanded) {
            this.shade.fillStyle(0x090611, modal ? 0.78 : 0.68).fillRect(0, 0, w, h)
            p.zone(modal ? "block" : "map-surface", rect(0, 0, w, h))
        }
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
                e.phase === "won" ? `Descer para o andar ${v.config.floor + 1}` : dungeons[v.config.theme].title,
                w / 2,
                y + 28,
                20,
                gold,
                width - 18,
                true,
            )
            p.label(`${e.names?.join(" · ")} · ${e.ready.length}/${e.names?.length} prontos`, w / 2, y + 62, 14, cream, width - 16, true)
            p.button(title, title, rect(x + 12, y + 88, width / 2 - 18, 40), () => act("ready"))
            p.button("Cancelar", "Cancelar", rect(w / 2 + 6, y + 88, width / 2 - 18, 40), () => act("cancel"))
        } else if (this.map.expanded) p.button("close-map", "Mapa · M / Tab    ×", rect(w / 2 - 85, 9, 170, 36), () => this.key("KeyM"))
        else if (d) {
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
        const msg =
            v.notice ||
            (e?.progress !== undefined ? `Reanimando · ${e.progress}%` : e?.warning) ||
            (d?.panel === "recruit" ? d.message : "")
        if (msg && v.phase === "playing") {
            if (victory) this.inventory.dismissVictoryReward(msg)
            const text = victory?.lines === 2 ? msg.replace(/ · ([^·]+)$/, "\n$1") : msg
            const label = p.label(text, w / 2, victory?.y ?? (modal ? 18 : h - 82), victory?.lines === 2 ? 11 : 15, gold, victory?.width ?? w - 24, true)
                .setBackgroundColor("#180e22")
            message = rect(label.x-label.displayWidth/2,label.y-label.displayHeight/2,label.displayWidth,label.displayHeight)
            if (victory) {
                const damage = p.label(bossDamageLabel(e?.bossDamage), w / 2, victory.y, 11, gold, victory.beside ? 118 : victory.width, true)
                    .setBackgroundColor("#180e22")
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
        const target = v.actionTarget
        if (world && this.touch && target?.verb) {
            const obstacles: Rect[] = [...p.zones, ...this.inventory.zones]
            const move = this.input.touch.bounds('move')
            if (move) obstacles.push(rect(move.left, move.top, move.width, move.height))
            if (message) obstacles.push(message)
            const feedback = this.inventory.messageBounds
            if (feedback) obstacles.push(feedback)
            const radius = l.aim.width/2
            const origin = this.origin ?? {x:l.aim.x+radius,y:l.aim.y+radius}
            this.buttonBox = actionBox(w,h,origin,radius,obstacles,this.scene.game.canvas.getBoundingClientRect(),this.buttonBox)
            p.button('interact',target.verb,this.pressedBox ?? this.buttonBox,() => this.input.tap(target)).target = target
        }
        this.paint(this.highlight ? this.zones.find(z => z.name === this.highlight) : undefined, this.pressed)
    }
    private resources(box: ReturnType<typeof rect>, unit: Pick<AdventureView, "hp" | "max" | "shield" | "mana" | "capacity">, passive: boolean) {
        const bar = (y: number, current: number, max: number, extra: number, color: number) => {
            const label = resourceLabel(current, max)
            if (!label) return
            meter(this.panel, rect(box.x, y, box.width, box.height), current, max, extra, color)
            this.panel.label(label, box.x + box.width / 2, y + box.height / 2, box.height >= 18 ? 13 : 11, "#ffffff", box.width - 2, true, 2)
        }
        bar(box.y, unit.hp, unit.max, unit.shield, 0x359568)
        if (!passive) bar(box.y + box.height + 1, unit.mana, unit.capacity, 0, 0x3882d9)
    }
    private status(v: AdventureView) {
        const { w, h, hero: r, boss: b, move } = this.layout,
            p = this.panel,
            d = this.data!,
            e = v.expedition,
            party = v.formation
        const counters = [String(v.config.floor), String(provisionalLives), String(d.wallet.gold)]
        const start = w - (d.panel ? 194 : 290)
        let at = start
        counters.forEach((value, i) => {
            const width = [55, 50, 72][i]
            const counter = p.frame(["floor", "lives", "gold"][i], rect(at, 7, width, 35))
            if (i === 1) counter.hint = "Vidas"
            if (i === 2) p.coin(at + 16, 24)
            else p.icon(i ? "health" : "floor", at + 16, 24, 23, "hud-")
            p.label(value, at + 30, 24, 14, gold, width - 34)
            at += width + 4
        })
        if (!d.panel) p.button("menu", v.group ? "Menu · Esc" : "Pausa · Esc", rect(at, 7, w - at - 7, 35), () => this.key("Escape"))
        const local = party?.rows.find((a) => a.human && a.name === party.local),
            small = r.height < 80,
            tight = r.width < 155,
            size = tight ? 18 : small ? 38 : 58
        p.frame("hero", r)
        const zone = p.zone("hero-sheet", r, () => this.key("KeyC"))
        zone.ally = local?.id
        const state = abilityState(d.details, v.mana, v.capacity),
            title = `${allyLabel(v.hero, "")} · Nv. ${local?.level ?? ""}`
        zone.hint = `Character · C  —  ${v.ability} · ${state}` + (d.details.passive ? "" : ` · ${v.mana}/${v.capacity}`)
        p.icon(v.hero, r.x + size / 2 + 5, r.y + (tight ? 11 : r.height / 2), size, "hud-")
        const inset = tight ? 4 : size + 10,
            width = r.width - inset - 5,
            labelled = r.height >= 76,
            notice = `+${this.gained} XP` + (this.attained ? ` · Nível ${this.attained}!` : "")
        // The XP strip sits on the bottom edge; without the ability line the resource rows give up a pixel for it.
        const rows = small ? (labelled ? 15 : 14) : 19
        if (r.height >= 56)
            p.label(this.gained && !labelled ? notice : title, r.x + size + 9, r.y + (small ? 11 : 15), small ? 13 : 16, gold, r.width - size - 14)
        this.resources(rect(r.x + inset, r.y + (r.height < 56 ? 6 : small ? 21 : 29), width, rows), v, d.details.passive)
        if (d.formation) {
            const { xp, level } = d.formation
            meter(p, rect(r.x + inset, r.y + r.height - (labelled ? 7 : 5), width, labelled ? 4 : 3), xp, requirement(level), 0, 0xe5b552)
            zone.hint += ` · XP ${xp}/${requirement(level)}`
        }
        if (labelled)
            p.label(
                this.gained ? notice : width < 128 ? state : `${v.ability} · ${state}`,
                r.x + inset,
                r.y + r.height - (small ? 18 : 16),
                small ? 11 : 13,
                this.gained ? gold : cream,
                width,
            )
        if (e?.phase === "battle") {
            p.frame("boss", b)
            const cx = b.x + b.width / 2,
                ww = b.width - 12
            const short = b.height < 80, middle = b.y + (short ? 34 : 32)
            const phase = `Fase ${e.rage ? 2 : 1}`
            if (short) {
                const left = Math.min(46, ww * .4)
                p.label(dungeons[v.config.theme].title, cx, b.y + 8, 11, gold, ww, true)
                p.label(phase, cx - (ww-left)/2, b.y + 20, 10, gold, left-3, true)
                p.label(ww < 170 ? `Dano: ${Math.round(e.bossDamage ?? 0)}` : bossDamageLabel(e.bossDamage), cx + left/2, b.y + 20, 10, cream, ww-left, true)
            } else {
                p.label(`${dungeons[v.config.theme].title} · ${phase}`, cx, b.y + 12, 14, gold, ww, true)
                p.label(bossDamageLabel(e.bossDamage), cx, b.y + 51, 12, cream, ww, true)
            }
            const barHeight = short ? 14 : 18
            meter(p, rect(b.x + 6, middle - barHeight / 2, ww, barHeight), e.hp, e.max, 0, e.rage ? 0x226dac : 0xae2840)
            p.label(`${e.hp} / ${e.max}`, cx, middle, short ? 11 : 13, "#ffffff", ww, true)
            p.label(e.attack || "", cx, b.y + (short ? 48 : 68), short ? 11 : 14, cream, ww, true)
        }
        // The equipment selector already offers NPCs, but never other players.
        const humansOnly = d.panel === "bag" && (this.inventory.layout?.stacked || r.width < 175)
        const allies = party?.rows.filter((a) => a.human ? a !== local : !humansOnly) ?? [],
            room = this.touch ? move.y : h
        if (!d.panel || d.panel === "bag") {
            const activeTraits = party?.traits.reduce((n, t) => n + (t.stage ? 1 : 0), 0) ?? 0
            const group = partyLayout(this.layout, allies.length, activeTraits)
            allies.forEach((a, i) => {
                const box = group.box(i), compact = box.height < 50, detailed = box.height >= 70
                const stacked = compact && box.height >= 45
                p.frame("member", box)
                if (stacked) p.icon(a.name, box.x + 11, box.y + 8, 15, "hud-")
                else p.icon(a.name, box.x + (compact ? 16 : 22), box.y + box.height / 2, compact ? 26 : 34, "hud-")
                const z = p.zone("party:" + a.id, box, () => {})
                z.ally = a.id
                const name = allyLabel(a.name, a.id) + " · Nv. " + a.level
                z.hint = `${name} · ${a.state} · ${a.hp}/${a.max} + ${a.shield}`
                if (!compact) p.label(name, box.x + 43, box.y + 10, 12, gold, box.width - 49)
                else if (stacked) p.label(allyLabel(a.name, a.id), box.x + 21, box.y + 8, 11, gold, box.width - 25)
                else if (!a.human) p.label("#" + a.id.slice(4), box.x + 3, box.y + 28, 10, gold, 26, false, 2)
                if (detailed) p.label(a.state, box.x + 43, box.y + 24, 11, muted, box.width - 50)
                const left = stacked ? 3 : compact ? 31 : 43
                const top = stacked ? 15 : detailed ? 33 : compact ? 3 : 18
                this.resources(rect(box.x + left, box.y + top, box.width - left - 5, detailed ? 17 : 14), a, a.passive)
            })
            if (!d.panel) {
                const traits = traitLayout(this.layout, group.next, activeTraits)
                let index = 0
                for (const t of party?.traits ?? []) {
                    if (!t.stage) continue
                    const box = traits.box(index++)
                    p.frame("trait", box)
                    p.label(`${t.name} · ${t.count}${t.next ? " / " + t.next : ""}`, box.x + 5, box.y + box.height / 2, box.height === 18 ? 11 : 12, gold, box.width - 10)
                    p.zone("trait:" + t.name, box, () => {}).hint = t.effect
                }
                if (v.touch && traits.debugY + 30 < room)
                    p.button("debug", "</>", rect(8, traits.debugY, 44, 28), () => EventBus.emit("adventure-item", { op: "debug", id: "" }))
            }
        }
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
                `Chefes derrotados: ${v.expedition?.bossesDefeated ?? v.config.floor - 1} · ${v.formation?.rows.map((a) => a.name).join(", ")}`,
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
        if (v.phase === "paused") button("Continuar", toggle)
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
