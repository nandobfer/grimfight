import { vi } from "vitest"
import { createCombatArena } from "./combatArena"
import { Maricuri } from "../../src/game/creature/classes/Maricuri"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { CombatClock } from "../../src/game/systems/CombatClock"
import { ArenaGeometry } from "../../src/game/systems/Arena/ArenaGeometry"
import { classic } from "../../src/game/systems/Arena/ArenaPresets"
import { MARICURI_BIG_FLASK_FLIGHT_MS, MARICURI_BIG_FLASK_PRIME_MS } from "../../src/game/creature/classes/MaricuriAlchemy"

export const detonation = MARICURI_BIG_FLASK_FLIGHT_MS + MARICURI_BIG_FLASK_PRIME_MS

export function setup() {
    const arena = createCombatArena(),
        { scene } = arena
    const events = new Phaser.Events.EventEmitter(),
        live = new Set<Phaser.GameObjects.Sprite>()
    const clock = new CombatClock()
    Object.assign(scene, {
        events,
        combatClock: clock,
        arenaDebug: { active: false },
        runArena: new ArenaGeometry(classic),
        perRoundFx: {
            add(o: Phaser.GameObjects.Sprite) {
                live.add(o)
                o.once("destroy", () => live.delete(o))
            },
            remove(o: Phaser.GameObjects.Sprite) {
                live.delete(o)
            },
            clear() {
                for (const o of live) o.destroy()
            },
        },
    })
    const unit = arena.addPlayer(new Maricuri(scene, "chemist"), 300, 440)
    const target = arena.addEnemy(MonsterRegistry.create("skeleton", scene), 300, 300)
    unit.target = target
    unit.mana = 0
    const point = vi.spyOn(target, "randomPointAround").mockReturnValue({ x: 300, y: 300 })
    const tick = (ms: number, speed = 1) => {
        clock.setSpeed(speed)
        clock.advance(ms)
        events.emit("update", clock.nowMs, ms)
    }
    return { arena, scene, events, live, unit, target, point, tick }
}
