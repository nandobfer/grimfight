import { goldCoin } from "../GoldCoinVisual"
import type { Game, GameState } from "../../scenes/Game"
import { EventBus } from "../../tools/EventBus"
import { groupsOf, type CharacterSelection } from "../../creature/character/CharacterSelection"
import type { CharacterDto } from "../../creature/character/Character"
import { PAID_REROLL_COST } from "../../creature/character/StoreReroll"
import type { PreparationCharacterSprite } from "./PreparationCharacterSprite"
import { PreparationDragController, type Zone } from "./PreparationDragController"
import { StoreDrawerVisibility } from "./storeDrawerVisibility"
import { isStoreRerollDisabled, shouldShowStoreReroll } from "./storeRerollButton"
import { preparationLayout, center, inside, type Court, type Rect } from "../../systems/Arena/ArenaPreparationLayout"
import { courtyard } from "../../systems/Arena/ArenaPreparationComposition"
import { CourtyardGroup, inscription, type Place } from "./CourtyardGroup"
import { offerHighlight } from './StoreOfferHighlight'
import { StorePurchaseAnimation } from './StorePurchaseAnimation'

const changes = ["characters-change", "gold-change", "character-store", "character-bench"]
export type PreparationTarget = "store" | "bench" | "block" | undefined
export class PreparationHud {
    readonly root: Phaser.GameObjects.Container
    private fixtures: Phaser.GameObjects.Container
    private drag: PreparationDragController
    readonly purchase: StorePurchaseAnimation
    private store: StoreDrawerVisibility
    private unsubscribe: () => void
    private zones: Zone[] = []
    private selected = new Map<string, string>()
    private openGroup?: string
    private bench = true
    private offset = 0
    private dirty = true
    private locked = false
    private disposed = false
    private floor?: () => void
    private recruits?: CourtyardGroup
    private guests?: CourtyardGroup
    private flag?: Phaser.GameObjects.Image
    private bell?: Phaser.GameObjects.Image
    private ringAt = -Infinity
    private glow: Phaser.GameObjects.Graphics
    private reserveHint?: Phaser.GameObjects.Text
    private hovered?: Zone
    layout!: Court
    get motion() {
        return this.recruits?.moving || this.guests?.moving || this.purchase.active
    }
    constructor(
        private scene: Game,
        private reframe: () => void,
    ) {
        this.root = scene.add.container().setDepth(15000)
        this.fixtures = new Phaser.GameObjects.Container(scene)
        this.glow = new Phaser.GameObjects.Graphics(scene)
        this.purchase = new StorePurchaseAnimation(scene, this)
        this.drag = new PreparationDragController(scene, this)
        scene.audioDirector?.warmPanel?.(["buy", "buyBoard", "buyBench", "landHero", "landWood", "refreshOffers", "refused"])
        this.store = new StoreDrawerVisibility(EventBus, this.transition, true, open => {
            scene.audioDirector?.play(open ? "shopOpen" : "shopClose")
            if (open) scene.audioDirector?.warmPanel?.(["buyBoard", "buyBench", "sell", "refreshOffers"])
        })
        this.unsubscribe = this.store.subscribe()
        EventBus.on("toggle-bench", this.toggle)
        EventBus.on("select-char", this.select)
        for (const type of changes) EventBus.on(type, this.refresh)
        scene.scale.on("resize", this.onScale)
        scene.events.on("pause", this.cancel)
        this.resize()
    }
    private clear(keepGroups = false) {
        this.cancel()
        this.floor?.()
        this.floor = undefined
        if (!keepGroups) {
            this.guests?.dispose()
            this.recruits?.dispose()
            this.guests = this.recruits = undefined
            this.root.removeAll(false)
        }
        this.fixtures.removeAll(true)
        if (this.glow.active) this.glow.clear()
        this.flag = this.bell = undefined
        this.zones = []
        this.hovered?.figure?.clearTint()
        this.hovered = undefined
        for (const sprite of this.returns) {
            this.scene.tweens.killTweensOf(sprite)
            sprite.destroy()
        }
        this.returns.clear()
    }
    // DOM bounds can change without changing the projected arena. Theme and
    // phase changes explicitly call resize even at the same resolution.
    private onScale = () => {
        const { width, height } = this.scene.scale
        if (this.layout?.w === Math.round(width) && this.layout.h === Math.round(height)) return
        this.resize()
    }
    resize = () => {
        const width = Math.round(this.scene.scale.width),
            height = Math.round(this.scene.scale.height)
        if (!(width > 0 && height > 0)) return
        if (this.scene.preparation && this.scene.state === "idle") {
            this.scene.cancelPendingDrags()
            this.scene.cancelItemDrags()
        }
        this.clear(this.scene.state === "idle" && !!this.recruits)
        const l = (this.layout = preparationLayout(width, height, this.scene.arena))
        this.root.setPosition(l.origin.x, l.origin.y).setScale(1 / l.zoom)
        if (this.scene.state === "idle") {
            this.floor = courtyard(this.scene, l)
            if (this.recruits && this.guests) {
                this.recruits.reflow(l.shop)
                this.guests.reflow(l.tavern)
            } else {
                this.root.add(this.glow)
                this.recruits = new CourtyardGroup(this.scene, this.root, "store", l.shop, this.refresh)
                this.guests = new CourtyardGroup(this.scene, this.root, "bench", l.tavern, this.refresh)
                this.root.add(this.fixtures)
            }
        }
        if (this.scene.preparation) this.reframe()
        this.refresh()
        this.update()
    }
    private toggle = () => {
        if (!this.scene.canPrepare()) return
        this.cancel()
        this.bench = !this.bench
        this.scene.audioDirector?.play(this.bench ? "tavernOpen" : "tavernClose")
        if (this.bench) this.scene.audioDirector?.warmPanel?.(["deploy", "reserve", "sell"])
        this.offset = 0
        this.refresh()
        this.update()
    }
    private transition = () => {
        this.cancel()
        this.refresh()
        this.update()
    }
    phase(state: GameState) {
        this.bench = state === "idle"
        this.offset = 0
        EventBus.emit("select-char", null)
        this.resize()
    }
    cancel = () => {
        this.purchase.cancel()
        this.drag.cancel()
    }
    refresh = () => {
        this.drag.validate()
        this.dirty = true
    }
    private select = (s: CharacterSelection) => {
        this.openGroup = undefined
        if (s?.source === "bench") {
            const dto = this.scene.playerTeam.bench.getCharacter(s.characterId)
            if (dto) {
                this.openGroup = dto.name
                this.selected.set(dto.name, dto.id)
                this.refresh()
            }
        }
    }
    page(direction: number) {
        if (!direction || this.guests?.moving || !this.scene.canPrepare()) return
        this.offset = Math.max(0, this.offset + direction * this.layout.count)
        this.refresh()
    }
    private blocked(x: number, y: number) {
        const p = this.scene.camera.getWorldPoint(x, y)
        return this.scene.inventoryBag?.blocksPoint(p.x, p.y)
    }
    hit(x: number, y: number) {
        if (this.blocked(x, y)) return
        return this.zones.find((z) => inside(z.rect, x, y))
    }
    hover(x: number, y: number) {
        const z = this.hit(x, y)
        if (this.hovered === z) return
        this.hovered?.details?.highlight('idle')
        z?.details?.highlight('hover')
        if (this.hovered?.figure?.active) this.hovered.figure.clearTint()
        this.hovered = z
        z?.figure?.setTint(0xffdc98)
        this.scene.game.canvas.style.cursor = z && !z.disabled ? "pointer" : ""
    }
    panelAt(x: number, y: number) {
        if (this.scene.state !== "idle") return
        if (this.blocked(x, y)) return "block"
        const z = this.zones.find((z) => inside(z.rect, x, y))
        if (z && !z.dto && !z.scroll) return "block"
        const { market, reserve } = this.layout
        if (this.bench && inside(reserve, x, y)) return "bench"
        if (this.store.isOpen && inside(market, x, y)) return this.recruits?.moving ? "block" : "store"
        return undefined
    }
    targetAt(x: number, y: number): PreparationTarget {
        const { w, h } = this.layout
        if (x < 0 || y < 0 || x >= w || y >= h || !this.scene.canPrepare() || this.scene.game.isPaused) return "block"
        const canvas = this.scene.game.canvas,
            bounds = canvas.getBoundingClientRect()
        if (document.elementFromPoint(bounds.left + (x * bounds.width) / w, bounds.top + (y * bounds.height) / h) !== canvas) return "block"
        const panel = this.panelAt(x, y)
        if (panel === "block") return panel
        const world = this.scene.camera.getWorldPoint(x, y)
        if (this.scene.shopkeeper.getBounds().contains(world.x, world.y)) return "store"
        if (this.scene.tavern.getBounds().contains(world.x, world.y)) return "bench"
        return panel
    }
    indicate(source?: "store" | "bench" | "board", over?: PreparationTarget) {
        this.glow.clear()
        if (!source) return
        if (source === "store" && over === "bench") {
            const { tavern, zoom } = this.layout
            this.glow.lineStyle(2, 0x94ffda, 0.9).strokeCircle(tavern.x, tavern.y, 32 * zoom)
        }
        if (source !== "bench" && this.bench) {
            this.glow.fillStyle(0x64dfbd, over === "bench" ? 0.55 : 0.23)
            for (const r of this.layout.guests) this.glow.fillEllipse(center(r).x, r.foot, r.shadow * 0.88, 10)
        }
        if (source !== "store" && this.store.isOpen && !this.recruits?.moving) {
            const r = this.layout.market
            this.glow.fillStyle(0xffca50, over === "store" ? 0.24 : 0.1).fillRoundedRect(r.x, r.y, r.w, r.h, 10)
        }
    }
    showReserveHint(figure?: PreparationCharacterSprite, message="Vai para a taverna") {
        if (!figure) {
            this.reserveHint?.destroy()
            this.reserveHint = undefined
            return
        }
        if (!this.reserveHint) {
            this.reserveHint = this.scene.add.text(0, 0, message, {
                fontFamily: "Georgia, serif", fontSize: "15px", fontStyle: "bold", color: "#94ffda",
                backgroundColor: "#102521", padding: { x: 8, y: 4 },
            }).setOrigin(0.5, 1)
            this.root.add(this.reserveHint)
        }
        const label = this.reserveHint
        label.setText(message)
        const margin = label.width / 2 + 4
        const above = figure.y - 64 * figure.scaleY - 4
        const bottom = above >= label.height + 2 ? above : Math.min(this.layout.h - 2, figure.y + 56 + label.height)
        label.setPosition(Math.max(margin, Math.min(this.layout.w - margin, figure.x)), bottom)
    }
    controlCenter(key: "fight" | "reroll") {
        const { x, y } = center(this.layout[key])
        return [x, y]
    }
    startCopy(e: PointerEvent, target: Element, dto: CharacterDto, tapOnly: boolean) {
        this.drag.start(e, { source: "bench", dto, tapOnly, tap: () => this.inspect("bench", dto) }, target)
    }
    private inspect(source: "store" | "bench", dto: CharacterDto) {
        EventBus.emit("select-char", source === "store" ? { source, offerId: dto.id } : { source, characterId: dto.id })
    }
    private returns = new Set<PreparationCharacterSprite>()
    returnFigure(figure: PreparationCharacterSprite, point: { x: number; y: number }) {
        if (this.disposed) {
            figure.destroy()
            return
        }
        this.returns.add(figure)
        this.scene.tweens.add({
            targets: figure,
            ...point,
            alpha: 0,
            duration: 155,
            onComplete: () => {
                this.returns.delete(figure)
                figure.destroy()
            },
        })
    }
    update() {
        if (this.disposed || !this.recruits || !this.guests) return
        const s = this.scene,
            team = s.playerTeam,
            t = s.time.now
        const locked = !s.canPrepare() || team.getChildren().some((u) => u.merging)
        if (this.flag) this.flag.setFrame(locked ? 0 : Math.floor(t / (this.hovered?.plate === this.flag ? 60 : 155)) % 8)
        if (this.bell)
            this.bell.setFrame(8 + (t - this.ringAt < 540 ? Math.floor((t - this.ringAt) / 68) : this.hovered?.plate === this.bell ? 1 : 0))
        if (!this.dirty && locked === this.locked) return
        this.dirty = false
        this.locked = locked
        this.zones = []
        this.hovered?.details?.highlight('idle')
        if (this.hovered?.figure?.active) this.hovered.figure.clearTint()
        this.hovered = undefined
        const l = this.layout
        const offers: Place[] = this.store.isOpen
            ? team.store.items.map(({ character: dto, sold, cost }, i) => {
                  const match = !sold && team.bench.wouldLevelUp(dto.name, dto.level, dto.id).wouldLevelUp
                  const highlight = offerHighlight(dto.name, sold, match, team.getChildren(), team.bench.characters)
                  return {
                      key: dto.id + (sold ? ":sold" : ""),
                      rect: l.offers[i],
                      dto,
                      sold,
                      highlight,
                      poor: cost > s.playerGold,
                      sub: `${cost}${highlight === 'merge' ? " ↑" : ""}`,
                      details: { rect: l.details[i], tap: () => this.inspect('store', dto) },
                      tap: () => {
                          // receivePurchase replaces this array; retain the displayed groups until arrival.
                          const previousReserve = team.bench.characters
                          const result = team.store.buyAutomatic(dto.id, i)
                          const figure = this.zones.find(z=>z.offerIndex===i && z.figure)?.figure
                          this.purchase.play(i, dto.name, result, figure, previousReserve)
                          this.update()
                      },
                  }
              })
            : []
        this.recruits.sync(offers, this.zones)
        const all = groupsOf(this.purchase.previousReserve ?? team.bench.characters, this.selected)
        this.offset = Math.min(this.offset, Math.max(0, (Math.ceil(all.length / l.count) - 1) * l.count))
        const groups = this.bench ? all.slice(this.offset, this.offset + l.count) : []
        this.guests.sync(
            groups.map(({ current: dto, list }, i) => ({
                key: dto.name,
                dto,
                rect: l.guests[i],
                sub: `×${list.length} · ▲${list[0].level}`,
                tap: () => this.inspect("bench", this.openGroup === dto.name ? dto : list[0]),
            })),
            this.zones,
        )
        this.fixtures.removeAll(true)
        this.flag = this.object(l.fight, 0, () => this.scene.requestStartRound(), locked)
        this.flag.setScale(this.flag.scaleX, this.flag.scaleY * (locked ? 0.73 : 1))
        inscription(this.fixtures, center(l.fight).x, l.fight.y + l.fight.h * 0.69, Math.min(22, l.fight.h * 0.2))
            .setText("Lutar")
            .setColor("#fff2bf")
        this.bell = undefined
        if (shouldShowStoreReroll(s.state, this.store.isOpen)) {
            const disabled = !!this.recruits.moving || !s.canPrepare() || isStoreRerollDisabled(s.state, s.playerGold)
            this.bell = this.object(
                l.reroll,
                8,
                () => {
                    if (!this.store.isOpen || this.recruits?.moving || !s.canPrepare() || isStoreRerollDisabled(s.state, s.playerGold)) return
                    this.ringAt = s.time.now
                    s.shopkeeper.greet()
                    team.store.shuffle(false)
                    this.update()
                },
                disabled,
            )
            const { x, y } = center(l.reroll)
            inscription(this.fixtures, x, y + Math.min(l.reroll.h * 0.24, l.reroll.h * 0.42 - 15), Math.min(15, l.reroll.w * 0.155))
                .setText("Atualizar loja")
                .setColor("#ffeac0")
            inscription(this.fixtures, x + 8, y + l.reroll.h * 0.42, 14)
                .setText(String(PAID_REROLL_COST))
                .setColor(disabled ? "#ff846a" : "#ffde64")
            this.fixtures.add(goldCoin(s, x - 8, y + l.reroll.h * 0.42).setDisplaySize(14, 14))
        }
        if (this.bench) {
            this.zones.push({
                rect: l.reserve,
                scroll: true,
                tap: () => {},
            })
            if (all.length > l.count)
                l.signs.forEach((rect, i) =>
                    this.object(rect, 18, () => this.page(i ? 1 : -1), i ? this.offset + l.count >= all.length : !this.offset).setFlipX(!!i),
                )
        }
        const total = team.bench.characters.length
        if (!total || !this.bench || all.length > l.count)
            inscription(this.fixtures, l.tavern.x, l.tavern.y + 34 * l.zoom, 12)
                .setText(total ? `×${total}` : "Vazia")
                .setColor("#ffdda1")
    }
    private object(rect: Rect, frame: number, tap: () => void, disabled: boolean) {
        const { x, y } = center(rect)
        const plate = new Phaser.GameObjects.Image(this.scene, x, y, "courtyard", frame)
            .setDisplaySize(Math.min(rect.w, rect.h * 0.9), rect.h)
            .setAlpha(disabled ? 0.52 : 1)
        this.fixtures.add(plate)
        this.zones.push({ rect, plate, tap, disabled })
        return plate
    }
    dispose() {
        if (this.disposed) return
        this.disposed = true
        this.drag.dispose()
        this.clear()
        this.unsubscribe()
        this.scene.events.off("pause", this.cancel)
        this.scene.scale.off("resize", this.onScale)
        EventBus.off("toggle-bench", this.toggle)
        EventBus.off("select-char", this.select)
        for (const type of changes) EventBus.off(type, this.refresh)
        this.glow.destroy()
        this.fixtures.destroy()
        this.root.destroy()
    }
}
