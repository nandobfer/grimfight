import type { Game, GameState } from "../../scenes/Game"
import { EventBus } from "../../tools/EventBus"
import { colorFromLevel, convertColorToString } from "../../tools/RarityColors"
import { groupsOf, type CharacterSelection } from "../../creature/character/CharacterSelection"
import type { CharacterDto } from "../../creature/character/Character"
import { PAID_REROLL_COST } from "../../creature/character/StoreReroll"
import { PreparationCharacterSprite } from "./PreparationCharacterSprite"
import { PreparationDragController, type Zone } from "./PreparationDragController"
import { preparationLayout, counterParts, inside, type Rect } from "./PreparationLayout"
import { StoreDrawerVisibility } from "./storeDrawerVisibility"
import { isStoreRerollDisabled, shouldShowStoreReroll } from "./storeRerollButton"

const changes = ["characters-change", "gold-change", "character-store", "character-bench"]
export class PreparationHud {
    readonly root: Phaser.GameObjects.Container
    private surface: Phaser.GameObjects.Container
    private camera: Phaser.Cameras.Scene2D.Camera
    private drag: PreparationDragController
    private store: StoreDrawerVisibility
    private unsubscribe: () => void
    private zones: Zone[] = []
    private selected = new Map<string, string>()
    private openGroup?: string
    private bench = false
    private offset = 0
    private dirty = true
    private locked = false
    private disposed = false
    private motion?: Phaser.Tweens.Tween
    private pulse?: Phaser.Tweens.Tween
    private counter?: Phaser.GameObjects.Container
    layout: ReturnType<typeof preparationLayout>

    constructor(
        private scene: Game,
        private reframe: () => void,
    ) {
        this.camera = scene.cameras.add()
        this.camera.inputEnabled = false
        this.camera.ignore(scene.children.list)
        this.root = scene.add.container()
        this.root.cameraFilter = scene.camera.id
        this.surface = new Phaser.GameObjects.Container(scene)
        this.root.add(this.surface)
        scene.events.on("addedtoscene", this.ignoreWorld)
        this.drag = new PreparationDragController(scene, this)
        this.store = new StoreDrawerVisibility(EventBus, this.transition)
        this.unsubscribe = this.store.subscribe()
        EventBus.on("toggle-bench", this.toggle)
        EventBus.on("select-char", this.select)
        for (const type of changes) EventBus.on(type, this.refresh)
        scene.scale.on("resize", this.resize)
        scene.events.on("pause", this.cancel)
        this.layout = this.measure()
        this.update()
    }
    private ignoreWorld = (obj: Phaser.GameObjects.GameObject) => {
        if (obj !== this.root && !obj.parentContainer) obj.cameraFilter |= this.camera.id
    }
    private measure() {
        const { width, height } = this.scene.scale
        return preparationLayout(width, height, this.store.isOpen, this.bench, this.scene.state === "idle", this.scene.arena)
    }
    private resize = () => {
        this.motion?.stop()
        this.motion = undefined
        this.cancel()
        this.layout = this.measure()
        this.refresh()
        this.reframe()
    }
    private toggle = () => {
        if (this.scene.canPrepare()) {
            this.bench = !this.bench
            EventBus.emit("roster-open", this.bench)
            this.offset = 0
            this.resize()
        }
    }
    private transition = (open: boolean) => {
        this.cancel()
        this.motion?.stop()
        const slide = (counter: Phaser.GameObjects.Container, from: number, to: number, done?: () => void) => {
            counter.y = from
            this.motion = this.scene.tweens.add({
                targets: counter, y: to, duration: 165, ease: "Sine.easeOut",
                onComplete: () => {
                    this.motion = undefined
                    done?.()
                },
            })
        }
        if (!open && this.counter) {
            const reroll = this.zones.find((zone) => zone.rect === this.layout.reroll)
            if (reroll) {
                reroll.disabled = true
                reroll.plate?.setAlpha(0.55)
            }
            slide(this.counter, this.counter.y, 160, this.resize)
            return
        }
        this.resize()
        this.update()
        if (open && this.counter) slide(this.counter, 150, 0)
    }
    phase(state: GameState) {
        this.cancel()
        this.bench = false
        EventBus.emit("roster-open", false)
        EventBus.emit("select-char", null)
        this.resize()
        if (state === "fighting") this.update()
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
        if (direction) {
            this.offset = Math.max(0, this.offset + direction * this.layout.count)
            this.refresh()
        }
    }
    hit(x: number, y: number): Zone | undefined {
        const counter = this.layout.counter
        if (this.motion && counter && inside(counter, x, y)) return { rect: counter, disabled: true, tap: () => {} }
        return this.zones.find((z) => inside(z.rect, x, y))
    }
    hover(x: number, y: number) {
        const zone = this.hit(x, y)
        for (const z of this.zones) if (z.plate && !z.disabled) z.plate.setAlpha(z === zone ? 1 : 0.88)
    }
    panelAt(x: number, y: number) {
        const zone = this.hit(x, y)
        if (zone && !zone.dto && !zone.scroll) return "block"
        if (inside(this.layout.roster, x, y)) return "bench"
        if (inside(this.layout.counter, x, y)) return "store"
        return undefined
    }
    controlCenter(key: "fight" | "reroll") {
        const r = this.layout[key]
        return [r.x + r.w / 2, r.y + r.h / 2]
    }
    startCopy(e: PointerEvent, target: Element, dto: CharacterDto, tapOnly: boolean) {
        const { width: w, height: h } = this.scene.scale
        this.drag.start(e, { rect: { x: 0, y: 0, w, h }, source: "bench", dto, tapOnly, tap: () => this.inspect("bench", dto) }, target)
    }
    private inspect(source: "store" | "bench", dto: CharacterDto) {
        EventBus.emit("select-char", source === "store" ? { source, offerId: dto.id } : { source, characterId: dto.id })
    }
    returnFigure(figure: PreparationCharacterSprite, point: { x: number; y: number }) {
        if (this.disposed) {
            figure.destroy()
            return
        }
        this.scene.tweens.add({ targets: figure, ...point, alpha: 0, duration: 155, onComplete: () => figure.destroy() })
    }
    update() {
        if (this.disposed) return
        const locked = !this.scene.canPrepare() || this.scene.playerTeam.getChildren().some((u) => u.merging)
        if (this.motion) return
        if (!this.dirty && locked === this.locked) return
        this.dirty = false
        this.locked = locked
        this.zones = []
        this.pulse?.stop()
        this.surface.removeAll(true)
        this.counter = undefined
        if (this.scene.state !== "idle") return
        this.layout = this.measure()
        const { counter, roster, fight, reroll } = this.layout
        if (counter) this.drawStore(counter)
        if (roster) this.drawRoster(roster)
        const action = this.button(fight, "Lutar", () => this.scene.requestStartRound(), locked, true)
        if (!locked) this.pulse = this.scene.tweens.add({ targets: action, scaleY: action.scaleY * 1.045, duration: 1050, yoyo: true, repeat: -1 })
        if (shouldShowStoreReroll(this.scene.state, this.store.isOpen))
            this.button(
                reroll,
                "↻ Atualizar loja",
                () => {
                    if (this.store.isOpen) this.scene.playerTeam.store.shuffle(false)
                },
                !this.scene.canPrepare() || isStoreRerollDisabled(this.scene.state, this.scene.playerGold),
            )
    }
    private image(parent: Phaser.GameObjects.Container, key: string, x: number, y: number, w: number, h: number) {
        const image = new Phaser.GameObjects.Image(this.scene, x, y, key).setDisplaySize(w, h)
        parent.add(image)
        return image
    }
    private label(parent: Phaser.GameObjects.Container, text: string, x: number, y: number, size: number, max: number, color = "#ffe6ab") {
        const label = new Phaser.GameObjects.Text(this.scene, Math.round(x), Math.round(y), text, {
            fontFamily: "Georgia,serif",
            fontStyle: "bold",
            fontSize: `${size}px`,
            color,
            stroke: "#100b12",
            strokeThickness: 3,
            resolution: 2,
        }).setOrigin(0.5)
        if (label.width > max) label.setScale(max / label.width)
        parent.add(label)
        return label
    }
    private button(rect: Rect, text: string, tap: () => void, disabled: boolean, fight = false) {
        const { x, y, w, h } = rect,
            cx = x + w / 2,
            cy = y + h / 2
        const plate = this.image(this.surface, "prep-emblem", cx, cy, w, h).setAlpha(disabled ? 0.55 : 0.9)
        this.zones.push({ rect, tap, disabled, plate })
        if (fight) this.image(this.surface, "prep-blades", cx - 31, cy, 28, 28)
        else {
            this.image(this.surface, "goldcoin", cx - 9, cy + 9, 16, 16)
            this.label(this.surface, String(PAID_REROLL_COST), cx + 7, cy + 9, 14, 30, disabled ? "#ff7562" : "#ffd86b")
        }
        this.label(this.surface, text, cx + (fight ? 13 : 0), cy - (fight ? 0 : 8), fight ? 22 : 15, w - 24, disabled ? "#ab9690" : "#fff1bb")
        return plate
    }
    private platform(parent: Phaser.GameObjects.Container, r: Rect) {
        const tint: Record<string, number> = {
            "frozen-cathedral": 0xa5caff,
            "celestial-temple": 0xffecaf,
            "infernal-throne": 0xff9873,
            "forgotten-forest": 0xbee594,
        }
        const texture = this.scene.textures.get("prep-counter")
        for (const [key, from, len, left, width] of [
            ["left", 0, 26, 0, 13],
            ["middle", 26, 268, 13, r.w - 26],
            ["right", 294, 26, r.w - 13, 13],
        ] as const) {
            if (!texture.has(key)) texture.add(key, 0, from, 0, len, 112)
            parent.add(
                new Phaser.GameObjects.Image(this.scene, r.x + left, r.y, texture, key)
                    .setOrigin(0)
                    .setDisplaySize(width, r.h)
                    .setTint(tint[this.scene.arenaDebug.appearance.theme] ?? 0xffffff),
            )
        }
    }
    private figure(
        parent: Phaser.GameObjects.Container,
        dto: CharacterDto,
        rect: Rect,
        index: number,
        source: "store" | "bench",
        sub: string,
        color: string,
        owned = false,
        initial = dto,
    ) {
        const { x, y, w, h } = rect,
            cx = x + w / 2,
            foot = y + h - 42
        parent.add(new Phaser.GameObjects.Ellipse(this.scene, cx, foot, Math.min(w * 0.75, 62), 12, owned ? 0xffb139 : 0x100813, owned ? 0.65 : 0.8))
        const sprite = new PreparationCharacterSprite(this.scene, dto.name, cx, foot, Math.min(w * 1.08, (h - 39) * 1.14, 112), index)
        sprite.cameraFilter = 0
        parent.add(sprite)
        const name = dto.name[0].toUpperCase() + dto.name.slice(1)
        this.label(
            parent,
            `${name} · ${dto.level}`,
            cx,
            foot + 13,
            Math.min(17, Math.round(w * 0.18)),
            w - 3,
            convertColorToString(colorFromLevel(dto.level)),
        )
        if (source === "store") this.image(parent, "goldcoin", cx - 10, foot + 30, 15, 16)
        this.label(parent, sub, cx + (source === "store" ? 7 : 0), foot + 30, 14, w - 5, color)
        this.zones.push({ rect, dto, source, tap: () => this.inspect(source, this.openGroup === dto.name ? dto : initial) })
    }
    private drawStore(r: Rect) {
        const parent = (this.counter = new Phaser.GameObjects.Container(this.scene))
        this.surface.add(parent)
        const { x, y, w, h } = r,
            { offers, handle } = counterParts(r),
            team = this.scene.playerTeam
        this.platform(parent, { x, y: y + h - 64, w, h: 64 })
        team.store.items.forEach(({ character: dto, sold, cost }, i) => {
            const rect = offers[i]
            if (sold) {
                this.label(parent, "Vendido", rect.x + rect.w / 2, y + h - 20, 14, rect.w - 4, "#b8a396")
                return
            }
            const match = team.bench.wouldLevelUp(dto.name, dto.level, dto.id)
            const owned = team.bench.characters.some((u) => u.name === dto.name) || team.getChildren().some((u) => u.name === dto.name)
            this.figure(
                parent,
                dto,
                rect,
                i,
                "store",
                `${cost}${match.wouldLevelUp ? "  ↑" : ""}`,
                cost > this.scene.playerGold ? "#ff7467" : "#ffe077",
                owned,
            )
        })
        this.image(parent, "prep-emblem", handle.x + 20, handle.y + 20, 39, 32)
        this.label(parent, "⌄", handle.x + 20, handle.y + 16, 22, 25)
        this.zones.unshift({ rect: handle, tap: this.store.closeStore })
    }
    private drawRoster(r: Rect) {
        const { count, side } = this.layout,
            team = this.scene.playerTeam
        const groups = groupsOf(team.bench.characters, this.selected)
        this.offset = Math.min(this.offset, Math.max(0, (Math.ceil(groups.length / count) - 1) * count))
        const steps = side ? Math.min(count, Math.max(1, groups.length)) : 1
        const height = side ? Math.min(r.h, steps * 125 + (groups.length > count ? 58 : 26)) : r.h
        const { x, y, w, h } = (r = { ...r, y: r.y + r.h - height, h: height })
        this.layout.roster = r
        for (let i = 0; i < steps; i++) this.platform(this.surface, { x, y: y + (height * i) / steps, w, h: height / steps })
        this.label(this.surface, `Taverna · ${team.countActive()}/${this.scene.max_characters_in_board}`, x + w / 2, y + 13, 15, w - 12)
        const nav = groups.length > count
        if (!groups.length) this.label(this.surface, "Reserva vazia", x + w / 2, y + height / 2 + 8, 15, w - 12)
        if (nav)
            for (const d of [-1, 1]) {
                const rect = { x: d === 1 ? x + w - 34 : x, y: side ? y + h - 32 : y + h / 2 - 10, w: 34, h: 32 }
                this.label(this.surface, d === 1 ? "▶" : "◀", rect.x + 17, rect.y + 16, 18, 28)
                this.zones.push({ rect, tap: () => this.page(d) })
            }
        const step = side ? (height - (nav ? 58 : 26)) / steps : (w - 64) / count
        groups.slice(this.offset, this.offset + count).forEach(({ current, list }, i) => {
            const rect = side ? { x: x + 13, y: y + 23 + i * step, w: w - 26, h: step } : { x: x + 32 + i * step, y: y + 20, w: step, h: h - 21 }
            this.figure(this.surface, current, rect, i, "bench", `×${list.length} · ▲${list[0].level}`, "#ffe5b1", false, list[0])
        })
        this.zones.push({ rect: r, scroll: true, tap: () => {} })
    }
    dispose() {
        if (this.disposed) return
        this.disposed = true
        EventBus.emit("roster-open", false)
        this.drag.dispose()
        this.unsubscribe()
        this.pulse?.stop()
        this.motion?.stop()
        this.scene.events.off("addedtoscene", this.ignoreWorld)
        this.scene.events.off("pause", this.cancel)
        this.scene.scale.off("resize", this.resize)
        EventBus.off("toggle-bench", this.toggle)
        EventBus.off("select-char", this.select)
        for (const type of changes) EventBus.off(type, this.refresh)
        for (const obj of this.root.list ?? []) this.scene.tweens.killTweensOf(obj)
        this.root.destroy()
        this.scene.cameras?.remove(this.camera)
    }
}
