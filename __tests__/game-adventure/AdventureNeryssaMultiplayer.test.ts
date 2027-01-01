import { setup } from "../support/neryssaArena"
import { expect, it, vi } from "vitest"
import { AdventureA10Events } from "../../src/game/systems/Adventure/Multiplayer/AdventureA10Events"
import { LifeTideFx, LifeTideImpactFx } from "../../src/game/fx/LifeTideFx"
import { tideVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"
import { AdventureCombatEvents } from "../../src/game/systems/Adventure/Multiplayer/AdventureCombatEvents"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"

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

function replication() {
    const host = setup()
    const effects = (scene: typeof host.scene) => Array.from(scene.perRoundFx as unknown as Set<LifeTideImpactFx>)
    Object.assign(host.scene.perRoundFx, { getChildren: () => effects(host.scene) })
    Object.assign(host.scene, { camera: { id: 1 }, children: { list: [] } })
    const wire = ({ scene, unit, target }: typeof host) => {
        const displayed = new Map<Phaser.GameObjects.Sprite, { x: number; y: number }>()
        const combat = new AdventureCombatEvents(
            scene,
            { host: scene === host.scene, send: vi.fn() } as never,
            [unit, target],
            displayed,
            vi.fn(),
        )
        const special = new AdventureA10Events(scene, [unit, target])
        return {
            combat,
            special,
            displayed,
            dispose() {
                combat.dispose()
                special.dispose()
            },
        }
    }
    const sender = wire(host)
    const snapshot = (full = false) => {
        for (const fx of effects(host.scene)) Object.assign(fx, { texture: { key: fx.sprite }, frame: { name: 0 } })
        return { shots: sender.combat.capture(full), special: sender.special.capture() }
    }
    function peer() {
        const guest = setup(),
            receiver = wire(guest)
        const apply = (frame: ReturnType<typeof snapshot>, key: string) => {
            const textures = guest.scene.textures
            Object.assign(guest.scene, { textures: { exists: () => true, get: () => ({ has: () => true }) } })
            receiver.combat.apply(frame.shots.filter((s) => s[1] === key))
            Object.assign(guest.scene, { textures })
            receiver.special.apply(frame.special)
            return [...receiver.displayed.keys(), ...effects(guest.scene).filter((o) => o.sprite === key && o.active)]
        }
        return { apply, dispose: receiver.dispose }
    }
    return { host, snapshot, peer, dispose: sender.dispose }
}

it("replica a dissipação da morte de Neryssa com um aliado vivo", () => {
    const { host, snapshot, peer, dispose } = replication(),
        guest = peer()
    const ally = host.arena.addPlayer(CharacterRegistry.create("jacrost", host.scene, "ally"), 310, 245)
    expect(host.unit.visible).toBe(true)
    host.unit.takeDamage(host.unit.maxHealth * 10, host.target, "cold")
    expect(host.unit.active).toBe(false)
    host.unit.setVisible(false)
    expect(ally.active).toBe(true)
    expect(guest.apply(snapshot(), tideVisuals.burst.textureKey)).toHaveLength(1)
    guest.dispose()
    dispose()
})

it("mostra o restante da explosão quando a vítima viva volta à visão e oculta ao perdê-la", () => {
    const { host, snapshot, peer, dispose } = replication(),
        guest = peer()
    const key = tideVisuals.burst.textureKey
    host.refill()
    host.tick(10)
    host.target.setVisible(false)
    host.tick()
    expect(host.target.health).toBeLessThan(host.target.maxHealth)
    expect(host.target.active).toBe(true)
    expect(guest.apply(snapshot(), key)).toHaveLength(0)

    host.target.setVisible(true)
    host.tick(10)
    const shown = guest.apply(snapshot(), key)
    expect(shown).toHaveLength(1)
    expect(guest.apply(snapshot(true), key)[0]).toBe(shown[0])

    host.target.setVisible(false)
    expect(guest.apply(snapshot(), key)).toHaveLength(0)
    expect(shown[0].active).toBe(false)
    guest.dispose()
    dispose()
})

it("mantém a explosão revelada quando outro golpe mata a vítima à vista", () => {
    const { host, snapshot, peer, dispose } = replication(),
        guest = peer()
    const ally = host.arena.addPlayer(CharacterRegistry.create("jacrost", host.scene, "ally"), 310, 245)
    const survivor = host.arena.addEnemy(MonsterRegistry.create("skeleton", host.scene), 510, 160)
    const key = tideVisuals.burst.textureKey
    host.refill()
    host.tick(10)
    expect([...host.unit.currents][0].target).toBe(host.target)
    host.target.setVisible(false)
    const health = host.target.health
    host.tick()
    expect(host.target.health).toBeLessThan(health)
    expect(host.target.active).toBe(true)
    expect(guest.apply(snapshot(), key)).toHaveLength(0)

    host.target.setVisible(true)
    const [burst] = guest.apply(snapshot(), key)
    expect(burst.active).toBe(true)
    host.target.takeDamage(host.target.maxHealth * 10, ally, "cold")
    expect(host.target.active).toBe(false)
    expect(host.target.visible).toBe(true)
    expect(survivor.active).toBe(true)
    expect(guest.apply(snapshot(), key)[0]).toBe(burst)
    expect(guest.apply(snapshot(true), key)[0]).toBe(burst)
    host.target.setVisible(false)
    expect(guest.apply(snapshot(), key)).toHaveLength(0)
    guest.dispose()
    dispose()
})

it.each([true, false])("preserva a visibilidade no instante do impacto letal da Maré (visível: %s)", (visible) => {
    const { host, snapshot, peer, dispose } = replication(),
        guest = peer()
    host.arena.addEnemy(MonsterRegistry.create("skeleton", host.scene), 510, 160)
    host.target.health = 1
    host.refill()
    host.tick(10)
    expect([...host.unit.currents][0].target).toBe(host.target)
    host.target.setVisible(visible)
    host.tick()
    expect(host.target.active).toBe(false)
    const key = tideVisuals.burst.textureKey
    const frame = snapshot()
    expect(frame.shots.filter((s) => s[1] === key)).toHaveLength(visible ? 1 : 0)
    expect(guest.apply(frame, key)).toHaveLength(visible ? 1 : 0)
    host.target.setVisible(!visible)
    expect(guest.apply(snapshot(true), key)).toHaveLength(visible ? 1 : 0)
    guest.dispose()
    dispose()
})

it("sincronização privada preserva a bolha para todos sem duplicar no quadro seguinte", () => {
    const { host, snapshot, peer, dispose } = replication(),
        connected = peer(),
        joining = peer()
    const key = tideVisuals.bubble.textureKey
    host.refill()
    host.tick()
    snapshot()
    host.tick()
    expect(host.unit.shield).toBeGreaterThan(0)
    const first = joining.apply(snapshot(true), key)
    expect(first).toHaveLength(1)
    const shared = snapshot()
    const others = connected.apply(shared, key)
    expect(others).toHaveLength(1)
    const again = joining.apply(shared, key)
    expect(again).toHaveLength(1)
    expect(again[0]).toBe(first[0])
    host.events.emit("shutdown")
    const ended = snapshot()
    for (const guest of [joining, connected]) {
        expect(guest.apply(ended, key)).toHaveLength(0)
        guest.dispose()
    }
    expect(first[0].active).toBe(false)
    expect(others[0].active).toBe(false)
    dispose()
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
