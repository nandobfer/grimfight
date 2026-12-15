import { describe, expect, it } from "vitest"
import { relocateBoardUnit } from "../../src/game/tools/boardRelocation"
import { AURA_BONUS, FakePaladin, FakeScheduler, FakeTeam, FakeUnit, place, ROW_Y } from "./paladinAuraHarness"

/**
 * Runs the real relocation used by Grid.snapCharacter (displaced unit) and mirrors the dragged
 * unit's own path: Grid places it and resets it, then Character dragend syncs and refreshes it.
 */
function dragOnto(dragged: FakeUnit, displaced: FakeUnit) {
    const previous = { x: dragged.boardX, y: dragged.boardY }
    const destination = { x: displaced.boardX, y: displaced.boardY }

    relocateBoardUnit(displaced, previous.x, previous.y, { refreshStats: true })

    dragged.boardX = destination.x
    dragged.boardY = destination.y
    dragged.setPosition(destination.x, destination.y)
    dragged.reset()
    dragged.onPlacementChange()
    dragged.refreshStats()
}

function setup() {
    const scheduler = new FakeScheduler()
    const team = new FakeTeam()
    const paladin = new FakePaladin(scheduler)
    const ally = new FakeUnit("ally")
    return { scheduler, team, paladin, ally }
}

describe("swaps on the board keep the aura synced with the confirmed row", () => {
    it("same-row swap: the displaced ally keeps the aura bonus and no new announcement plays", () => {
        const { scheduler, team, paladin, ally } = setup()
        place(paladin, 0, "front")
        place(ally, 1, "front")
        team.add(ally)
        team.add(paladin)
        scheduler.flush()

        dragOnto(paladin, ally)
        scheduler.flush()

        const [aura] = paladin.createdAuras
        expect(paladin.createdAuras).toHaveLength(1)
        expect(team.auras.has(aura)).toBe(true)
        expect(ally.bonus).toBe(AURA_BONUS.front)
        expect(paladin.bonus).toBe(AURA_BONUS.front)
        expect(aura.announcements).toHaveLength(1)
        expect(paladin.vow).toBe("front")
    })

    it("indirect swap: an ally dragged onto the paladin moves her to another row and switches the aura", () => {
        const { scheduler, team, paladin, ally } = setup()
        place(paladin, 0, "front")
        place(ally, 1, "back")
        team.add(ally)
        team.add(paladin)
        scheduler.flush()

        dragOnto(ally, paladin)
        scheduler.flush()

        expect(paladin.boardY).toBe(ROW_Y.back)
        expect(paladin.vow).toBe("back")
        expect(team.auras.size).toBe(1)
        expect(ally.bonus).toBe(AURA_BONUS.back)
        expect(paladin.bonus).toBe(AURA_BONUS.back)
        expect(paladin.createdAuras[0].liveFx).toBe(0)
        expect(paladin.createdAuras[1].announcements).toHaveLength(1)
    })

    it("cycles through the three rows: always exactly one aura matching the confirmed row", () => {
        const { scheduler, team, paladin, ally } = setup()
        place(paladin, 0, "front")
        place(ally, 1, "middle")
        team.add(ally)
        team.add(paladin)
        scheduler.flush()

        for (const row of ["middle", "back", "front"] as const) {
            place(ally, 1, row)
            relocateBoardUnit(ally, ally.boardX, ally.boardY, { refreshStats: true })
            dragOnto(paladin, ally)
            scheduler.flush()

            expect(paladin.vow).toBe(row)
            expect(team.auras.size).toBe(1)
            expect(ally.bonus).toBe(AURA_BONUS[row])
        }
    })
})

describe("relocateBoardUnit", () => {
    it("syncs placement after the reset and refreshes last when requested", () => {
        const unit = new FakeUnit("unit")
        relocateBoardUnit(unit, 64, 100, { refreshStats: true })

        expect(unit.calls.slice(0, 3)).toEqual(["reset", "onPlacementChange", "refreshStats"])
        expect({ boardX: unit.boardX, boardY: unit.boardY, x: unit.x, y: unit.y }).toEqual({ boardX: 64, boardY: 100, x: 64, y: 100 })
    })

    it("leaves the refresh to the caller when it refreshes the whole team afterwards", () => {
        const unit = new FakeUnit("unit")
        relocateBoardUnit(unit, 64, 100, { refreshStats: false })

        expect(unit.calls).toEqual(["reset", "onPlacementChange"])
    })
})
