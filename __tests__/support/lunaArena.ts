import { vi } from "vitest"
import Phaser from "phaser"
import { createCombatArena } from "./combatArena"
import { Luna } from "../../src/game/creature/classes/Luna"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"

vi.mock("phaser", async () => {
    const { createPhaserRuntimeStub } = await import("./phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    Object.assign(globalThis, { Phaser: runtime })
    return new Proxy({ default: runtime }, { get: (o, k) => Reflect.get(o, k) ?? runtime[k], has: () => true })
})
vi.mock("../../src/game/ui/DamageNumbers", () => ({ showDamageText: vi.fn() }))
export function setup(stance: "front" | "middle" | "back") {
    Object.assign(Phaser.Math.RND, { frac: vi.fn(() => 0.5) })
    const arena = createCombatArena(),
        { scene, addEnemy, addPlayer } = arena
    scene.events = new Phaser.Events.EventEmitter()
    Object.assign(scene, { combatClock: undefined })
    const u = new Luna(scene, "luna")
    u.stance = stance
    addPlayer(u, 100, 100)
    const t = addEnemy(MonsterRegistry.create("zombie", scene), 150, 100)
    const other = addEnemy(MonsterRegistry.create("zombie", scene), 80, 100)
    t.health = other.health = 10000
    u.target = t
    return { ...arena, u, t, other }
}
