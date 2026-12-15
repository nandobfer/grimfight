import { describe, expect, it } from "vitest"
import {
    calculateRokmoraArcherDamage,
    calculateRokmoraChaliceHealingPerAlly,
    calculateRokmoraChaliceHealingPool,
    calculateRokmoraDragonShield,
    getNextRokmoraConstellation,
    ROKMORA_ARCHER_STAR_DELAY_MS,
    ROKMORA_CHALICE_TICK_MS,
    ROKMORA_CONSTELLATION_DURATION_MS,
    stepRokmoraConstellations,
    type RokmoraCycleState,
} from "../../src/game/creature/classes/RokmoraConstellations"

function runCycle(frames: number[], pulsesEnabled = true, start: RokmoraCycleState = { constellation: "archer", constellationElapsedMs: 0, chaliceElapsedMs: 0 }) {
    let state = start
    let pulses = 0
    const advances: string[] = []
    for (const frame of frames) {
        const step = stepRokmoraConstellations(state, frame, pulsesEnabled)
        state = step.state
        for (const event of step.events) {
            if (event.type === "chalice-pulse") {
                // Pulses only ever happen while the Chalice is the active constellation.
                expect(advances.at(-1) ?? "archer").toBe("chalice")
                pulses++
            } else advances.push(event.constellation)
        }
    }
    return { state, pulses, advances }
}

function framesFor(totalMs: number, frameMs: number) {
    const frames: number[] = []
    let elapsed = 0
    while (elapsed + frameMs <= totalMs + 1e-9) {
        frames.push(frameMs)
        elapsed += frameMs
    }
    if (totalMs - elapsed > 1e-9) frames.push(totalMs - elapsed)
    return frames
}

/** Chalice pulses strictly inside one Chalice window (the switch wins the boundary instant). */
const pulsesPerChalice = Math.ceil(ROKMORA_CONSTELLATION_DURATION_MS / ROKMORA_CHALICE_TICK_MS) - 1

describe("Rokmora constellation cycle in combat time", () => {
    const fullCycle = ROKMORA_CONSTELLATION_DURATION_MS * 3

    it.each([1000 / 60, 1000 / 144, (1000 / 60) * 2, (1000 / 144) * 4, 14, ROKMORA_CONSTELLATION_DURATION_MS * 2.5])(
        "delivers the same pulses and switches for any frame size (%s ms)",
        (frame) => {
            const { pulses, advances, state } = runCycle(framesFor(fullCycle * 2, frame))

            expect(pulses).toBe(pulsesPerChalice * 2)
            expect(advances).toEqual(["dragon", "chalice", "archer", "dragon", "chalice", "archer"])
            expect(state.constellation).toBe("archer")
            expect(state.constellationElapsedMs).toBeCloseTo(0)
        }
    )

    it("gives the Chalice only its own share of a frame that crosses its end (reviewer scenario)", () => {
        const lastPulseAt = pulsesPerChalice * ROKMORA_CHALICE_TICK_MS
        const start: RokmoraCycleState = {
            constellation: "chalice",
            constellationElapsedMs: ROKMORA_CONSTELLATION_DURATION_MS - 13,
            chaliceElapsedMs: ROKMORA_CONSTELLATION_DURATION_MS - 13 - lastPulseAt,
        }

        const { pulses, advances, state } = runCycle([14], true, start)

        expect(pulses).toBe(0)
        expect(advances).toEqual(["archer"])
        expect(state.constellationElapsedMs).toBeCloseTo(1)
        expect(state.chaliceElapsedMs).toBe(0)
    })

    it("counts the same Chalice pulses when the game speed changes during the Chalice", () => {
        const base = 1000 / 144
        const reference = runCycle(framesFor(fullCycle, base))
        const mixed: number[] = []
        let elapsed = 0
        while (elapsed < fullCycle) {
            // Speed jumps between normal and fast every few frames, including during the Chalice.
            const frame = Math.min(fullCycle - elapsed, mixed.length % 20 < 10 ? base : base * 4)
            mixed.push(frame)
            elapsed += frame
        }
        const changed = runCycle(mixed)

        expect(changed.pulses).toBe(reference.pulses)
        expect(changed.advances).toEqual(reference.advances)
    })

    it("keeps cycling without Chalice pulses outside combat", () => {
        const { pulses, advances } = runCycle(framesFor(fullCycle, 1000 / 60), false)

        expect(pulses).toBe(0)
        expect(advances).toEqual(["dragon", "chalice", "archer"])
    })
})

describe("Rokmora constellations", () => {
    it("cycles through archer, dragon, and chalice", () => {
        expect(getNextRokmoraConstellation("archer")).toBe("dragon")
        expect(getNextRokmoraConstellation("dragon")).toBe("chalice")
        expect(getNextRokmoraConstellation("chalice")).toBe("archer")
    })

    it("calculates archer damage from max health and AP", () => {
        const damage = calculateRokmoraArcherDamage(1000, 120)

        expect(Number.isFinite(damage)).toBe(true)
        expect(damage).toBeGreaterThanOrEqual(0)
    })

    it("exposes a finite archer star launch delay", () => {
        expect(Number.isFinite(ROKMORA_ARCHER_STAR_DELAY_MS)).toBe(true)
        expect(ROKMORA_ARCHER_STAR_DELAY_MS).toBeGreaterThan(0)
    })

    it("calculates dragon shield from incoming pre-mitigation damage and armor", () => {
        const incomingDamage = 200
        const shield = calculateRokmoraDragonShield(incomingDamage, 50)

        expect(Number.isFinite(shield)).toBe(true)
        expect(shield).toBeGreaterThanOrEqual(0)
    })

    it("does not create negative dragon shield with negative armor", () => {
        expect(calculateRokmoraDragonShield(200, -25)).toBe(0)
    })

    it("splits chalice healing between wounded allies", () => {
        const maxHealth = 1000
        const pool = calculateRokmoraChaliceHealingPool(maxHealth)

        expect(Number.isFinite(pool)).toBe(true)
        expect(pool).toBeGreaterThanOrEqual(0)
        expect(calculateRokmoraChaliceHealingPerAlly(maxHealth, 1)).toBe(pool)
        expect(calculateRokmoraChaliceHealingPerAlly(maxHealth, 2)).toBe(pool / 2)
    })

    it("returns zero chalice healing when no ally is wounded", () => {
        expect(calculateRokmoraChaliceHealingPerAlly(1000, 0)).toBe(0)
    })
})
