import { describe, expect, it } from "vitest"
import {
    activeTraits,
    blinkAlpha,
    fallen,
    fallenState,
    MessageFade,
    messageDuration,
    traitBlink,
    traitPages,
    traitRises,
    traitRow,
    traitSummary,
    wrap,
    type TraitRow,
} from "../../src/game/systems/Adventure/AdventureHudPresentation"

const trait = (name: string, count: number, stage: number, effect = "Efeito curto", next?: number): TraitRow => ({ name, count, stage, next, effect })

describe("trait list", () => {
    const long = "Aliados deste trait recebem um bônus bastante longo de atributos que precisa quebrar em várias linhas dentro do painel compacto"
    const twelve = Array.from({ length: 12 }, (_, i) => trait("Trait" + i, 2 + (i % 3), 1 + (i % 2), i % 2 ? long : "Curto", 4))

    it("splits active traits into pages that never overflow and lists each one exactly once", () => {
        const font = 10
        for (const [width, height] of [
            [150, 120],
            [222, 240],
            [260, 400],
        ]) {
            const pages = traitPages(twelve, width, height, font)
            const names = pages.flatMap((page) => page.map((e) => e.trait.name))
            expect(names).toEqual(activeTraits(twelve).map((t) => t.name))
            for (const page of pages)
                for (const entry of page) {
                    expect(entry.y + entry.height).toBeLessThanOrEqual(height)
                    expect(entry.height).toBe((traitRow.title + entry.lines.length * traitRow.line) * font)
                    for (const line of entry.lines) expect(line.length * font * 0.58).toBeLessThanOrEqual(width + font)
                }
        }
    })

    it("ignores inactive traits and summarises the active ones", () => {
        const list = [trait("Noble", 2, 1, "x", 4), trait("Druid", 1, 0, "y", 2)]
        expect(activeTraits(list).map((t) => t.name)).toEqual(["Noble"])
        expect(traitSummary(list)).toBe("Noble 2 / 4")
        expect(traitPages(list, 200, 200, 10).flat().map((e) => e.trait.name)).toEqual(["Noble"])
        expect(traitSummary([])).toBe("Nenhum trait ativo")
    })

    it("wraps words without losing text", () => {
        const lines = wrap(long, 20)
        expect(lines.join(" ")).toBe(long)
        for (const line of lines) expect(line.length).toBeLessThanOrEqual(20)
        expect(wrap("abcdefghijklmnopqrstuvwxyz", 10).join("")).toBe("abcdefghijklmnopqrstuvwxyz")
    })

    it("blinks only when a trait rises after the first reading", () => {
        const base = [trait("Noble", 2, 1), trait("Druid", 1, 0)]
        expect(traitRises(undefined, base)).toBe(false)
        expect(traitRises(base, base)).toBe(false)
        expect(traitRises(base, [trait("Noble", 4, 2), trait("Druid", 1, 0)])).toBe(true)
        expect(traitRises(base, [trait("Noble", 2, 1), trait("Druid", 2, 1)])).toBe(true)
        expect(traitRises(base, [trait("Noble", 1, 0), trait("Druid", 1, 0)])).toBe(false)
        expect(traitRises(base, [...base, trait("Arcanist", 2, 1)])).toBe(true)
    })

    it("fades the blink out within its duration", () => {
        expect(blinkAlpha(0)).toBe(0)
        expect(blinkAlpha(-1)).toBe(0)
        expect(blinkAlpha(traitBlink.duration)).toBeGreaterThan(0)
        for (let t = 1; t <= traitBlink.duration; t += 17) {
            expect(blinkAlpha(t)).toBeGreaterThanOrEqual(0)
            expect(blinkAlpha(t)).toBeLessThanOrEqual(traitBlink.alpha)
        }
    })
})

describe("messages", () => {
    it("keeps persistent messages and fades warnings once", () => {
        const fade = new MessageFade()
        expect(fade.show("Reanimando · 10%", true, 0)).toBe(true)
        expect(fade.show("Reanimando · 10%", true, messageDuration * 10)).toBe(true)
        expect(fade.expiry(messageDuration * 10)).toBeUndefined()
        expect(fade.show("Itens no chão serão perdidos.", false, 1000)).toBe(true)
        expect(fade.expiry(1000)).toBe(1000 + messageDuration)
        expect(fade.show("Itens no chão serão perdidos.", false, 1000 + messageDuration - 1)).toBe(true)
        expect(fade.show("Itens no chão serão perdidos.", false, 1000 + messageDuration)).toBe(false)
        expect(fade.expiry(1000 + messageDuration)).toBeUndefined()
        // A new text shows again; the same text only after it stops being published.
        expect(fade.show("Entrada bloqueada", false, 50000)).toBe(true)
        expect(fade.show("", false, 50001)).toBe(false)
        expect(fade.show("Entrada bloqueada", false, 50002)).toBe(true)
    })
})

it("recognises fallen allies by their published state", () => {
    expect(fallen({ state: fallenState })).toBe(true)
    expect(fallen({ state: "Seguindo" })).toBe(false)
})
