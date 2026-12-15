import { describe, expect, it } from "vitest"
import {
    confirmedPlacement,
    PaladinAuraSyncDecision,
    PaladinPlacement,
    resolvePaladinAuraSync,
} from "../../src/game/systems/Aura/PaladinAuraSync"

const placements: PaladinPlacement[] = ["front", "middle", "back"]

/** Minimal simulation of the paladin's aura ownership driven only by sync decisions. */
function createPaladin() {
    const state = {
        active: null as PaladinPlacement | null,
        registered: false,
        announcements: [] as PaladinPlacement[],
        decisions: [] as PaladinAuraSyncDecision[],
    }

    const sync = (placement: PaladinPlacement | null, gameState: "idle" | "fighting" = "idle") => {
        const decision = resolvePaladinAuraSync({
            placement,
            activePlacement: state.active,
            registeredInTeam: state.registered,
            state: gameState,
        })
        state.decisions.push(decision)

        if (decision.kind === "activate") {
            state.active = decision.placement
            state.registered = true
            state.announcements.push(decision.placement)
        } else if (decision.kind === "remove") {
            state.active = null
            state.registered = false
        }

        return decision
    }

    return { state, sync }
}

describe("confirmedPlacement", () => {
    it("has no placement without a confirmed board cell", () => {
        const resolve = () => "front" as const
        expect(confirmedPlacement(0, 0, resolve)).toBeNull()
        expect(confirmedPlacement(10, 0, resolve)).toBeNull()
        expect(confirmedPlacement(0, 10, resolve)).toBeNull()
    })

    it("resolves the band from the board coordinates", () => {
        const calls: Array<[number, number]> = []
        const result = confirmedPlacement(64, 128, (x, y) => {
            calls.push([x, y])
            return "back"
        })

        expect(result).toBe("back")
        expect(calls).toEqual([[64, 128]])
    })
})

describe("resolvePaladinAuraSync", () => {
    it("back row first, then moved to the front: activates back, then switches to front", () => {
        const paladin = createPaladin()

        expect(paladin.sync("back")).toEqual({ kind: "activate", placement: "back" })
        expect(paladin.sync("front")).toEqual({ kind: "activate", placement: "front" })
        expect(paladin.state.active).toBe("front")
        expect(paladin.state.announcements).toEqual(["back", "front"])
    })

    it("starting on the front activates once; syncing again on the same row keeps it (no new announcement)", () => {
        const paladin = createPaladin()

        paladin.sync("front")
        for (let index = 0; index < 5; index++) {
            expect(paladin.sync("front")).toEqual({ kind: "keep" })
        }

        expect(paladin.state.announcements).toEqual(["front"])
    })

    it("every row change (direct or indirect swap) activates the aura of the new confirmed row", () => {
        const paladin = createPaladin()

        for (const from of placements) {
            for (const to of placements) {
                paladin.sync(from)
                const decision = paladin.sync(to)
                if (from === to) {
                    expect(decision).toEqual({ kind: "keep" })
                } else {
                    expect(decision).toEqual({ kind: "activate", placement: to })
                }
                expect(paladin.state.active).toBe(to)
            }
        }
    })

    it("keeps the confirmed aura while fighting even if the position changes", () => {
        const paladin = createPaladin()
        paladin.sync("middle")

        for (const placement of [...placements, null]) {
            expect(paladin.sync(placement, "fighting")).toEqual({ kind: "keep" })
        }
        expect(paladin.state.active).toBe("middle")
    })

    it("re-activates when the aura is no longer registered in the team (e.g. joined a new team)", () => {
        const paladin = createPaladin()
        paladin.sync("back")
        paladin.state.registered = false

        expect(paladin.sync("back")).toEqual({ kind: "activate", placement: "back" })
    })

    it("does not create an aura without a confirmed cell and removes an existing one", () => {
        const paladin = createPaladin()

        expect(paladin.sync(null)).toEqual({ kind: "keep" })
        expect(paladin.state.active).toBeNull()

        paladin.sync("front")
        expect(paladin.sync(null)).toEqual({ kind: "remove" })
        expect(paladin.state.active).toBeNull()
    })
})
