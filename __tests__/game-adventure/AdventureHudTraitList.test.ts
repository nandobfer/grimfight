import { it, expect, vi } from "vitest"
const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis, { Phaser: createPhaserRuntimeStub() }).Phaser
})
vi.mock(
    "phaser",
    () =>
        new Proxy(
            { __esModule: true },
            { get: (o, k) => (k === "default" ? runtime : k in o ? Reflect.get(o, k) : Reflect.get(runtime, k)), has: () => true },
        ),
)
import { hudLayout, partyLayout, traitLayout, traitListArea, traitPanel } from "../../src/game/systems/Adventure/AdventureHudLayout"
import { traitPages } from "../../src/game/systems/Adventure/AdventureHudPresentation"
import { synergies } from "../../src/game/systems/Adventure/Party/AdventureTraits"

// Megumin with Fandral activates Incendiary, whose effect is the longest in this group.
const group = ["megumin", "lizwan", "frank", "fandral", "lucio", "silvia"]
const sizes = [[320, 568], [390, 844], [568, 320], [844, 390], ...Array.from({ length: 447 - 310 + 1 }, (_, i) => [320, 310 + i])]

it.each(sizes)("keeps every active effect readable in the trait list with a full party at %i × %i", (w, h) => {
    const traits = synergies(group)
    const active = traits.filter((t) => t.stage)
    expect(active.some((t) => t.name === "Incendiary")).toBe(true)
    const l = hudLayout(w, h, true)
    const r = traitPanel(l, traitLayout(l, partyLayout(l, 5).next).pill)
    const font = Math.max(10, Math.round(10 * l.s))
    for (const pager of [false, true]) {
        const box = traitListArea(r, l.s, pager)
        const entries = traitPages(traits, box.width, box.height, font).flat()
        for (const t of active)
            expect(entries.filter((e) => e.trait.name === t.name).flatMap((e) => e.lines).join(" "), `${t.name} ${pager}`).toBe(
                t.effect.split(/\s+/).filter(Boolean).join(" "),
            )
        for (const e of entries) expect(e.y + e.height).toBeLessThanOrEqual(box.height)
    }
})
