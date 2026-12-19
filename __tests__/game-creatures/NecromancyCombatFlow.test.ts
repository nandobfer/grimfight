import "../support/skeletonRuntime"
import "../../src/game/scenes/Game"
import { afterEach, expect, it, vi } from "vitest"
import { createCombatArena } from "../support/combatArena"
import { permissive } from "../support/phaserRuntimeStub"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { MagicCircleFx } from "../../src/game/fx/MagicCircleFx"
import { DarkSlashFx } from "../../src/game/fx/DarkSlashFx"
import { EventBus } from "../../src/game/tools/EventBus"
import { RNG } from "../../src/game/tools/RNG"

afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
})

function setup() {
    const arena = createCombatArena(),
        { scene } = arena
    const z = arena.addPlayer(CharacterRegistry.create("zairon", scene, "z"), 200, 200)
    const n = arena.addEnemy(MonsterRegistry.create("skeleton_necromancer", scene), 240, 200)
    z.target = n
    n.target = z
    const cuts: DarkSlashFx[] = [],
        seals: MagicCircleFx[] = []
    Object.assign(scene, {
        add: permissive({
            existing: (o: unknown) => {
                if (o instanceof DarkSlashFx) cuts.push(o)
                if (o instanceof MagicCircleFx) seals.push(o)
                return o
            },
        }),
    })
    return { arena, scene, z, n, cuts, seals }
}

it.each(["animationstop", "animationcomplete"])("resolves the basic hit once independently of %s", (end) => {
    const { z, n, cuts } = setup()
    const hit = vi.spyOn(n, "takeDamage"),
        hook = vi.spyOn(z, "onHit")
    z.target = undefined
    z.landAttack()
    expect(cuts).toHaveLength(0)
    z.target = n
    const before = n.health
    z.landAttack()
    expect(cuts).toHaveLength(1)
    expect(cuts[0].target).toBe(n)
    expect(hit).toHaveBeenCalledOnce()
    expect(hit.mock.calls[0][2]).toBe("dark")
    expect(n.health).toBeLessThan(before)
    const remaining = n.health
    cuts[0].emit(end)
    expect(n.health).toBe(remaining)
    expect(hit).toHaveBeenCalledOnce()
    expect(hook).toHaveBeenCalledExactlyOnceWith(n)
})

it("emits one stationary seal per successful Arise on either side, including at a wall", () => {
    const { scene, z, n, seals } = setup()
    const roll = vi.spyOn(RNG, "weightedPick").mockReturnValue("skeleton")
    Object.assign(scene, { arenaBounds: { left: 0, top: 0, right: 400, bottom: 400 } })
    for (const master of [z, n, z]) {
        const group = master.team.minions,
            count = group.getChildren().length
        vi.spyOn(master, "randomPointAround").mockReturnValue({ x: -10, y: 200 })
        master.castAbility()
        expect(group.getChildren()).toHaveLength(count + 1)
        const child = group.getChildren().at(-1)!
        expect(child.master).toBe(master)
        expect(child.target).toBe(master.target)
        expect(child.x).toBeGreaterThan(0)
        const seal = seals.at(-1)!
        expect(seal).toMatchObject({ x: child.x, y: child.y })
        seal.emit("animationcomplete")
        expect(child.active).toBe(true)
    }
    expect(roll).toHaveBeenCalledTimes(3)
    expect(roll).toHaveBeenCalledWith(Skeleton.weightedList)
    expect(seals).toHaveLength(3)
    z.emit("died")
    expect(z.team.minions.getChildren().every((child) => child.active)).toBe(true)
})

it("emits no seal or active minion when there is no room", () => {
    const { scene, z, seals } = setup()
    vi.spyOn(RNG, "weightedPick").mockReturnValue("skeleton")
    Object.assign(scene, { arenaBounds: { left: 0, top: 0, right: 1, bottom: 1 } })
    z.castAbility()
    expect(seals).toHaveLength(0)
    expect(z.team.minions.getChildren().filter((child) => child.active)).toHaveLength(0)
})

it("marks each Unending Despair victim once and clears accumulated shield", () => {
    const { arena, scene, z, n, cuts } = setup()
    const other = arena.addEnemy(new Skeleton(scene), 220, 200)
    const item = ItemRegistry.create("unendingdespair", scene)
    item.applyModifier(z)
    const hits = [n, other].map((u) => vi.spyOn(u, "takeDamage"))
    z.gainShield(10)
    z.loseShield(z.shield)
    expect(cuts.map((f) => f.target)).toEqual([n, other])
    cuts.forEach((f) => f.emit("animationcomplete"))
    hits.forEach((hit) => expect(hit).toHaveBeenCalledOnce())
    expect(item).toMatchObject({ shieldValue: 0 })
})
