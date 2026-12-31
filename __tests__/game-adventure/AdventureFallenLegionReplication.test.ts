import { it, expect, vi } from "vitest"
import { arena } from "../support/legionArena"
import { AdventureFallenLegion } from "../../src/game/systems/Adventure/Multiplayer/AdventureFallenLegion"
import { FallenLegionFx } from "../../src/game/fx/FallenLegionFx"
import type { DungeonGeometry } from "../../src/game/systems/Adventure/Dungeon/DungeonGeometry"
it("reconciles visible compact state, hides on omission and never invokes combat", () => {
    const host = arena()
    host.cast()
    const guest = arena(),
        net = new AdventureFallenLegion()
    const frame = JSON.parse(JSON.stringify(net.capture([host.u])))
    const draw = vi.spyOn(FallenLegionFx.prototype, "draw"),
        destroy = vi.spyOn(FallenLegionFx.prototype, "destroy")
    const apply = (visible: boolean) =>
        net.apply(frame, [guest.u], new Set(visible ? [guest.u] : []), { nearby: () => [] } as unknown as DungeonGeometry)
    apply(true)
    apply(false)
    expect(destroy).toHaveBeenCalledOnce()
    apply(true)
    frame[0].count = Infinity
    apply(true)
    expect(draw).toHaveBeenCalledTimes(2)
    expect(guest.l.active).toBe(false)
    expect(guest.u.shield).toBe(0)
    net.dispose()
    vi.restoreAllMocks()
})
