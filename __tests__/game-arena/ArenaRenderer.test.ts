import { expect, it, vi } from "vitest"
import type { Game } from "../../src/game/scenes/Game"
import { compose } from "../../src/game/systems/Arena/ArenaComposition"
import { ArenaGeometry } from "../../src/game/systems/Arena/ArenaGeometry"
import { arenas } from "../../src/game/systems/Arena/ArenaPresets"
import { renderArena } from "../../src/game/systems/Arena/ArenaRenderer"
import { themes } from "../../src/game/systems/Arena/ArenaThemeRegistry"

it.each(arenas)("draws only floor shade and thematic glows on $cols columns", (definition) => {
    const a = new ArenaGeometry(definition)
    for (const { id: theme } of themes)
        for (const seed of [0, 42]) {
            const plan = compose(a, { theme, seed })
            const centers: number[][] = []
            const colors: string[] = []
            const context = {
                fillRect: vi.fn(),
                drawImage: vi.fn(),
                createRadialGradient(x: number, y: number) {
                    centers.push([x, y])
                    return { addColorStop(offset: number, color: string) { if (offset === 0) colors.push(color) } }
                },
            }
            const texture = { context, refresh: vi.fn() }
            const image = { setDisplaySize: vi.fn().mockReturnThis(), setDepth: vi.fn().mockReturnThis(), setPipeline: vi.fn().mockReturnThis() }
            const createCanvas = vi.fn((_key: string, _w: number, _h: number) => texture)
            const scene = {
                textures: { createCanvas, get: () => ({ getSourceImage: () => ({}), get: () => ({}) }) },
                add: { image: () => image },
            } as unknown as Game
            expect(renderArena(scene, a, "room", plan)).toBe(image)
            const [, w, h] = createCanvas.mock.calls[0]
            const lava = plan.effects.filter((p) => p.frame === plan.theme.river)
            expect(colors.slice(1)).toEqual(lava.map(() => plan.theme.riverGlow ?? '#ff290029'))
            expect(centers).toEqual([
                [w / 2, h / 2],
                ...lava.map((p) => [
                    Math.round(((p.x + p.w / 2 - plan.anchors.left) * w) / a.width),
                    Math.round(((p.y + p.h / 2 - plan.anchors.top) * h) / a.height),
                ]),
            ])
            expect(texture.refresh).toHaveBeenCalledOnce()
            expect(image.setPipeline).toHaveBeenCalledWith("Light2D")
        }
})
