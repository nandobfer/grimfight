import { readFileSync } from "node:fs"
import { join } from "node:path"
import { Game } from "../../src/game/scenes/Game"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { FakeAnimationManager } from "./fakeAnimationManager"
import { permissive } from "./phaserRuntimeStub"

/**
 * JSON cache double: use the registered visual's preload URLs so a broken runtime path also fails
 * here. The browser evidence exercises Phaser's actual PNG and JSON decoding.
 */
function committedAtlasJson(key: unknown): unknown {
    const match = /^(.+)-atlas-data$/.exec(String(key))
    if (!match) return undefined
    const readAsset = (url: string) => readFileSync(join(process.cwd(), "public/assets", url.split("?")[0]))
    let data: unknown
    CreatureVisualRegistry.get(match[1])?.preload(permissive({
        load: permissive({
            atlas: (_key: string, texture: string) => { readAsset(texture) },
            json: (jsonKey: string, url: string) => {
                if (jsonKey === key) data = JSON.parse(readAsset(url).toString("utf8"))
            },
        }),
    }) as unknown as Phaser.Scene)
    return data
}

/**
 * A Game scene for building real creatures under the Phaser runtime stub. Tests that use it
 * must install the stub first (vi.hoisted + vi.mock("phaser"), as in DranhoCombatFlow).
 * Creatures start off the board, like a unit that was just bought or summoned.
 */
export function createCreatureScene(overrides: Record<string, unknown> = {}) {
    const anims = new FakeAnimationManager()
    const scene = permissive(Object.create(Game.prototype) as Game & Record<string, unknown>)
    Object.assign(scene, {
        anims,
        cache: permissive({ json: permissive({ get: committedAtlasJson }) }),
        state: "idle",
        grid: permissive({ worldToCell: () => null, getBandForRow: () => null, updateCharacterCount() {} }),
        ...overrides,
    })
    return { scene: scene as Game, anims }
}

/** In-memory localStorage for store/bench persistence. */
export function installMemoryStorage() {
    const data = new Map<string, string>()
    const storage = {
        getItem: (key: string) => data.get(key) ?? null,
        setItem: (key: string, value: string) => void data.set(key, value),
        removeItem: (key: string) => void data.delete(key),
        clear: () => data.clear(),
    }
    ;(globalThis as Record<string, unknown>).localStorage = storage
    return data
}
