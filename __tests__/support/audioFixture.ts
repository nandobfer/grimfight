import { EventEmitter } from "node:events"
import { vi } from "vitest"
import { AudioDirector } from "../../src/game/systems/Audio/AudioDirector"
import type { Game } from "../../src/game/scenes/Game"
import type { Creature } from "../../src/game/creature/Creature"

export const settle = () => new Promise<void>((done) => setImmediate(done))
export function fixture(sees: (p: {x:number;y:number}, surface?:boolean)=>boolean = p=>p.x>=0) {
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
    const director = new AudioDirector(scene as unknown as Game, { hero: actor, focus: () => actor, sees })
    return { director, context, sources, events, scene, actor, fetch }
}
