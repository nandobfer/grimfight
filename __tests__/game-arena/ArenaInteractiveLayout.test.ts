import { it, expect } from "vitest"
import { arenas } from "../../src/game/systems/Arena/ArenaPresets"
import { ArenaGeometry } from "../../src/game/systems/Arena/ArenaGeometry"
import { frameArena } from "../../src/game/systems/Arena/ArenaProjection"
import { compose } from "../../src/game/systems/Arena/ArenaComposition"
import { themes } from "../../src/game/systems/Arena/ArenaThemeRegistry"
import { roles } from "../../src/game/systems/Arena/ArenaInteractives"

for (const { id: theme } of themes)
    it.each(arenas)(`${theme}: all interactive corners visible on $cols columns`, (definition) => {
        const area = new ArenaGeometry(definition)
        const plan = compose(area, { theme, seed: 42 })
        for (const available of [768, 680, 638]) {
            const camera = {
                height: 768,
                width: 768,
                zoom: 1,
                x: 0,
                y: 0,
                setZoom(z: number) {
                    this.zoom = z
                    return this
                },
                centerOn(x: number, y: number) {
                    this.x = x
                    this.y = y
                },
            }
            frameArena(camera as unknown as Phaser.Cameras.Scene2D.Camera, area, available)
            for (const role of roles) {
                const p = plan.pieces.find((p) => p.frame === plan.theme.interactives[role].base)!
                const left = (p.x - camera.x) * camera.zoom + camera.width / 2
                const top = (p.y - camera.y) * camera.zoom + camera.height / 2
                expect(left).toBeGreaterThan(0)
                expect(top).toBeGreaterThan(0)
                expect(left + p.w * camera.zoom).toBeLessThan(camera.width)
                expect(top + p.h * camera.zoom).toBeLessThan(available)
            }
        }
    })
