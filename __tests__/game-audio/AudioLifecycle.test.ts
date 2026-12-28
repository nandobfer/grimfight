import { EventEmitter } from "node:events"
import { it, expect, vi, afterEach } from "vitest"
import { AudioDirector, preparation, spatial } from "../../src/game/systems/Audio/AudioDirector"
import { AudioSettings, audioSettings, defaults } from "../../src/game/systems/Audio/AudioSettings"
import { sounds } from "../../src/game/systems/Audio/AudioCatalog"
import { Lifetime } from "../../src/game/tools/Lifetime"
import type { Game } from "../../src/game/scenes/Game"
import type { Creature } from "../../src/game/creature/Creature"

const settle = () => new Promise<void>((done) => setImmediate(done))
function fixture() {
    vi.stubGlobal("window", new EventTarget())
    vi.stubGlobal("document", Object.assign(new EventTarget(), { hasFocus: () => true }))
    const fetch = vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) }))
    vi.stubGlobal("fetch", fetch)
    const node = () => ({ connect: vi.fn(), disconnect: vi.fn() })
    const param = () => ({ value: 0, setTargetAtTime: vi.fn(), cancelScheduledValues: vi.fn() })
    const sources: { onended?: () => void; start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> }[] = []
    const context = Object.assign(new EventTarget(), {
        state: "running",
        currentTime: 0,
        decodeAudioData: vi.fn(async () => ({ length: 100, numberOfChannels: 2 })),
        createDynamicsCompressor: () => ({
            ...node(),
            threshold: param(),
            knee: param(),
            ratio: param(),
            attack: param(),
            release: param(),
        }),
        createGain: () => ({ ...node(), gain: param() }),
        createStereoPanner: () => ({ ...node(), pan: param() }),
        createBufferSource: () => {
            const source = { ...node(), start: vi.fn(), stop: vi.fn() }
            sources.push(source)
            return source
        },
    })
    const events = new EventEmitter(),
        game = { events: new EventEmitter() }
    const actor = Object.assign(new EventEmitter(), {
        name: "megumin",
        x: 5,
        y: 3,
        active: true,
        target: { active: true },
    }) as unknown as Creature
    const scene = {
        events,
        game,
        state: "fighting",
        combatClock: { nowMs: 0, speed: 1 },
        isAdventureReplica: false,
        cameras: { main: { midPoint: actor, worldView: { width: 800 } } },
        sound: { context, destination: node() },
    }
    const director = new AudioDirector(scene as unknown as Game, { hero: actor, focus: () => actor, sees: (p) => p.x >= 0 })
    return { director, context, sources, events, scene, actor, fetch }
}
afterEach(() => {
    AudioDirector.current?.dispose()
    audioSettings.update(defaults, false)
    vi.unstubAllGlobals()
})

it("valida preferências por campo e mantém as mudanças sem acesso ao disco", () => {
    const prefs = new AudioSettings()
    vi.stubGlobal("localStorage", {
        getItem: () => JSON.stringify({ master: 12, combat: -5, muted: "false" }),
        setItem: () => {
            throw Error()
        },
    })
    expect(prefs.read()).toEqual({ ...defaults, master: 12 })
    prefs.update({ muted: true })
    expect(prefs.read().muted).toBe(true)
    prefs.update(defaults)
    expect(prefs.read()).toEqual(defaults)
})

it("mantém o impacto instantâneo e cancela uma preparação junto do modificador", async () => {
    const { director, actor, scene, sources } = fixture()
    const scope = new Lifetime()
    director.emit("explosion", actor, actor)
    await settle()
    expect(sources[0].start).toHaveBeenCalledWith(0, 0.332, undefined)
    director.prepare(actor, 500, scope)
    scene.combatClock.nowMs = 380
    scene.events.emit("preupdate")
    await settle()
    const t = preparation(120, 1)
    expect(t.offset + t.duration).toBeCloseTo(sounds.explosion.impact)
    expect(sources[1].start).toHaveBeenCalledWith(0, t.offset, t.duration)
    scope.dispose()
    expect(sources[1].stop).toHaveBeenCalledOnce()
    expect(scene.events.listenerCount("preupdate")).toBe(0)
})

it("mantém eventos confirmados do anfitrião mesmo silenciado e exclui previsão e origens ocultas", async () => {
    const { director, scene, events, actor, sources } = fixture()
    const send = vi.fn()
    events.on("adventure-action", send)
    audioSettings.update({ muted: true }, false)
    director.emit("arrow", actor, actor, true)
    director.emit("arrowHit", { x: -10, y: 0 }, actor)
    audioSettings.update(defaults, false)
    scene.isAdventureReplica = true
    director.emit("arrow", actor, actor)
    await settle()
    expect(sources).toHaveLength(0)
    expect(send).toHaveBeenCalledExactlyOnceWith(actor, "arrow", { x: 5, y: 3 }, true)
    expect(spatial({ x: 905, y: 3 }, actor, 400, true)).toMatchObject({ pan: 1 })
    expect(spatial({ x: 905, y: 3 }, actor, 400, true).volume).toBeLessThan(spatial(actor, actor, 400, true).volume)
})

it("agrupa contatos e descarta sons bloqueados, pausados e pendentes ao encerrar", async () => {
    const { director, scene, context, events, actor, sources } = fixture()
    context.state = "suspended"
    director.play("slash", actor)
    context.state = "running"
    director.play("block", actor)
    director.play("block", actor)
    await settle()
    expect(sources).toHaveLength(1)
    expect(director.grouped).toBe(1)
    events.emit("pause")
    scene.game.events.emit("pause")
    events.emit("resume")
    director.play("gold")
    await settle()
    expect(sources[0].stop).toHaveBeenCalledOnce()
    expect(sources).toHaveLength(1)
    scene.game.events.emit("resume")
    director.play("arrow", actor)
    events.emit("shutdown")
    await settle()
    expect(sources).toHaveLength(1)
    expect(events.eventNames()).toHaveLength(0)
    expect(scene.game.events.eventNames()).toHaveLength(0)
    expect(AudioDirector.current).toBeUndefined()
})

it("compara variantes, respeita parada e protege vozes de alta prioridade", async () => {
    const { director, sources, actor } = fixture()
    director.preview("arrow", -1, true)
    await settle()
    for (const file of sounds.arrow.files) {
        expect([...director.mixer!.voices][0].file).toBe(file)
        sources.at(-1)!.onended!()
        await settle()
    }
    director.stopPreview()
    expect(director.mixer!.voices.size).toBe(0)
    for (let i = 0; i < sounds.death.limit; i++) director.play("death", { x: i * 150, y: 0 }, actor)
    await settle()
    director.play("death", { x: 900, y: 0 })
    await settle()
    expect(director.mixer!.voices.size).toBe(sounds.death.limit)
    expect([...director.mixer!.voices].every((v) => v.priority === 1)).toBe(true)
})

it("compartilha downloads e permite nova tentativa após falha de rede ou de decodificação", async () => {
    const { director, context, fetch } = fixture()
    const cache = director.mixer!.cache
    await settle()
    fetch.mockClear()
    fetch.mockRejectedValueOnce(Error())
    const file = sounds.arrow.files[1]
    await Promise.all([cache.get(file), cache.get(file)])
    expect(fetch).toHaveBeenCalledOnce()
    expect(cache.status(file)).toBe("falha de rede")
    context.decodeAudioData.mockRejectedValueOnce(Error())
    await cache.get(file, true)
    expect(cache.status(file)).toBe("falha de decodificação")
    await cache.get(file, true)
    expect(cache.status(file)).toBe("pronto")
})
