import { it, expect } from "vitest"
import { setup } from "../support/lunaArena"
import { relocateBoardUnit } from "../../src/game/tools/boardRelocation"
import { PlayerTeam } from "../../src/game/creature/character/PlayerTeam"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { worldToCell, cellToCenter } from "../../src/game/creature/character/BoardPlacement"
it.each(["click", "drag", "bench", "fusion"])("selects the confirmed aspect via %s", (mode) => {
    const { scene } = setup("back")
    const g = { left: 0, top: 0, cols: 5, rows: 6, cellW: 64, cellH: 64, allowedRowStart: 3 }
    Object.assign(scene.grid, {
        geometry: () => g,
        worldToCell: (x: number, y: number) => worldToCell(g, x, y),
        getBandForRow: (r: number) => ["front", "middle", "back"][r - 3],
    })
    Object.defineProperty(scene, "arena", { value: undefined })
    Object.defineProperty(scene, "runPersistence", { value: { isHydrating: false, request() {}, batch: (f: () => void) => f() } })
    Object.assign(scene, {
        state: "idle",
        playerGold: 100,
        max_bench_size: 10,
        savePlayerCharacters() {},
        addPlayerGold() {},
        invalidateCharacterCount() {},
    })
    const team = new PlayerTeam(scene, true)
    scene.playerTeam = team
    const def = CharacterRegistry.definition("luna")
    const cell = { col: 1, row: 3 }
    if (mode === "bench" || mode === "fusion") {
        for (let i = 0; i < (mode === "fusion" ? 3 : 1); i++) team.bench.add(def.offerDto(`unit${i}`, 1))
        expect(team.bench.summon(team.bench.characters[0].id, cellToCenter(g, cell))).toBe(true)
    } else {
        team.store.items = [{ character: def.offerDto("purchase", 1), cost: 1, sold: false }]
        if (mode === "click") expect(team.store.buyAutomatic("purchase", 0)).toHaveProperty("unit")
        else expect(team.store.buy("purchase", { kind: "board", cell })).toBe(true)
    }
    const [unit] = team.getChildren()
    expect(unit.level).toBe(mode === "fusion" ? 2 : 1)
    expect(unit.abilitySheet().placement).toBe(mode === "click" ? unit.getPlacement() : "front")
    expect(unit.getAnimationTextureName()).toBe(
        unit.getPlacement() === "front" ? "luna_warrior" : unit.getPlacement() === "middle" ? "luna_huntress" : "luna",
    )
})
it("applies confirmed rows to displaced units, freezes combat and restores the saved position", () => {
    const { scene, u } = setup("back")
    u.stance = undefined
    scene.state = "idle"
    Object.assign(scene.grid, {
        worldToCell: (_: number, y: number) => ({ col: 0, row: y }),
        getBandForRow: (row: number) => (row === 100 ? "front" : row === 200 ? "middle" : "back"),
    })
    relocateBoardUnit(u, 100, 100, { refreshStats: true })
    expect(u.getAnimationTextureName()).toBe("luna_warrior")
    const dto = u.getDto()
    relocateBoardUnit(u, 100, 200, { refreshStats: true })
    expect(u.getAnimationTextureName()).toBe("luna_huntress")
    scene.state = "fighting"
    u.setPosition(100, 300)
    u.onPlacementChange()
    expect(u.aspect).toBe("middle")
    scene.state = "idle"
    u.loadFromDto(dto)
    expect(u.aspect).toBe("front")
})
