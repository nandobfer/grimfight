import { expect, it, vi } from "vitest"
import { setup } from "../support/bolor"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
it("só decodifica os pacotes do catálogo e das ações atuais", async () => {
    const { AdventureProtocol } = await import("../../src/game/systems/Adventure/Multiplayer/AdventureProtocol")
    const { version } = await import("../../src/game/systems/Adventure/Multiplayer/AdventureLobby")
    const decoder = new AdventureProtocol()
    const receive = (v: string) => decoder.decode(JSON.stringify({ kind: "hello", room: "r", attempt: "a", v, data: "bolor" }), false)
    expect(receive(version.replace("pilots-5", "pilots-4"))).toBeUndefined()
    expect(receive(version.replace("actions-13", "actions-12"))).toBeUndefined()
    expect(receive(version)?.data).toBe("bolor")
})
it("o receptor valida vítima, visibilidade e autoria dos esporos", async () => {
    await import("../../src/game/scenes/Game")
    const { AdventureCombatEvents } = await import("../../src/game/systems/Adventure/Multiplayer/AdventureCombatEvents")
    const { scene, a, z, play } = setup()
    const actors = [a, z]
    expect(CharacterRegistry.has("bolor")).toBe(true)
    const peer = new AdventureCombatEvents(scene, { host: false } as never, actors, new Map(), vi.fn())
    const event = { seq: 1, index: 0, world: 3, point: { x: 10, y: 10 }, action: "action", event: "sporePlant", occurrence: 15, victim: 1 }
    peer.revealAudio(3, new Set(actors))
    peer.receive(event)
    peer.receive({ ...event, seq: 2, victim: undefined })
    peer.receive({ ...event, index: 1, seq: 3 })
    peer.revealAudio(4, new Set([a]))
    peer.receive({ ...event, seq: 4, world: 4 })
    expect(play).toHaveBeenCalledExactlyOnceWith("sporePlant", event.point, a, false, expect.objectContaining({ victim: z }))
    peer.dispose()
})

it("o quadro de cura só admite a própria vítima", async () => {
    const { AdventureCombatEvents } = await import("../../src/game/systems/Adventure/Multiplayer/AdventureCombatEvents")
    const { a, z, scene, play } = setup()
    const peer = new AdventureCombatEvents(scene, { host: false } as never, [a, z], new Map(), vi.fn())
    peer.revealAudio(1, new Set([a, z]))
    const e = { seq: 1, index: 0, world: 1, point: { x: 0, y: 0 }, action: "action", event: "sporeHeal", victim: 0, occurrence: 1 }
    peer.receive(e)
    peer.receive(e)
    peer.receive({ ...e, seq: 2, victim: 1 })
    expect(play).toHaveBeenCalledOnce()
    peer.dispose()
})
