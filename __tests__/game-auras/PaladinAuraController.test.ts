import { describe, expect, it } from "vitest"
import { announcementAnchor } from "../../src/game/systems/Aura/PaladinAuraSync"
import { AURA_BONUS, FakePaladin, FakeScheduler, FakeTeam, FakeUnit, place } from "./paladinAuraHarness"

function setup() {
    const scheduler = new FakeScheduler()
    const team = new FakeTeam()
    const paladin = new FakePaladin(scheduler)
    const ally = new FakeUnit("ally")
    return { scheduler, team, paladin, ally }
}

describe("PaladinAuraController: acceptance orders", () => {
    it("back row first, then moved to the front: swaps auras, bonuses and vow, and the old FX ends", () => {
        const { scheduler, team, paladin, ally } = setup()
        place(ally, 1, "front")
        team.add(ally)
        place(paladin, 0, "back")
        team.add(paladin)
        scheduler.flush()

        const back = paladin.createdAuras[0]
        expect(paladin.vow).toBe("back")
        expect(ally.bonus).toBe(AURA_BONUS.back)
        expect(back.announcements).toHaveLength(1)

        place(paladin, 0, "front")
        paladin.onPlacementChange()
        scheduler.flush()

        const front = paladin.createdAuras[1]
        expect(paladin.vow).toBe("front")
        expect([...team.auras]).toEqual([front])
        expect(back.liveFx).toBe(0)
        expect(back.cleanedUnits).toEqual(expect.arrayContaining([ally, paladin]))
        expect(ally.bonus).toBe(AURA_BONUS.front)
        expect(paladin.bonus).toBe(AURA_BONUS.front)
        expect(front.announcements).toHaveLength(1)
    })

    it("starting on the front: one aura and one announcement, however often stats are recalculated or synced", () => {
        const { scheduler, team, paladin, ally } = setup()
        place(ally, 1, "middle")
        team.add(ally)
        place(paladin, 0, "front")
        team.add(paladin)
        scheduler.flush()

        const refreshesAfterActivation = team.refreshes
        for (let index = 0; index < 10; index++) {
            paladin.onPlacementChange()
            team.refreshAllStats()
            ally.refreshStats()
        }
        scheduler.flush()

        expect(paladin.createdAuras).toHaveLength(1)
        expect(team.auras.size).toBe(1)
        expect(paladin.createdAuras[0].announcements).toHaveLength(1)
        expect(ally.bonus).toBe(AURA_BONUS.front)
        expect(team.refreshes).toBe(refreshesAfterActivation + 10)
    })

    it("keeps the confirmed aura while fighting", () => {
        const { scheduler, team, paladin } = setup()
        place(paladin, 0, "middle")
        team.add(paladin)
        scheduler.flush()

        paladin.world.state = "fighting"
        place(paladin, 0, "back")
        paladin.onPlacementChange()

        expect(paladin.vow).toBe("middle")
        expect(paladin.createdAuras).toHaveLength(1)
    })
})

describe("PaladinAuraController: announcement", () => {
    it("is deferred until the team is assembled (save hydration) and reaches every member once", () => {
        const { scheduler, team, paladin, ally } = setup()
        place(paladin, 0, "front")
        team.add(paladin)

        // more units join in the same synchronous flow, before the announcement runs
        place(ally, 1, "back")
        team.add(ally)
        expect(paladin.createdAuras[0].announcements).toHaveLength(0)

        scheduler.flush()

        expect(paladin.createdAuras[0].announcements).toEqual([[paladin, ally]])
    })

    it("is cancelled when the aura is replaced or released before it runs", () => {
        const { scheduler, team, paladin } = setup()
        place(paladin, 0, "front")
        team.add(paladin)
        place(paladin, 0, "back")
        paladin.onPlacementChange()
        scheduler.flush()

        const [front, back] = paladin.createdAuras
        expect(front.announcements).toHaveLength(0)
        expect(back.announcements).toHaveLength(1)

        place(paladin, 0, "middle")
        paladin.onPlacementChange()
        paladin.destroy()
        expect(scheduler.pending).toBe(0)
    })

    it("anchors the FX on the confirmed board cell, not on a sprite still off the arena", () => {
        expect(announcementAnchor({ x: -1000, y: -1000, boardX: 64, boardY: 100 })).toEqual({ x: 64, y: 100 })
        expect(announcementAnchor({ x: 30, y: 40, boardX: 0, boardY: 0 })).toEqual({ x: 30, y: 40 })
    })
})

describe("PaladinAuraController: removal", () => {
    it("destroying the paladin removes the aura, its FX and the allies' bonuses", () => {
        const { scheduler, team, paladin, ally } = setup()
        place(ally, 1, "front")
        team.add(ally)
        place(paladin, 0, "front")
        team.add(paladin)
        scheduler.flush()
        expect(ally.bonus).toBe(AURA_BONUS.front)

        const aura = paladin.createdAuras[0]
        paladin.destroy()

        expect(team.auras.size).toBe(0)
        expect(aura.liveFx).toBe(0)
        expect(aura.cleanedUnits).toContain(ally)
        expect(ally.bonus).toBe(0)
        expect(paladin.vow).toBeNull()
    })

    it("does not recalculate allies while the scene cannot (hydration or shutdown), but still unregisters", () => {
        const { scheduler, team, paladin, ally } = setup()
        place(ally, 1, "front")
        team.add(ally)
        place(paladin, 0, "front")
        team.add(paladin)
        scheduler.flush()

        paladin.world.canRefreshAllies = false
        const allyRefreshes = ally.calls.filter((call) => call === "refreshStats").length
        paladin.destroy()

        expect(team.auras.size).toBe(0)
        expect(ally.calls.filter((call) => call === "refreshStats").length).toBe(allyRefreshes)
    })

    it("losing the confirmed cell removes the aura and refreshes the team", () => {
        const { scheduler, team, paladin, ally } = setup()
        place(ally, 1, "front")
        team.add(ally)
        place(paladin, 0, "front")
        team.add(paladin)
        scheduler.flush()

        paladin.boardX = 0
        paladin.boardY = 0
        paladin.onPlacementChange()

        expect(team.auras.size).toBe(0)
        expect(ally.bonus).toBe(0)
    })
})
