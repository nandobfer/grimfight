import { vi } from "vitest"
const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("./phaserRuntimeStub")
    return Object.assign(globalThis, { Phaser: createPhaserRuntimeStub() }).Phaser
})
vi.mock(
    "phaser",
    () =>
        new Proxy(
            { __esModule: true },
            {
                get: (target, key) => (key === "default" ? runtime : key in target ? Reflect.get(target, key) : runtime[key]),
                has: () => true,
            },
        ),
)
import { EventEmitter } from "node:events"
import { createCombatArena } from "./combatArena"
import { Rokmora } from "../../src/game/creature/classes/Rokmora"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import { ROKMORA_ARCHER_STAR_DELAY_MS } from "../../src/game/creature/classes/RokmoraConstellations"

export function rockArena() {
    const arena = createCombatArena()
    const { scene } = arena
    const events = new EventEmitter()
    Object.assign(scene, { events, combatClock: undefined })
    const parts: Phaser.GameObjects.Sprite[] = []
    const zones: Phaser.Physics.Arcade.Sprite[] = []
    const line = vi.fn()
    Object.assign(scene.add, {
        sprite(x: number, y: number, key: string) {
            const part = new Phaser.GameObjects.Sprite(scene, x, y, key)
            Object.assign(part, { texture: { key }, setFrame: vi.fn() })
            parts.push(part)
            return part
        },
        zone(x: number, y: number, w: number, h: number) {
            const zone = new Phaser.Physics.Arcade.Sprite(scene, x, y, "zone")
            Object.assign(zone, { width: w, height: h })
            Object.assign(zone.body!, { setCircle: vi.fn() })
            zones.push(zone)
            return zone
        },
    })
    const target = arena.addEnemy(new Skeleton(scene, "skeleton"), 200, 0)
    target.health = target.maxHealth = 10000
    const rock = arena.addPlayer(new Rokmora(scene, "rock"), 0, 0)
    const links = Reflect.get(Reflect.get(rock, "constellationGraphic"), "links")
    Object.assign(links, {
        lineBetween: line,
        clear: () => {
            line.mockClear()
            return links
        },
    })
    rock.target = target
    rock.withTargetUpdate = target.update = () => {}
    const partsOf = (suffix: string) => parts.filter((p) => p.texture.key === `fx-rokmora-${suffix}` && p.active && p.visible)
    function shoot() {
        rock.landAttack()
        arena.frame(ROKMORA_ARCHER_STAR_DELAY_MS)
        return arena.overlaps.find((o) => Object.is(o.group, target))!
    }
    return { ...arena, rock, target, partsOf, events, zones, line, shoot }
}
