import { EventEmitter } from "node:events"
import { it, expect, vi } from "vitest"
import { arena, legion, legionImages } from "../support/legionArena"
import { ArenaGeometry } from "../../src/game/systems/Arena/ArenaGeometry"
import { arenas, classic } from "../../src/game/systems/Arena/ArenaPresets"
import { cellToCenter, worldToCell } from "../../src/game/creature/character/BoardPlacement"
import { Formation } from "../../src/game/systems/FallenLegion/FallenLegionFormation"
import { Battlefield } from "../../src/game/systems/FallenLegion/FallenLegionCollision"

function board(preset = classic) {
    const battle = arena()
    const { scene, u, t } = battle
    const { grid, bounds } = new ArenaGeometry(preset)
    scene.arenaBounds = bounds
    Object.assign(scene.grid, { geometry: () => grid, worldToCell: (x: number, y: number) => worldToCell(grid, x, y) })
    const { x, y } = cellToCenter(grid, { col: Math.floor(grid.cols / 2), row: grid.allowedRowStart })
    u.setPosition(x, y)
    u.updateDepth()
    t.setPosition(x, y - grid.cellH)
    return { ...battle, ...legionImages(scene), grid, x, y }
}

for (const preset of arenas) {
    it.each([[0,-1],[1,0],[-1,0],[0,1],[1,1],[-1,-1],[1,-1],[-1,1]])(
        `${preset.id}: materializes both soldiers before moving towards (%i,%i)`,
        (dx, dy) => {
            const { u, t, x, y, grid, cast, visible, l, images } = board(preset)
            t.setPosition(x + dx * grid.cellW, y + dy * grid.cellH)
            cast()
            expect(l.state?.age).toBe(0)
            expect([u.x, u.y]).toEqual([x, y])
            const guards = visible("guard")
            expect(guards).toHaveLength(2)
            expect(guards.map(g => g.depth)).toEqual([u.depth - 0.5, u.depth - 0.5])
            for (const image of images) {
                expect(image.visible).toBe(true)
                expect(image.alpha).toBeGreaterThan(0)
                expect(image.depth).toBeGreaterThan(-2)
                expect(image.depth).toBeLessThan(u.depth)
            }
            const form = new Formation(Battlefield.of(u), l.state!)
            const spears = visible("spear")
            expect(spears).toHaveLength(guards.length)
            form.slots.forEach((p, i) => {
                expect((spears[i].x - p.x) * form.dy).toBeCloseTo((spears[i].y - p.y) * form.dx)
                expect(spears[i].depth).toBeGreaterThan(guards[i].depth)
                expect(visible("dust")[i].depth).toBeGreaterThan(spears[i].depth)
            })
        },
    )
}

it("keeps ranks above the floor through reinforcements, upward march and fade", () => {
    const { u, cast, hit, l, visible, grid } = board()
    u.attributes.power.subtotal += u.baseAbilityPower
    cast()
    const check = () => {
        const s = l.state!
        const form = new Formation(Battlefield.of(u), s)
        const guards = visible("guard")
        expect(guards).toHaveLength(form.slots.length)
        form.slots.forEach((slot, i) => {
            const p = s.phase === "march" || s.phase === "fade" ? form.at(slot, s.phase === "fade" ? legion.advance : s.elapsed) : slot
            const row = worldToCell(grid, p.x, p.y)?.row ?? (p.y < grid.top ? 0 : grid.rows - 1)
            expect(guards[i].depth).toBeCloseTo(row - 0.5)
            expect(guards[i].alpha).toBeGreaterThan(0)
        })
    }
    expect(visible("guard").length).toBeGreaterThan(8)
    check()
    const initial = u.shield
    for (let i = 0; i < 3; i++) {
        const before = visible("guard").length
        hit(initial / 4)
        expect(visible("guard")).toHaveLength(before + 2)
        check()
    }
    hit()
    check()
    l.tick(legion.prepare + legion.advance / 2)
    check()
    l.tick(legion.advance / 2)
    expect(l.state?.phase).toBe("fade")
    check()
    l.tick(legion.fade)
    expect(l.state).toBeUndefined()
    expect(visible("guard")).toHaveLength(0)
})

it("draws while rooted without a target and reuses the pair after retarget and movement", () => {
    const { u, t, x, y, cast, visible, l, grid } = board()
    u.target = undefined
    u.rooted = true
    u.facing = "up"
    cast()
    const pair = visible("guard")
    expect(pair).toHaveLength(2)
    u.target = t
    t.setPosition(x + grid.cellW, y)
    l.tick(16)
    expect(pair[0].y).toBeLessThan(pair[1].y)
    u.rooted = false
    u.setPosition(x, y + (grid.rows - grid.allowedRowStart - 1) * grid.cellH)
    l.tick(16)
    expect(visible("guard")).toEqual(pair)
    for (const g of pair) expect(g.depth).toBeCloseTo(grid.rows - 1.5)
})

it("reuses guard images and disposes all on shutdown", () => {
    const { scene, cast, l, images } = board()
    Object.assign(scene, { events: new EventEmitter() })
    cast()
    const count = images.length
    expect(count).toBeGreaterThanOrEqual(4)
    const pick = vi.spyOn(Phaser.Math.RND, "pick")
    l.tick(12)
    expect(pick).not.toHaveBeenCalled()
    pick.mockRestore()
    expect(images.length).toBe(count)
    scene.events.emit("shutdown")
    for (const image of images) expect(image.destroy).toHaveBeenCalledOnce()
})
