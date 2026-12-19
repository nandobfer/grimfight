import type { Game } from "../../scenes/Game"
import { resolveTheme, type ArenaThemeId } from "./ArenaThemeRegistry"
import type { Court } from "./ArenaPreparationLayout"

const light: Record<ArenaThemeId, string> = {
    "dark-dungeon": "#ff9c44",
    "infernal-throne": "#ff4814",
    "frozen-cathedral": "#8adfff",
    "forgotten-forest": "#a1cf60",
    necropolis: "#70efc1",
    "celestial-temple": "#ffdc88",
    "abyssal-void": "#8967ff",
    "dragons-lair": "#ffad27",
}

/** One static extension below the room. Clip stone courses around the two landings and their connecting stair. */
export function courtyard(scene: Game, l: Court) {
    const appearance = scene.arenaDebug.appearance,
        theme = resolveTheme(appearance)
    const { left, right, bottom, side, unit, w, h, wing, offers, guests } = l
    const key = "courtyard-floor"
    const texture = scene.textures.createCanvas(key, Math.ceil(w), Math.ceil(h))
    if (!texture) throw Error("Unable to allocate courtyard")
    const ctx = texture.context,
        atlas = scene.textures.get(theme.id),
        image = atlas.getSourceImage() as HTMLImageElement
    function draw(name: string, x: number, y: number, width: number, height: number) {
        const f = atlas.get(name)
        ctx.drawImage(image, f.cutX, f.cutY, f.cutWidth, f.cutHeight, x, y, width, height)
    }
    const x0 = side ? left - wing : guests[0].x - 4,
        x1 = w - x0,
        y0 = side ? offers[0].y - 68 : bottom - 14,
        y1 = bottom + l.yard
    const r = 22 * unit
    ctx.save()
    ctx.beginPath()
    for (const [x, dx] of [
        [x0, 1],
        [x1, -1],
    ]) {
        const inner = side ? left : w / 2,
            span = inner - x0
        ctx.moveTo(x, y0 + 2 * r)
        for (const [a, b] of [
            [r, 2 * r],
            [r, r],
            [2 * r, r],
            [2 * r, 0],
            [span, 0],
            [span, y1 - y0],
            [2 * r, y1 - y0],
            [2 * r, y1 - y0 - r],
            [r, y1 - y0 - r],
            [r, y1 - y0 - 2 * r],
            [0, y1 - y0 - 2 * r],
        ])
            ctx.lineTo(x + dx * a, y0 + b)
        ctx.closePath()
    }
    if (side) ctx.rect(left, bottom - 10, right - left, y1 - bottom + 9)
    ctx.clip("nonzero")
    const tile = Math.max(1, Math.round(65 * unit))
    for (let i = 0, y = Math.floor(y0); y < y1; i++, y += tile) {
        for (let j = 0, x = Math.floor(x0) - ((i % 2) * tile) / 2; x < x1; j++, x += tile) {
            const v = (appearance.seed + i * 17 + j * 31) >>> 0
            draw("stone" + (v % theme.stones), x, y, tile + 1, tile + 1)
            if (v % 3 === 0) draw("wear", x, y, tile, tile)
            if (v % 5 === 0) draw("crack" + (v % 4), x, y, tile, tile)
        }
    }
    ctx.fillStyle = "#0a06144d"
    ctx.fillRect(0, 0, w, h)
    for (const door of [l.shop, l.tavern]) {
        const x = door.x + (side ? Math.sign(door.x - w / 2) * wing * 0.48 : 0)
        const y = side ? door.y - 40 : bottom + 85
        const glow = ctx.createRadialGradient(x, y, 0, x, y, 220 * unit)
        glow.addColorStop(0, light[appearance.theme] + "59")
        glow.addColorStop(1, "transparent")
        ctx.fillStyle = glow
        ctx.fillRect(0, 0, w, h)
    }
    for (let i = 0; i < 4; i++) {
        const width = (i + 7) * 17 * unit,
            y = bottom + i * 8 * unit
        draw("stone" + (i % theme.stones), w / 2 - width / 2, y, width, 9 * unit)
        ctx.fillStyle = "#000a"
        ctx.fillRect(w / 2 - width / 2, y + 6 * unit, width, 3 * unit)
    }
    // Frame only the outer perimeter: the landings share one uninterrupted floor.
    for (const [x, dx] of [
        [x0, 1],
        [x1, -1],
    ]) {
        ctx.save()
        ctx.translate(x, y0)
        ctx.scale(dx, 1)
        if (side) {
            const span = (wing - 2 * r) / 5
            for (let k = 0; k < 5; k++) draw("n" + (k % 4), 2 * r + k * span, 0, span + 1, r * 1.25)
            if (theme.column) draw(theme.column, 2 * r, 0, r * 1.7, r * 2.7)
            for (let k = 0; k < 3; k++) draw("stone" + k, wing - 14 - k * 7, bottom - y0 - 78 + k * 6, 8, 72 - k * 4)
        }
        const count = Math.ceil((y1 - y0 - 4 * r) / tile)
        const dy = (y1 - y0 - 4 * r) / count
        for (let k = 0; k < count; k++) draw(dx > 0 ? "w" + (k % 4) : "e" + (k % 4), 0, 2 * r + k * dy, r * 0.65, dy + 1)
        ctx.restore()
    }
    const fade = ctx.createLinearGradient(0, y1 - 24, 0, y1)
    fade.addColorStop(0, "transparent")
    fade.addColorStop(1, "#020108ee")
    ctx.fillStyle = fade
    ctx.fillRect(x0, y1 - 24, x1 - x0, 24)
    ctx.restore()
    texture.refresh()
    const floor = scene.add
        .image(l.origin.x, l.origin.y, key)
        .setOrigin(0)
        .setScale(1 / l.zoom)
        .setDepth(-3)
    const decor = scene.add
        .container(l.origin.x, l.origin.y)
        .setScale(1 / l.zoom)
        .setDepth(-1)
    const inset = side ? wing * 0.49 : 64 * unit
    for (const [i, x] of [x0 + inset, x1 - inset].entries()) {
        const y = side ? y0 + 54 * unit : bottom + 54
        decor.add(new Phaser.GameObjects.Image(scene, x, y, "courtyard", 16 + i).setOrigin(0.5, 0.9).setScale(0.33 * unit))
    }
    return () => {
        decor.destroy()
        floor.destroy()
        scene.textures?.remove(key)
    }
}
