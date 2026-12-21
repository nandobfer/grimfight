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

    it("splits active traits into pages that never overflow and keeps every effect whole", () => {
        const font = 10
        for (const [width, height] of [
            [150, 60],
            [150, 120],
            [222, 240],
            [260, 400],
        ]) {
            const pages = traitPages(twelve, width, height, font)
            const entries = pages.flat()
            // Traits keep their order; a long effect may continue on the next page.
            expect([...new Set(entries.map((e) => e.trait.name))]).toEqual(activeTraits(twelve).map((t) => t.name))
            for (const t of activeTraits(twelve)) {
                const parts = entries.filter((e) => e.trait === t)
                expect(parts.map((e) => e.lines.join(" ")).join(" ")).toBe(t.effect)
                expect(parts.map((e) => e.continued)).toEqual(parts.map((_, i) => i > 0))
            }
            for (const page of pages) {
                expect(new Set(page.map((e) => e.trait.name)).size).toBe(page.length)
                for (const entry of page) {
                    expect(entry.y + entry.height).toBeLessThanOrEqual(height)
                    expect(entry.height).toBe((traitRow.title + entry.lines.length * traitRow.line) * font)
                    for (const line of entry.lines) expect(line.length * font * 0.58).toBeLessThanOrEqual(width + font)
                }
            }
        }
    })

    it("moves a trait that fits a page whole instead of splitting it", () => {
        const font = 10,
            three = "um dois tres quatro cinco seis sete oito nove dez onze doze treze"
        const list = [trait("A", 2, 1, three), trait("B", 2, 1, three)]
        const lines = wrap(three, Math.floor(100 / (font * 0.58))).length
        const height = (traitRow.title + lines * traitRow.line) * font + (traitRow.title + traitRow.line) * font + traitRow.gap * font
        const pages = traitPages(list, 100, height, font)
        expect(pages.map((page) => page.map((e) => [e.trait.name, e.continued]))).toEqual([[["A", false]], [["B", false]]])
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

    it("shows a repeated warning again when a new attempt publishes it, but not on redraws", () => {
        const fade = new MessageFade(),
            text = "Reanime os aliados ou aguarde a reconexão."
        expect(fade.show(text, false, 0, 1)).toBe(true)
        expect(fade.show(text, false, messageDuration, 1)).toBe(false)
        // Redraws with the same publication keep it hidden.
        expect(fade.show(text, false, messageDuration * 2, 1)).toBe(false)
        // The next failed attempt publishes it again with a new id and a fresh duration.
        expect(fade.show(text, false, messageDuration * 3, 2)).toBe(true)
        expect(fade.expiry(messageDuration * 3)).toBe(messageDuration * 4)
        expect(fade.show(text, false, messageDuration * 4 - 1, 2)).toBe(true)
        expect(fade.show(text, false, messageDuration * 4, 2)).toBe(false)
    })
})

it("recognises fallen allies by their published state", () => {
    expect(fallen({ state: fallenState })).toBe(true)
    expect(fallen({ state: "Seguindo" })).toBe(false)
})
