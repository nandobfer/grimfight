import { expect, it, vi } from "vitest"
import { rockArena } from "../support/rokmoraArena"
import { Heal } from "../../src/game/fx/Heal"
import { EventBus } from "../../src/game/tools/EventBus"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import {
    calculateRokmoraDragonShield,
    calculateRokmoraChaliceHealingPerAlly,
    ROKMORA_CONSTELLATION_DURATION_MS as duration,
    ROKMORA_CHALICE_TICK_MS as tick,
} from "../../src/game/creature/classes/RokmoraConstellations"

it("grants the pre-mitigation shield only in Dragon", () => {
    const { rock, target, frame } = rockArena()
    const shield = vi.spyOn(rock, "gainShield")
    rock.takeDamage(10, target)
    expect(shield).not.toHaveBeenCalled()
    frame(duration)
    rock.takeDamage(10, target)
    expect(shield).toHaveBeenCalledExactlyOnceWith(calculateRokmoraDragonShield(10, rock.armor), {
        healer: rock,
        source: rock.abilityName,
    })
})

it.each([0, 1, 2])("heals %i wounded members including a distant summon independently of wave size", (count) => {
    const { rock, scene, playerTeam, frame, partsOf } = rockArena()
    const summon = new Skeleton(scene, "skeleton")
    playerTeam.minions.add(summon)
    summon.refreshStats()
    summon.setPosition(700, 0)
    summon.update = () => {}
    const members = [rock, summon]
    const heals = members.map((u, i) => {
        u.health = u.maxHealth * (i < count ? 0.5 : 1)
        return vi.spyOn(u, "heal")
    })
    const fx = vi.spyOn(Heal.prototype, "initAnimation")
    frame(2 * duration + tick)
    expect(partsOf("chalice-wave")).toHaveLength(1)
    expect(fx).toHaveBeenCalledTimes(count)
    heals.forEach((heal, i) => {
        if (i < count)
            expect(heal).toHaveBeenCalledWith(calculateRokmoraChaliceHealingPerAlly(rock.maxHealth, count), {
                healer: rock,
                source: rock.abilityName,
            })
        else expect(heal).not.toHaveBeenCalled()
    })
    fx.mockRestore()
    EventBus.emit("gamestate", "idle")
})
