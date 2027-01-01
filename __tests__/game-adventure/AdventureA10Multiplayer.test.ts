import { it, expect, vi } from "vitest"
const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis, { Phaser: createPhaserRuntimeStub() }).Phaser
})
vi.mock(
    "phaser",
    () =>
        new Proxy(
            { __esModule: true },
            { get: (o, k) => (k === "default" ? runtime : k in o ? Reflect.get(o, k) : Reflect.get(runtime, k)), has: () => true },
        ),
)
import { AdventureA10Events } from "../../src/game/systems/Adventure/Multiplayer/AdventureA10Events"
import { AdventureCombatEvents } from "../../src/game/systems/Adventure/Multiplayer/AdventureCombatEvents"
import { createCreatureScene } from "../support/creatureWorld"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import type { SkeletonCryomancer } from "../../src/game/creature/monsters/SkeletonCryomancer"
import { cryomancerBlizzard } from "../../src/game/systems/MonsterAttacks/CryomancerBlizzardBalance"
import { createTowerAbilityArena } from "../support/towerAbilityArena"

it("o convidado aplica resultados em ordem uma única vez e nunca rola Destiny", () => {
    const { scene } = createCreatureScene({ state: "fighting", events: new Phaser.Events.EventEmitter() })
    const u = CharacterRegistry.create("rodolfo", scene, "p")
    const roll = vi.spyOn(u, "rollDestiny"),
        show = vi.fn()
    scene.events.on("adventure-result", show)
    const remote = new AdventureCombatEvents(scene, { host: false } as never, [u], new Map(), vi.fn())
    for (const seq of [1, 1, 3, 2]) remote.receive({ action: "result", index: 0, seq, outcome: { kind: "fate", roll: seq } })
    expect(show.mock.calls.map(([, o]) => o.roll)).toEqual([1, 3])
    expect(roll).not.toHaveBeenCalled()
})

it("o convidado desenha o aviso da Nevasca de um Criomante invocado onde o anfitrião anunciou e o apaga ao fim ou sem a invocação", () => {
    // Host: a summoned Cryomancer casts its Nevasca by mana in a real combat.
    const host = createTowerAbilityArena()
    const owner = host.spawn("zombie", "player", 60, 200)
    owner.manaLocked = true
    const victim = host.spawn("zombie", "enemy", 260, 300)
    victim.manaLocked = true
    const summoned = MonsterRegistry.create("skeleton_cryomancer", host.scene) as SkeletonCryomancer
    host.playerTeam.minions.add(summoned)
    host.record(summoned)
    summoned.refreshStats()
    summoned.teleportTo(120, 300)
    Object.assign(summoned, { master: owner, id: "summon:3", visible: true })
    summoned.target = victim
    const sender = new AdventureA10Events(host.scene, [owner])
    for (let i = 0; i < 2000 && !summoned.blizzard.active; i++) {
        host.frame()
        if (summoned.attacking) host.playAnimation(summoned)
    }
    expect(summoned.blizzard.active).toBe(true)
    host.advance(300)
    const announced = structuredClone(summoned.blizzard.warning!)

    // Guest: presentation objects only, recorded.
    const { scene } = createCreatureScene({ state: "fighting" })
    const guestOwner = CharacterRegistry.create("zairon", scene, "p")
    const made = () => {
        const calls: unknown[][] = []
        const object: Record<string, unknown> = new Proxy({}, {
            get: (_, key) => (key === "calls" ? calls : (...args: unknown[]) => (calls.push([key, ...args]), object)),
        })
        return object as Record<string, unknown> & { calls: unknown[][] }
    }
    const rings: ReturnType<typeof made>[] = []
    Object.assign(scene, {
        textures: { exists: () => true, get: () => ({ has: () => true }) },
        add: { sprite: made, rectangle: made, graphics: () => (rings.push(made()), rings.at(-1)) },
    })
    const guest = new AdventureA10Events(scene, [guestOwner])
    const frame = JSON.parse(JSON.stringify(sender.capture()))
    expect(frame.minions).toHaveLength(1)
    guest.apply(frame)
    expect(rings).toHaveLength(1)
    const { x, y } = announced.points[0]
    expect(rings[0].calls).toContainEqual(["fillCircle", x, y, cryomancerBlizzard.radius])
    expect(rings[0].calls).toContainEqual(["strokeCircle", x, y, cryomancerBlizzard.radius])
    expect(rings[0].calls).toContainEqual(["strokeCircle", x, y, cryomancerBlizzard.radius * (1 - announced.remaining / announced.duration)])

    // The warning ends on the host: the next frame carries none and the guest drops its ring.
    host.advance(cryomancerBlizzard.warning)
    expect(summoned.blizzard.active).toBe(false)
    guest.apply(JSON.parse(JSON.stringify(sender.capture())))
    expect(rings[0].calls.some((c) => c[0] === "destroy")).toBe(true)
    expect(guest.minions.get("summon:3")?.ring).toBeUndefined()

    // A new warning, then the summon disappears: the ring goes with it.
    for (let i = 0; i < 2000 && !summoned.blizzard.active; i++) {
        host.frame()
        if (summoned.attacking) host.playAnimation(summoned)
    }
    guest.apply(JSON.parse(JSON.stringify(sender.capture())))
    expect(rings).toHaveLength(2)
    host.playerTeam.minions.remove(summoned)
    guest.apply(JSON.parse(JSON.stringify(sender.capture())))
    expect(rings[1].calls.some((c) => c[0] === "destroy")).toBe(true)
    expect(guest.minions.size).toBe(0)
})

it("a troca de espécie de Silvano substitui a textura mantendo o vínculo do convidado",()=>{
    const {scene}=createCreatureScene({state:"fighting"})
    const owner=CharacterRegistry.create("silvano",scene,"hero")
    const make=()=>({
        setPosition:vi.fn().mockReturnThis(),setScale:vi.fn().mockReturnThis(),setDepth:vi.fn().mockReturnThis(),
        setTexture:vi.fn().mockReturnThis(),setFrame:vi.fn().mockReturnThis(),setTint:vi.fn().mockReturnThis(),
        setAlpha:vi.fn().mockReturnThis(),setOrigin:vi.fn().mockReturnThis(),destroy:vi.fn()
    })
    const sprite=vi.fn(make)
    Object.assign(scene,{textures:{exists:()=>true,get:()=>({has:()=>true})},add:{sprite,rectangle:make}})
    const peer=new AdventureA10Events(scene,[owner])
    for(const name of ["pastor_bear","pastor_wolf","pastor_raven"]){
        peer.apply({minions:[1,2].map(i=>({id:`summon:${i}`,name,texture:name,owner:0,target:-1,frame:"idle_down_0",
            x:32*i,y:32,scale:1,depth:1,alpha:1,hp:10,max:15,mana:0,tint:0xff5647})),beams:[],chains:[]})
        expect(peer.minions.size).toBe(2)
        expect(peer.minions.get("summon:1")?.unit.name).toBe(name)
    }
    expect(sprite).toHaveBeenCalledTimes(2)
    for(const {value} of sprite.mock.results){
        expect(value.setTexture).toHaveBeenLastCalledWith("pastor_raven","idle_down_0")
        expect(value.setTint).toHaveBeenCalledWith(0xff5647)
    }
    peer.dispose()
    expect(peer.minions.size).toBe(0)
    owner.destroy()
})
it("o quadro completo recria e remove a invocação pela identidade do andar", () => {
    const { scene } = createCreatureScene({ state: "fighting" })
    const owner = CharacterRegistry.create("zairon", scene, "p")
    const make = () => ({
        setPosition: vi.fn().mockReturnThis(),
        setFrame: vi.fn().mockReturnThis(),
        setScale: vi.fn().mockReturnThis(),
        setDepth: vi.fn().mockReturnThis(),
        setAlpha: vi.fn().mockReturnThis(),
        setTint: vi.fn(),
        setOrigin: vi.fn().mockReturnThis(),
        destroy: vi.fn(),
    })
    const sprite = vi.fn(make),
        bar = vi.fn(make)
    Object.assign(scene, { textures: { exists: () => true, get: () => ({ has: () => true }) }, add: { sprite, rectangle: bar } })
    const peer = new AdventureA10Events(scene, [owner])
    const m = {
        id: "summon:7",
        name: "skeleton",
        owner: 0,
        target: -1,
        texture: "skeleton",
        frame: "idle",
        x: 20,
        y: 30,
        scale: 1,
        depth: 1,
        alpha: 1,
        hp: 50,
        max: 100,
        mana: 0,
    }
    const frame = { minions: [m], beams: [], chains: [] }
    peer.apply(frame)
    peer.apply({ ...frame, minions: [{ ...m, hp: 20 }] })
    expect(sprite).toHaveBeenCalledOnce()
    expect(peer.minions.get(m.id)?.unit.hp).toBe(20)
    peer.apply({ ...frame, minions: [{ ...m, owner: 99 }] })
    expect(sprite.mock.results[0].value.destroy).toHaveBeenCalledOnce()
    expect(bar.mock.results[0].value.destroy).toHaveBeenCalledOnce()
    peer.apply(frame)
    expect(sprite).toHaveBeenCalledTimes(2)
    peer.dispose()
    expect(peer.minions.size).toBe(0)
})
