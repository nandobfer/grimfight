import { expect, it, vi } from "vitest"
import { setup } from "../support/bolor"
import { Bench } from "../../src/game/creature/character/Bench"
import { CharacterStore } from "../../src/game/creature/character/CharacterStore"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { installMemoryStorage } from "../support/creatureWorld"
import { Bolor } from "../../src/game/creature/classes/Bolor"

it("compra três cópias, funde na reserva e implanta a unidade evoluída", () => {
    installMemoryStorage()
    const { scene } = setup()
    const team = scene.playerTeam
    Object.assign(scene, {
        state: "idle",
        playerGold: 5,
        max_bench_size: 9,
        canPrepare: () => scene.state === "idle",
        changePlayerGold: (gold: number) => (scene.playerGold = gold),
    })
    Object.assign(team, { getById: () => undefined, getMatchingCharacters: () => [], countActive: () => 0, maxBoardWith: () => 6 })
    const bench = (team.bench = new Bench(team)),
        store = new CharacterStore(team)
    const def = CharacterRegistry.definition("bolor")
    store.items = ["x", "y", "z"].map((id) => ({ character: def.offerDto(id, 1), sold: false, cost: 1 }))
    for (const item of store.items) expect(store.buy(item.character.id, { kind: "bench" })).toBe(true)
    expect(scene.playerGold).toBe(2)
    expect(bench.characters).toHaveLength(1)
    const dto = bench.characters[0]
    expect(dto.level).toBe(2)
    expect(dto.abilityDescription).toEqual(def.describe(dto.level))
    const deploy = vi.spyOn(team, "add")
    expect(bench.summon(dto.id, { x: 50, y: 80 })).toBe(true)
    const u = deploy.mock.calls[0][0]
    expect(u).toBeInstanceOf(Bolor)
    expect(u.attackDamage).toBeCloseTo(def.sheet(dto.level).attackDamage)
    expect(bench.characters).toHaveLength(0)
})
