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

const changes = ["characters-change", "gold-change", "character-store", "character-bench"]
export class PreparationHud {
    readonly root: Phaser.GameObjects.Container
    private fixtures: Phaser.GameObjects.Container
    private drag: PreparationDragController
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
    private hovered?: Zone
    layout!: Court
    get motion() {
        return this.recruits?.moving || this.guests?.moving
    }
    constructor(
        private scene: Game,
        private reframe: () => void,
    ) {
        this.root = scene.add.container().setDepth(15000)
        this.fixtures = new Phaser.GameObjects.Container(scene)
        this.glow = new Phaser.GameObjects.Graphics(scene)
        this.drag = new PreparationDragController(scene, this)
        this.store = new StoreDrawerVisibility(EventBus, this.transition)
        this.unsubscribe = this.store.subscribe()
        EventBus.on("toggle-bench", this.toggle)
        EventBus.on("select-char", this.select)
        for (const type of changes) EventBus.on(type, this.refresh)
        scene.scale.on("resize", this.resize)
        scene.events.on("pause", this.cancel)
        this.resize()
    }
    private clear() {
        this.cancel()
        this.floor?.()
        this.floor = undefined
        this.guests?.dispose()
        this.recruits?.dispose()
        this.guests = this.recruits = undefined
        this.fixtures.removeAll(true)
        this.root.removeAll(false)
        this.flag = this.bell = undefined
        this.zones = []
        this.hovered = undefined
        for (const sprite of this.returns) {
            this.scene.tweens.killTweensOf(sprite)
            sprite.destroy()
        }
        this.returns.clear()
    }
    resize = () => {
        if (this.scene.preparation && this.scene.state === "idle") {
            this.scene.cancelPendingDrags()
            this.scene.cancelItemDrags()
        }
        this.clear()
        const { width, height } = this.scene.scale
        const l = (this.layout = preparationLayout(width, height, this.scene.arena))
        this.root.setPosition(l.origin.x, l.origin.y).setScale(1 / l.zoom)
        if (this.scene.state === "idle") {
            this.floor = courtyard(this.scene, l)
            this.root.add(this.glow)
            this.recruits = new CourtyardGroup(this.scene, this.root, "store", l.shop, this.refresh)
            this.guests = new CourtyardGroup(this.scene, this.root, "bench", l.tavern, this.refresh)
            this.root.add(this.fixtures)
        }
        if (this.scene.preparation) this.reframe()
        this.refresh()
        this.update()
    }
    private toggle = () => {
        if (!this.scene.canPrepare()) return
        this.cancel()
        this.bench = !this.bench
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
    cancel = () => this.drag.cancel()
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
        const { offers, guests } = this.layout
        if (this.bench && guests.some((r) => inside(r, x, y))) return "bench"
        if (this.store.isOpen && offers.some((r) => inside(r, x, y))) return this.recruits?.moving ? "block" : "store"
        return undefined
    }
    indicate(source?: "store" | "bench") {
        this.glow.clear()
        if (!source || !(source === "store" ? this.bench : this.store.isOpen)) return
        this.glow.fillStyle(source === "store" ? 0x64dfbd : 0xffca50, 0.23)
        for (const r of source === "store" ? this.layout.guests : this.layout.offers)
            this.glow.fillEllipse(center(r).x, r.y + r.h - 29, r.w * 0.88, 20)
    }
    controlCenter(key: "fight" | "reroll") {
        const { x, y } = center(this.layout[key])
        return [x, y]
    }
    startCopy(e: PointerEvent, target: Element, dto: CharacterDto, tapOnly: boolean) {
        const { w, h } = this.layout
        this.drag.start(e, { rect: { x: 0, y: 0, w, h }, source: "bench", dto, tapOnly, tap: () => this.inspect("bench", dto) }, target)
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
        if (this.hovered?.figure?.active) this.hovered.figure.clearTint()
        this.hovered = undefined
        const l = this.layout
        const offers: Place[] = this.store.isOpen
            ? team.store.items.map(({ character: dto, sold, cost }, i) => {
                  const match = !sold && team.bench.wouldLevelUp(dto.name, dto.level, dto.id).wouldLevelUp
                  const owned = team.bench.characters.some((u) => u.name === dto.name) || team.getChildren().some((u) => u.name === dto.name)
                  return {
                      key: dto.id + (sold ? ":sold" : ""),
                      rect: l.offers[i],
                      dto,
                      sold,
                      match,
                      owned,
                      poor: cost > s.playerGold,
                      sub: `${cost}${match ? " ↑" : ""}`,
                      tap: () => this.inspect("store", dto),
                  }
              })
            : []
        this.recruits.sync(offers, this.zones)
        const all = groupsOf(team.bench.characters, this.selected)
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
            inscription(this.fixtures, x, y + l.reroll.h * 0.24, Math.min(15, l.reroll.w * 0.155))
                .setText("Atualizar loja")
                .setColor("#ffeac0")
            inscription(this.fixtures, x + 8, y + l.reroll.h * 0.42, 14)
                .setText(String(PAID_REROLL_COST))
                .setColor(disabled ? "#ff846a" : "#ffde64")
            this.fixtures.add(new Phaser.GameObjects.Image(s, x - 8, y + l.reroll.h * 0.42, "goldcoin").setDisplaySize(14, 14))
        }
        if (this.bench) {
            const first = l.guests[0],
                last = l.guests[l.count - 1]
            this.zones.push({
                rect: { x: first.x, y: first.y - 4, w: last.x + last.w - first.x, h: last.y + last.h - first.y + 12 },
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
        this.scene.scale.off("resize", this.resize)
        EventBus.off("toggle-bench", this.toggle)
        EventBus.off("select-char", this.select)
        for (const type of changes) EventBus.off(type, this.refresh)
        this.glow.destroy()
        this.fixtures.destroy()
        this.root.destroy()
    }
}
