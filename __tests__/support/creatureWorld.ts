import { readFileSync } from "node:fs"
import { join } from "node:path"
import { Game } from "../../src/game/scenes/Game"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { FakeAnimationManager } from "./fakeAnimationManager"
import { permissive } from "./phaserRuntimeStub"

/**
 * Serve committed animation data at the exact URL the registered visual gives Phaser's loader.
 */
function committedAtlasJson(key: unknown): unknown {
    const match = /^(.+)-atlas-data$/.exec(String(key))
    if (!match) return undefined
    const visual = CreatureVisualRegistry.get(match[1])
    if (!(visual instanceof JsonAtlasCreatureVisualDefinition)) return undefined
    let data: unknown
    visual.preload({ load: {
        atlas: (_key: string, png: string) => readFileSync(join(process.cwd(), "public/assets", png.split("?")[0])),
        json: (jsonKey: string, path: string) => {
            if (jsonKey === key) data = JSON.parse(readFileSync(join(process.cwd(), "public/assets", path.split("?")[0]), "utf8"))
        },
    } } as unknown as Phaser.Scene)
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
