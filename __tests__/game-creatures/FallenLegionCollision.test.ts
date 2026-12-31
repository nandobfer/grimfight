import { it, expect, vi } from "vitest"
import { arena, legion } from "../support/legionArena"
import { Battlefield, radius } from "../../src/game/systems/FallenLegion/FallenLegionCollision"
import { Stun } from "../../src/game/objects/StatusEffect/Stun"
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
