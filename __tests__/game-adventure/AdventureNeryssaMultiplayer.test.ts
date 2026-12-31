import { setup } from "../support/neryssaArena"
import { expect, it, vi } from "vitest"
import { AdventureA10Events } from "../../src/game/systems/Adventure/Multiplayer/AdventureA10Events"
import { LifeTideFx, LifeTideImpactFx } from "../../src/game/fx/LifeTideFx"
import { AdventureCombatEvents } from "../../src/game/systems/Adventure/Multiplayer/AdventureCombatEvents"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"

it("mantém o rastro visto pelo aliado após a morte e descarta na última chegada", () => {
    const host = setup(),
        guest = setup()
    const ally = host.arena.addPlayer(CharacterRegistry.create("jacrost", host.scene, "ally"), 310, 245)
    const send = new AdventureA10Events(host.scene, [host.unit, host.target, ally], (p) => ally.active && p.y >= 0)
    const receive = new AdventureA10Events(guest.scene, [guest.unit, guest.target])
    host.refill()
    expect(send.capture().tides).toHaveLength(0)
    host.tick(100)
    receive.apply(send.capture())
    host.unit.takeDamage(host.unit.maxHealth * 10, host.target, "cold")
    host.unit.setVisible(false)
    expect(host.unit.active).toBe(false)
    const draw = vi.spyOn(LifeTideFx.prototype, "draw")
    const destroy = vi.spyOn(LifeTideFx.prototype, "destroy")
    host.tick(10)
    draw.mockClear()
    receive.apply(send.capture())
    expect(draw).toHaveBeenCalledOnce()
    expect(destroy).not.toHaveBeenCalled()
    host.tick()
    receive.apply(send.capture())
    host.tick()
    receive.apply(send.capture())
    expect(ally.shield).toBeGreaterThan(0)
    expect(destroy).not.toHaveBeenCalled()
    host.tick()
    destroy.mockClear()
    receive.apply(send.capture())
    expect(destroy).toHaveBeenCalledOnce()
    receive.dispose()
    send.dispose()
})

it("aplicar shots e efeitos A10 juntos mostra uma única bolha e limpa no encerramento", () => {
    const host = setup(),
        guest = setup()
    const send = new AdventureA10Events(host.scene, [host.unit, host.target])
    const receive = new AdventureA10Events(guest.scene, [guest.unit, guest.target])
    const effects = (scene: typeof host.scene) => Array.from(scene.perRoundFx as unknown as Set<LifeTideImpactFx>)
    Object.assign(host.scene.perRoundFx, { getChildren: () => effects(host.scene) })
    Object.assign(host.scene, { camera: { id: 1 }, children: { list: [] } })
    const displayed = new Map<Phaser.GameObjects.Sprite, { x: number; y: number }>()
    const wire = ({ scene, unit, target }: typeof host) =>
        new AdventureCombatEvents(scene, { host: scene === host.scene, send: vi.fn() } as never, [unit, target], displayed, vi.fn())
    const capture = wire(host),
        playback = wire(guest)
    host.refill()
    host.tick()
    send.capture()
    host.tick()
    const bubble = effects(host.scene).find((o) => o.impactTarget === host.unit)!
    expect(host.unit.shield).toBeGreaterThan(0)
    for (const fx of effects(host.scene)) Object.assign(fx, { texture: { key: fx.sprite }, frame: { name: 0 } })
    const textures = guest.scene.textures
    Object.assign(guest.scene, { textures: { exists: () => true, get: () => ({ has: () => true }) } })
    playback.apply(capture.capture().filter((s) => s[1] === bubble.sprite))
    Object.assign(guest.scene, { textures })
    receive.apply(send.capture())
    const bubbles = effects(guest.scene).filter((o) => o.sprite === bubble.sprite)
    expect(displayed.size + bubbles.length).toBe(1)
    playback.apply([])
    guest.events.emit("shutdown")
    expect(bubbles.every((o) => !o.active)).toBe(true)
    expect(displayed.size).toBe(0)
    playback.dispose()
    capture.dispose()
    receive.dispose()
    send.dispose()
})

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
    host.target.visible = false
    receive.apply(send.capture())
    expect(destroy).toHaveBeenCalledOnce()
    host.target.visible = true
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
