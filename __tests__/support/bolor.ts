import { vi } from "vitest"
import Phaser from "phaser"
import { createCombatArena } from "../support/combatArena"
import { Bolor } from "../../src/game/creature/classes/Bolor"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import type { Creature } from "../../src/game/creature/Creature"

vi.mock("phaser", async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    Object.assign(globalThis, { Phaser: runtime })
    return new Proxy({ default: runtime }, { get: (o, k) => Reflect.get(o, k) ?? runtime[k], has: () => true })
})
vi.mock("../../src/game/ui/DamageNumbers", () => ({ showDamageText: vi.fn() }))

export function setup() {
    const world = createCombatArena(),
        { scene, addPlayer, addEnemy } = world
    const emit = vi.fn(),
        play = vi.fn()
    Object.assign(scene, {
        events: new Phaser.Events.EventEmitter(),
        isHydratingSavedRun: true,
        audioDirector: { emit, play, canHear: () => true, progression: { start: vi.fn() } },
    })
    const a = addPlayer(new Bolor(scene, "a")),
        b = addPlayer(new Bolor(scene, "b"))
    const z = addEnemy(MonsterRegistry.create("zombie", scene), 30, 0),
        s = addEnemy(MonsterRegistry.create("skeleton", scene), 20, 0)
    a.target = b.target = z
    z.target = s.target = a
    z.health = s.health = 100000
    a.visible = b.visible = z.visible = s.visible = true
    const ids = new Map<Creature, string>([
        [z, "z"],
        [s, "s"],
        [a, "bolor"],
    ])
    const spores = (u = a) => u.spores(ids)
    return { ...world, a, b, z, s, ids, spores, emit, play }
}
