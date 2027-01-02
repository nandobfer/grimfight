import { it, expect, vi } from "vitest"
import { readFileSync } from "node:fs"
import { FakeAnimationManager } from "../support/fakeAnimationManager"
import { EffectVisualRegistry, arrowVisual, fireVisuals, holyVisuals, lightningVisuals, magicShieldVisual, necromancyVisuals, poisonVisuals, snowVisuals, soulKnifeVisual, vaniaVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"
import { urielVisuals, natureVisuals, chichiVisuals, ragnarosVisuals, nalaVisuals, shadowStepVisuals, ednoVisuals, antonioVisuals, soritaVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"
import { maricuriVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"
import { dranhoVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"
import { rokmoraVisuals, robiltonVisuals, rodolfoVisuals, slimeVisuals, physicalImpactVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"
import { feralThreatVisual } from "../../src/game/fx/visual/EffectVisualRegistry"
import { adventureLootVisuals, artifactVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"
import { ExplosionDamageWindow, EXPLOSION_WINDOW_MS } from "../../src/game/fx/ExplosionDamageWindow"
import { applyFireBounds, explosionBounds, fireballBounds } from "../../src/game/fx/FireCombatGeometry"
import { Preloader } from "../../src/game/scenes/Preloader"
import { iagoWhirlwindVisual } from "../../src/game/fx/visual/EffectVisualRegistry"
import { silviaVisuals } from '../../src/game/fx/visual/EffectVisualRegistry'
import { paladinVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"
import { shadowVisuals, silkVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"

vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)
vi.mock("../../src/game/creature/CharacterRegistry", () => ({ CharacterRegistry: { preloadVisuals() {} } }))
vi.mock("../../src/game/creature/monsters/MonsterRegistry", () => ({ MonsterRegistry: { preloadVisuals() {} } }))
vi.mock("../../src/game/systems/Items/ItemRegistry", () => ({ ItemRegistry: { entries: () => [] } }))

it("loads each electric atlas once and skips resident textures", () => {
    const resident = new Set<string>()
    const atlas = vi.fn((key: string) => resident.add(key))
    const scene = { textures: { exists: (key: string) => resident.has(key) }, load: { atlas } }
    EffectVisualRegistry.preload(scene as never)
    EffectVisualRegistry.preload(scene as never)
    for (const { textureKey } of Object.values(lightningVisuals)) {
        expect(atlas.mock.calls.filter(([key]) => key === textureKey)).toHaveLength(1)
    }
})

it("matches the nine legacy frames at 15 FPS regardless of the new smoke duration", () => {
    const legacy = JSON.parse(readFileSync("docs/evidence/gri-107/combat-before.json", "utf8")).bounds.explosion
    expect(EXPLOSION_WINDOW_MS).toBe((1000 * legacy.frames) / legacy.rate)
})

it.each([[20, 31], [25, 25], [1000 / 60, 36], [1000 / 30, 18]])("keeps the last legacy physics step at %d ms", (delta, close) => {
    const window = new ExplosionDamageWindow<object>()
    for (let i = 1; i < close; i++) window.advance(delta)
    expect(window.accept({}, {})).toBe(true)
    window.advance(delta)
    expect(window.accept({}, {})).toBe(false)
})

it("isolates secondary hits per cast, including reentry and overlap through both groups", () => {
    const a = {},
        b = {},
        c = {},
        one = new ExplosionDamageWindow<object>(),
        two = new ExplosionDamageWindow<object>()
    expect(one.accept(a, a)).toBe(false)
    expect(one.accept(b, a)).toBe(true)
    expect(one.accept(b, a)).toBe(false)
    expect(two.accept(b, a)).toBe(true)
    one.advance(0)
    one.advance(EXPLOSION_WINDOW_MS - 1)
    expect(one.accept(b, a)).toBe(false)
    expect(one.accept(c, a)).toBe(true)
    one.advance(1)
    // After a 599 ms catch-up the legacy accumulator is just short of its final tick.
    expect(one.active).toBe(true)
    one.advance(1)
    expect(one.accept({}, a)).toBe(false)
    expect(two.accept(c, a)).toBe(true)
})

it.each([
    [explosionBounds, -69.125, -65, 55.3, 52],
    [fireballBounds, -4.37325, -2.80875, 8.7465, 5.6175],
] as const)("preserves measured Arcade bounds at arbitrary resolution: %j", (bounds, x, y, w, h) => {
    for (const scale of [0.25, 0.65 / 2, 0.65, 1, 2.5]) {
        const sprite = { displayOriginX: 92, displayOriginY: 51, scaleX: scale, scaleY: scale, setSize: vi.fn(), setOffset: vi.fn() }
        applyFireBounds(sprite as unknown as Phaser.Physics.Arcade.Sprite, bounds)
        const [dx, dy] = sprite.setOffset.mock.calls[0],
            [width, height] = sprite.setSize.mock.calls[0]
        expect((dx - 92) * scale).toBeCloseTo(x, 8)
        expect((dy - 51) * scale).toBeCloseTo(y, 8)
        expect(width * scale).toBeCloseTo(w, 8)
        expect(height * scale).toBeCloseTo(h, 8)
    }
})

it("preloads registered atlases once through the scene, never the retired sheets", () => {
    const scene = new Preloader()
    const cached = new Set<string>()
    const load = { setPath: vi.fn(), atlas: vi.fn(), image: vi.fn(), svg: vi.fn(), spritesheet: vi.fn() }
    Object.assign(scene, { load, textures: { exists: (key: string) => cached.has(key) } })
    const requests = () => Object.entries(load).flatMap(([method, spy]) =>
        spy.mock.calls.map(args => [method, ...args]))
    scene.preload()
    expect(load.setPath).toHaveBeenCalledWith("assets")
    expect(load.spritesheet.mock.calls.filter(([key])=>key==='goldcoin')).toEqual([["goldcoin", expect.stringMatching(/^ui\/gold-coin\.png\?v=./), {frameWidth:64,frameHeight:64}]])
    cached.add('goldcoin')
    const keys = load.atlas.mock.calls.map(([key]) => key)
    expect(new Set(keys).size).toBe(keys.length)
    expect(requests().filter(([, key]) => key === "blood")).toEqual([])
    expect(requests().some(([, key, path]) => key === "death_particles" || path === "particles/death_particles.png")).toBe(false)
    expect(requests().some(([, key]) => key === "fx-torch")).toBe(false)
    expect(requests().some(([, key]) => key === "poison_magic")).toBe(false)
    for (const retired of ["thunder", "wind", "wind2", "purple_channeling", "explosive_pumpkin"]) {
        expect(requests().some(([, key]) => key === retired)).toBe(false)
    }
    expect(poisonVisuals.gas).toMatchObject({ id: "saulo-poison-gas", textureKey: "fx-saulo-poison-gas", purpose: "field" })
    expect(poisonVisuals.gasFront).toMatchObject({ id: "saulo-poison-gas-front", textureKey: "fx-saulo-poison-gas-front", purpose: "field" })
    const { inventory, runtimeRgba } = JSON.parse(readFileSync("docs/evidence/gri-107/inventory.json", "utf8")) as {
        inventory: Record<string, { w: number; h: number }>
        runtimeRgba: number
    }
    const pages = load.atlas.mock.calls.map(([, path]) => String(path)).filter(path => path.startsWith("particles/rig/"))
    expect(pages.sort()).toEqual(Object.keys(inventory).map(id => `particles/rig/${id}.png?v=dev`).sort())
    expect(runtimeRgba).toBe(Object.values(inventory).reduce((sum, page) => sum + page.w * page.h * 4, 0))
    const fireBytes = Object.values(fireVisuals).reduce((sum,{id}) => sum + inventory[id].w * inventory[id].h * 4,0)
    expect(fireBytes).toBeLessThanOrEqual(30 * 1024 ** 2)
    for (const [key, id] of [
        ...Object.values(poisonVisuals).map(v => [v.textureKey, v.id]), ["magic_shield", "magic-shield"],
        ...Object.values(necromancyVisuals).map(v => [v.textureKey, v.id]),
        ["fx-froststrike", "froststrike"], ["fx-froststrike-wide", "froststrike-wide"], ["fx-icespike", "icespike"],
        ["fx-freezing-nova", "freezing-nova"],
        ["fx-froststrike-rim", "froststrike-rim"], ["fx-snowball", "snowball"], ["fx-protective-frost", "protective-frost"],
        ["fx-soul-knife", "soul-knife"], ["fx-arrow", "arrow"],
        ["fx-crossbow-flash", "crossbow-flash"], ["fx-silver-bolt-flash", "silver-bolt-flash"], ["fx-silver-bolt", "silver-bolt"],
        ["holybolt", "holybolt"], ["holy_beam", "holy-heal"], ["fx-holyhit", "holy-hit"],
        ["fx-divine-fervor","divine-fervor"],
        ["holy_shield", "holy-shield"], ["fx-holy-shield-aura", "holy-shield-aura"],
        ["holy_swords", "holy-swords"], ["holy_cross", "holy-cross"],
        ["fx-druid-mist", "druid-mist"], ["fx-nature-heal", "nature-heal"], ["fx-rake-bite", "rake-bite"], ["fx-bear-cleave", "bear-cleave"],
        ...Object.values(chichiVisuals).map(v => [v.textureKey, v.id]),
        ...Object.values(fireVisuals).map(v => [v.textureKey, v.id]),
        ...Object.values(ragnarosVisuals).map(v => [v.textureKey, v.id]),
        ...Object.values(nalaVisuals).map(v => [v.textureKey, v.id]),
        ...Object.values(silviaVisuals).map(v => [v.textureKey, v.id]),
        ...Object.values(shadowStepVisuals).map(v => [v.textureKey, v.id]),
        [iagoWhirlwindVisual.textureKey, iagoWhirlwindVisual.id],
        ...Object.values(urielVisuals).map(v => [v.textureKey, v.id]),
        ...Object.values(ednoVisuals).map(v => [v.textureKey, v.id]),
        ...Object.values(antonioVisuals).map(v => [v.textureKey, v.id]),
        ...soritaVisuals.map(v => [v.textureKey, v.id]),
        ...Object.values(maricuriVisuals).map(v => [v.textureKey, v.id]),
        ...Object.values(dranhoVisuals).map(v => [v.textureKey, v.id]),
        ...Object.values(rokmoraVisuals).map(v => [v.textureKey, v.id]),
        ...Object.values(robiltonVisuals).map(v => [v.textureKey, v.id]),
        ...Object.values(rodolfoVisuals).map(v => [v.textureKey, v.id]),
        ...Object.values(slimeVisuals).map(v => [v.textureKey, v.id]),
        ...Object.values(physicalImpactVisuals).map(v => [v.textureKey, v.id]),
        [feralThreatVisual.textureKey, feralThreatVisual.id],
        ...Object.values(artifactVisuals).map(v => [v.textureKey, v.id]),
        ...Object.values(adventureLootVisuals).map(v => [v.textureKey, v.id]),
        ...[...shadowVisuals.values(), ...Object.values(silkVisuals)].map(v => [v.textureKey, v.id]),
    ]) {
        expect(requests().filter(([, name]) => name === key)).toEqual([
            ["atlas", key, `particles/rig/${id}.png?v=dev`, `particles/rig/${id}.json?v=dev`],
        ])
        cached.add(key)
    }
    scene.preload()
    expect(requests().filter(([, key]) => cached.has(key))).toHaveLength(cached.size)
    expect(requests().flat()).not.toContain("particles/arrow.webp")
    expect(requests().flat()).not.toContain("particles/explosive_pumpkin.png")
    expect(requests().some(([, key]) => key === "arrow")).toBe(false)
    for (const key of cached) expect(requests().flat()).not.toContain(`particles/${key}.png`)
    for (const key of ["ice1", "ice_slash", "fog", "heal", "poison_magic", "magic_circle", "levelup_fx", "dark_particles"]) expect(requests().flat()).not.toContain(`particles/${key}.png`)
})

it.each([
    ...Object.values(fireVisuals), ...Object.values(poisonVisuals), ...Object.values(lightningVisuals), arrowVisual, magicShieldVisual,
    ...Object.values(necromancyVisuals), ...Object.values(snowVisuals), soulKnifeVisual, ...Object.values(vaniaVisuals),
    ...Object.values(holyVisuals), ...Object.values(paladinVisuals),
    ...Object.values(natureVisuals),
    ...Object.values(chichiVisuals),
    ...Object.values(ragnarosVisuals),
    ...Object.values(nalaVisuals),
    ...Object.values(silviaVisuals),
    ...Object.values(shadowStepVisuals),
    iagoWhirlwindVisual,
    ...Object.values(urielVisuals),
    ...Object.values(ednoVisuals),
    ...Object.values(antonioVisuals),
    ...soritaVisuals,
    ...Object.values(maricuriVisuals),
    ...Object.values(dranhoVisuals),
    ...Object.values(rokmoraVisuals),
    ...Object.values(robiltonVisuals),
    ...Object.values(rodolfoVisuals),
    ...Object.values(slimeVisuals),
    ...Object.values(physicalImpactVisuals),
    feralThreatVisual,
    ...Object.values(artifactVisuals),
])("shares compatible $id clips and rejects missing frames and incompatible signatures", (visual) => {
    const customData = JSON.parse(readFileSync(`public/assets/particles/rig/${visual.id}.json`, "utf8"))
    const anims = new FakeAnimationManager(),
        texture = { customData, has: (name: string) => name in customData.frames }
    const sprite = {
        scene: { anims, textures: { get: () => texture } },
        setOrigin: vi.fn().mockReturnThis(),
        setScale: vi.fn(),
    } as unknown as Phaser.GameObjects.Sprite
    expect(EffectVisualRegistry.get(visual.textureKey)).toBe(visual)
    const key = visual.createAnimation(sprite)
    expect(sprite.setOrigin).toHaveBeenCalledWith(customData.meta.anchor.x, customData.meta.anchor.y)
    expect(sprite.setScale).toHaveBeenCalledWith(1 / customData.meta.resolution)
    expect(visual.createAnimation(sprite)).toBe(key)
    expect(anims.createCalls).toBe(1)
    const loopingPurposes = ["flight", "storm", "source", "flow", "receiver", "preparation", "empowerment", "body", "incubation", "march",
        "link", "constellation", "orbit", "star", "accretion", "horizon", "infall", "threat"]
    expect(anims.get(key).repeat).toBe(loopingPurposes.includes(visual.purpose) ? -1 : 0)
    expect(anims.get(key).frameRate).toBe(customData.clips.play.fps)
    expect(anims.get(key).frames.map((f) => f.textureFrame)).toEqual(customData.animations.play)
    expect(() => visual.createAnimation(sprite, { yoyo: true })).toThrow(/Conflicting/)
    delete customData.frames[visual.firstFrame]
    expect(() => visual.createAnimation(sprite)).toThrow(/Invalid/)
})
