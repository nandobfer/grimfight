import { setup } from "../support/neryssaArena"
import { expect, it, vi } from "vitest"
import { AdventureA10Events } from "../../src/game/systems/Adventure/Multiplayer/AdventureA10Events"
import { LifeTideFx } from "../../src/game/fx/LifeTideFx"

it("convidado ingressa durante o voo, observa a posição e remove a corrente sem simular dano", () => {
    const host = setup(),
        guest = setup()
    const send = new AdventureA10Events(host.scene, [host.unit, host.target])
    const receive = new AdventureA10Events(guest.scene, [guest.unit, guest.target])
    const draw = vi.spyOn(LifeTideFx.prototype, "draw")
    const destroy = vi.spyOn(LifeTideFx.prototype, "destroy")
    host.refill()
    host.tick(32)
    const frame = send.capture()
    expect(frame.tides).toHaveLength(1)
    draw.mockClear()
    receive.apply(frame)
    expect(draw).toHaveBeenCalledWith(frame.tides![0])
    expect(guest.unit.currents.size).toBe(0)
    host.unit.visible = false
    receive.apply(send.capture())
    expect(destroy).toHaveBeenCalledOnce()
    host.unit.visible = true
    for (let i = 0; i < 3; i++) {
        host.tick()
        receive.apply(send.capture())
        guest.tick()
    }
    expect(host.target.health).toBeLessThan(host.target.maxHealth)
    expect(guest.target.health).toBe(guest.target.maxHealth)
    expect(guest.unit.shield).toBe(0)
    send.dispose()
    receive.dispose()
    expect(guest.events.listenerCount("tide-impact")).toBe(0)
})
