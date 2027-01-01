import { it, expect, vi } from "vitest"
import { arena, feedback, legion } from "../support/legionArena"
import { Battlefield, radius } from "../../src/game/systems/FallenLegion/FallenLegionCollision"
import { Stun } from "../../src/game/objects/StatusEffect/Stun"
it("classifies the whole face along a merged channel and wall", () => {
    const row = { x: 64, y: 128, width: 128, height: 64 }
    const field = new Battlefield(undefined, { nearby: () => [row], ...{ map: { channels: new Set([9]), width: 4 } } })
    const contact = (x: number) => field.sweep({ x, y: 80 }, { x, y: 150 }, radius(16))
    expect(contact(112)).toMatchObject({ y: 112, solid: false })
    expect(contact(120)).toMatchObject({ y: 112, solid: true })
    expect(contact(150)).toMatchObject({ y: 112, solid: true })
    const diagonal = (x: number) => field.sweep({ x: 96, y: 80 }, { x, y: 144 }, radius(16))
    expect(diagonal(128)).toMatchObject({ x: 112, y: 112, solid: true })
    expect(diagonal(127)).toMatchObject({ x: 111.5, y: 112, solid: false })
    expect(field.sweep({ x: 128, y: 80 }, { x: 96, y: 144 }, radius(16))).toMatchObject({ x: 112, y: 112, solid: false })
    const mirrored = new Battlefield(undefined, { nearby: () => [row], ...{ map: { channels: new Set([10]), width: 4 } } })
    expect(mirrored.sweep({ x: 160, y: 80 }, { x: 128, y: 144 }, radius(16))).toMatchObject({ x: 144, y: 112, solid: true })
})
it("confirms damage, credit and feedback at the initial hit and only crushes on wall contact", () => {
    const run = (wall: boolean, frozen = false) => {
        const { u, t, scene, frame, enemy, cast, hit } = arena()
        t.setPosition(245, 200)
        const outside = enemy(245, 410)
        const untouched = outside.health, hp = t.health
        if (wall) Object.assign(scene, { arenaBounds: { left: 10, right: 295, top: 10, bottom: 500 } })
        t.frozen = frozen
        cast()
        hit()
        const { layers, particles } = feedback(scene)
        const fx = vi.spyOn(scene, "onHitFx")
        const credit = vi.fn()
        u.on("dealt-damage", credit)
        frame(legion.prepare - 1)
        expect(t.health).toBe(hp)
        frame(legion.advance + 1)
        const hits = credit.mock.calls.filter(([target]) => target === t)
        expect(hits).toHaveLength(wall && !frozen ? 2 : 1)
        expect(hp - t.health).toBeCloseTo(hits.reduce((sum, [, damage]) => sum + damage, 0))
        for (const [i, [, damage, type, source]] of hits.entries()) {
            const x = i ? t.x : 245
            expect(damage).toBeGreaterThan(0)
            expect(source).toBe(u.abilityName)
            expect(type).toBe("normal")
            expect(layers.some(p => p.visible && p.value === String(Math.round(damage)) && Math.abs(p.x - x) <= 2 && p.y < 200)).toBe(true)
            expect(particles).toHaveBeenCalledWith(scene, "bone", x, 200, expect.any(Number))
            expect(fx).toHaveBeenCalledWith(type, x, 200, t)
        }
        expect(outside.health).toBe(untouched)
        expect(fx.mock.calls.some(call => call[3] === outside)).toBe(false)
        if (frozen) expect(t.x).toBe(245)
        else expect(t.x).toBeGreaterThan(245)
        expect([...t.statusEffects].some(layer => layer instanceof Stun)).toBe(wall && !frozen)
        vi.restoreAllMocks()
        return hp - t.health
    }
    const free = run(false)
    expect(run(true)).toBeGreaterThan(free)
    expect(run(true, true)).toBeCloseTo(free)
})
it("sweeps the body, distinguishes a door and ignores parallel contact", () => {
    const wall = { x: 100, y: 0, width: 10, height: 200 },
        a = { x: 60, y: 30 },
        b = { x: 400, y: 30 }
    const field = new Battlefield(undefined, [wall])
    expect(field.sweep(a, b, radius(20))).toMatchObject({ x: 80, solid: true })
    expect(field.sweep({ x: 80, y: 30 }, { x: 80, y: 90 }, radius(20)).solid).toBe(false)
    const door = { ...wall, id: 0 }
    expect(new Battlefield(undefined, [door]).sweep(a, b, radius(20))).toMatchObject({ x: 80, solid: false })
})
it("crosses a whole frame, pushes and crushes once, never casts ice", () => {
    const { scene, t, u, cast, hit, l } = arena()
    t.setPosition(245, 200)
    Object.assign(scene, { arenaBounds: { left: 10, right: 295, top: 10, bottom: 500 } })
    const ice = vi.fn()
    u.on("freeze-applied", ice)
    const damage = vi.spyOn(t, "takeDamage"),
        push = vi.spyOn(t, "teleportTo")
    cast()
    hit()
    l.tick(legion.prepare + legion.advance)
    expect(damage).toHaveBeenCalledTimes(2)
    expect(push).toHaveBeenCalledOnce()
    expect(ice).not.toHaveBeenCalled()
    expect(t.frozen).toBe(true)
    expect(u.x).toBe(200)
    new Stun(t, u, legion.stun * 2).start()
    t.status.tick(legion.stun)
    expect(t.frozen).toBe(true)
    t.status.tick(legion.stun)
    expect(t.frozen).toBe(false)
})
it("blocks an abyss without awarding crush and honors an opened door", () => {
    const wall = { x: 64, y: 0, width: 64, height: 64 },
        a = { x: 30, y: 30 },
        b = { x: 180, y: 30 }
    let open = false
    const map = { channels: new Set([1]), width: 4 },
        geo = { map, nearby: () => (open ? [] : [wall]) }
    const field = new Battlefield(undefined, geo)
    expect(field.sweep(a, b, radius(10))).toMatchObject({ x: 54, solid: false })
    open = true
    expect(field.sweep(a, b, radius(10))).toMatchObject({ x: b.x, solid: false })
})
it("keeps ledger layers independent and distinguishes stun from ice", async () => {
    const { u, t } = arena()
    const { Condition } = await import("../../src/game/objects/StatusEffect/Condition")
    const stun = new Stun(t, u, legion.stun)
    stun.start()
    expect(Stun.withoutIce(t)).toBe(true)
    const ice = new Condition({ target: t, user: u, attributes: ["frozen"], values: [true], duration: legion.stun })
    ice.start()
    expect(Stun.withoutIce(t)).toBe(false)
    stun.cancel()
    expect(t.frozen).toBe(true)
    ice.cancel()
    expect(t.frozen).toBe(false)
})
