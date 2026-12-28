import { it, expect, vi } from "vitest"
const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis, { Phaser: createPhaserRuntimeStub() }).Phaser
})
vi.mock("phaser", () => new Proxy({ __esModule: true }, {
    get: (o, k) => k === "default" ? runtime : k in o ? Reflect.get(o, k) : Reflect.get(runtime, k), has: () => true,
}))
import { AdventureEconomyReplication } from "../../src/game/systems/Adventure/Multiplayer/AdventureEconomyReplication"
import { AdventureCombatEvents } from "../../src/game/systems/Adventure/Multiplayer/AdventureCombatEvents"
import { fireVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"
import { AdventureRecruitment } from "../../src/game/systems/Adventure/Party/AdventureRecruitment"
import { AdventureParty } from "../../src/game/systems/Adventure/Party/AdventureParty"
import { AdventureExperience, requirement } from '../../src/game/systems/Adventure/Expedition/AdventureExperience'
import { progression } from '../../src/game/systems/Adventure/Expedition/AdventureBalance'
import { ExpeditionRuntime } from "../../src/game/systems/Adventure/Expedition/ExpeditionRuntime"
import { EventBus } from "../../src/game/tools/EventBus"
import { AdventureExpedition } from "../../src/game/systems/Adventure/Expedition/AdventureExpedition"
import { BossStrikeAudio } from "../../src/game/systems/Audio/BossStrikeAudio"
import { TempleAbyssAudio } from "../../src/game/systems/Audio/TempleAbyssAudio"
import { AdventureSession } from "../../src/game/systems/Adventure/Multiplayer/AdventureSession"

it.each([
    [20,20,40], [20,20,650],
    [20,300,40], [20,300,650],
    [300,20,40], [300,20,650],
])("sondagem %i/%i ms: verifica a janela do aviso após %i ms de trânsito",(outbound,inbound,delay)=>{
    const now=vi.spyOn(performance,"now").mockReturnValue(100)
    try {
        const session=new AdventureSession(vi.fn())
        session.id="guest"
        session.lobby.attempt="round"
        const send=vi.spyOn(session,"send")
        session.spawned("123")
        expect(send.mock.calls[0]).toEqual(["clock-probe",100])
        now.mockReturnValue(100+outbound+inbound)
        session["receive"]("host",{kind:"clock-reply",attempt:"round",data:[100,9100+outbound],v:"",room:""},false)
        const point={x:20,y:30}
        const strike={kind:0,origin:point,points:[point],angle:0,radius:10,length:0,duration:680,remaining:680}
        const audio={hero:{active:true,visible:true,health:10,...point},audible:()=>true,canHear:()=>true,
            dungeonMetric:vi.fn(),play:vi.fn((_key,_point,_actor,_volley,options)=>options.started?.())}
        const game={audioDirector:audio,combatClock:{nowMs:0,speed:1},isAdventureReplica:true}
        const guest=Object.assign(Object.create(ExpeditionRuntime.prototype),{
            nativeAudio:new TempleAbyssAudio(),
            game,session,sound:new BossStrikeAudio(),pendingImpacts:new Map(),economy:{authority:false},
            flow:new AdventureExpedition(),king:{id:"king",scene:game,visible:true,active:true,health:100},
            config:{floor:1},resolved:-1,effects:{resolve:vi.fn()},plan:{attacks:["royal-strike"]},
        }) as ExpeditionRuntime
        const view={sequence:1,revision:1,carrier:"king",floor:1,phase:"battle",sentAt:10000}
        now.mockReturnValue(1000+delay)
        guest.apply({...view,strike})
        guest.afterReveal()
        expect(audio.play.mock.calls.filter(([k])=>k==="royal-strike-warning")).toHaveLength(delay===40?1:0)
        expect(audio.dungeonMetric.mock.calls.flat()).toEqual(delay===40?["dungeon_announced","dungeon_timely"]:["dungeon_announced"])
        if(outbound!==inbound) return
        now.mockReturnValue(1700)
        game.combatClock.nowMs=700-delay
        for(let i=0;i<2;i++) guest.apply({...view,impact:strike,sentAt:10680})
        expect(audio.play.mock.calls.filter(([k])=>k==="royal-strike-burst")).toHaveLength(1)
    } finally {now.mockRestore()}
})

it("reenvia preparação vigente na reconexão e limpa o aviso no convidado", () => {
    const flow = new AdventureExpedition()
    flow.phase = "battle"
    const origin = { x: 20, y: 30 }
    const strike = { kind: 0, origin, points: [origin], angle: 0, radius: 10, length: 0, duration: 300, remaining: 123 }
    const resolve = vi.fn()
    const audio={hero:{active:true,visible:true,health:10,...origin},play:vi.fn(),audible:()=>true,canHear:()=>true,dungeonMetric:vi.fn()}
    const game={audioDirector:audio,combatClock:{nowMs:0,speed:1},isAdventureReplica:true}
    const guest = Object.assign(Object.create(ExpeditionRuntime.prototype), {
        nativeAudio: new TempleAbyssAudio(),
        game,sound:new BossStrikeAudio(),pendingImpacts:new Map(),
        economy: {local: {seat:'vania'}},
        flow: new AdventureExpedition(), king: {id:"king",scene:game,visible:true,active:true,health:100}, boss: {tick:vi.fn()}, config:{floor:1}, resolved:-1, effects:{resolve},
        plan: {monster: 'skeleton_king',attacks:["royal-strike"]},
    }) as ExpeditionRuntime
    const send = vi.fn((_kind, view) => guest.apply(structuredClone(view)))
    const boss: {strike?: typeof strike; sequence:number} = {strike, sequence:1}
    const channels = new Map()
    const host = Object.assign(Object.create(ExpeditionRuntime.prototype), {
        economy: {local: {seat:'maximus'}}, game: {combatClock: {nowMs: 1000}},
        flow, king: {health:100,maxHealth:100}, config:{floor:1}, boss, channels,session:{send},
        plan: {title: 'Rei Esqueleto'}, group: {rotation: {damage: 0}, vitality: () => ({health: 100, max: 100})},
    }) as ExpeditionRuntime
    host.sync()
    host.sync("returning",undefined,true)
    guest.afterReveal()
    expect(audio.play.mock.calls.map(c=>c[0])).toEqual(["royal-strike-build"])
    expect(send).toHaveBeenLastCalledWith("expedition", expect.objectContaining({strike}), false, "returning")
    expect(guest.view?.strike).toEqual(strike)
    boss.strike = undefined
    host.sync()
    expect(guest.view?.strike).toBeUndefined()
    expect(resolve).not.toHaveBeenCalled()
    boss.sequence++
    boss.strike = strike
    host.sync()
    guest.afterReveal()
    guest.afterReveal()
    boss.strike = undefined
    host.sync(undefined, strike)
    host.sync(undefined, strike)
    host.sync('returning')
    expect(resolve).toHaveBeenCalledExactlyOnceWith(strike, boss.sequence)
    expect(audio.play.mock.calls.map(c=>c[0])).toEqual(["royal-strike-build","royal-strike-warning","royal-strike-build","royal-strike-burst"])
    expect(guest.view?.strike).toBeUndefined()
    channels.set(1, {from:{seat:'maximus'},to:{seat:'laherce'},start:0})
    channels.set(2, {from:{seat:'vania'},to:{seat:'megumin'},start:1000})
    host.sync('returning')
    expect(guest.view?.revivals).toHaveLength(2)
    expect(guest.view?.progress).toBe(0)
    channels.delete(2)
    host.sync()
    expect(guest.view?.progress).toBeGreaterThan(0)
})

it('congela a escala do andar e reconta somente vagas presentes e NPCs ativos para o chefe', () => {
    const people = ['maximus', 'vania', 'laherce', 'megumin'].map((seat, index) => ({
        seat, encounter: { playerId: seat }, unit: { active: index !== 1 },
    }))
    const lobby = new Map([['maximus', {online:true}], ['vania', {online:true}], ['laherce', {online:false}]])
    const npc = new Map([[5, {unit:{active:true}}], [6, {unit:{active:false}}]])
    const party = Object.assign(Object.create(AdventureParty.prototype), { people, npc, session: {lobby: {find: (id:string) => lobby.get(id)}} }) as AdventureParty
    const floor = party.difficultyGroup()
    lobby.delete('laherce')
    npc.delete(5)
    npc.set(7, {unit:{active:true}})
    expect(party.difficultyGroup()).toEqual({humans:['maximus','vania'], npcs:[7]})
    expect(floor).toEqual({humans:['maximus','vania','laherce'], npcs:[5]})
})

it("só a autoridade distribui avisos; a formação publica o estado de evasão", () => {
    const warn = vi.fn(), unit = { name: "arthas", active: true, level: 1, x: 7, y: 12 }
    const ai = { warn, state: "Esquivando" }
    const economy = { authority: false }
    const party = Object.assign(Object.create(AdventureParty.prototype), {
        npc: new Map([[1, { ai, unit }]]), economy, people: [{unit:{level:2}}], recruitment: {revision: 0}, experience: new AdventureExperience(),
    }) as AdventureParty
    const strike = { kind: 0, origin: unit, points: [unit], angle: 0, radius: 15, length: 0, duration: 300, remaining: 200 }
    party.warn(strike)
    expect(warn).not.toHaveBeenCalled()
    economy.authority = true
    party.warn(strike)
    expect(warn).toHaveBeenCalledWith(strike)
    expect(party.snapshot().members[0]).toMatchObject({state: ai.state, x: unit.x, y: unit.y})
    party.warn(undefined)
    expect(warn).toHaveBeenLastCalledWith(undefined)
})
const levelled = (level: number) => ({
    level,
    setAdventureLevel: vi.fn(function (this: { level: number }, n: number) {
        this.level = n
    }),
    advanceProfile: vi.fn(),
})
it("o abate sobe cada NPC pela própria barra e só refaz quem mudou de nível", () => {
    const near = requirement(1) - 1
    const experience = new AdventureExperience({ level: 1, xp: near, total: near }, { ...progression, boss: 1 })
    experience.prepare(1, [])
    experience.join(1)
    experience.join(2, { level: 1, xp: near, total: near })
    const hero = levelled(1), fresh = levelled(1), full = levelled(1)
    const rebuild = vi.fn(), changed = vi.fn()
    const party = Object.assign(Object.create(AdventureParty.prototype), {
        pending: new Set(["king"]), experience, people: [{ unit: hero, encounter: { playerId: "local" } }],
        npc: new Map([[1, { unit: fresh }], [2, { unit: full }]]), economy: { gear: { rebuild }, changed }, tick: vi.fn(),
    }) as AdventureParty
    party.flushExperience()
    expect(hero.level).toBe(2)
    expect(full.level).toBe(2)
    expect(fresh.level).toBe(1)
    expect(experience.member(1)).toEqual({ level: 1, xp: 1, total: 1 })
    expect(rebuild.mock.calls.map(([u]) => u)).toEqual([hero, full])
    expect(changed).toHaveBeenCalledTimes(1)
})
it("publica e aplica o progresso de cada NPC na formação cooperativa", () => {
    const host = new AdventureExperience({ level: 4, xp: 10, total: 500 })
    host.join(3, { level: 2, xp: 7, total: 90 })
    const unit = { name: "grok", active: true, level: 2, x: 1, y: 2 }
    const source = Object.assign(Object.create(AdventureParty.prototype), {
        npc: new Map([[3, { ai: { state: "Seguindo" }, unit, owner: "local" }]]), people: [], recruitment: { revision: 2 }, experience: host,
    }) as AdventureParty
    const formation = source.snapshot()
    expect(formation.members[0]).toMatchObject({ serial: 3, level: 2, xp: 7, total: 90 })
    const guest = () => {
        const experience = new AdventureExperience()
        const npc = new Map<number, { unit: ReturnType<typeof levelled>; ai: { state: string } }>()
        const join = vi.fn((_name: string, _owner: string, _replace: undefined, m: { serial: number; level: number }) => {
            npc.set(m.serial, { unit: levelled(m.level), ai: { state: "" } })
            return true
        })
        const party = Object.assign(Object.create(AdventureParty.prototype), {
            experience, npc, join, people: [{ unit: levelled(1), encounter: { playerId: "guest" } }], recruitment: { revision: 0 },
            recruit: { set: vi.fn() }, recompose: vi.fn(),
        }) as AdventureParty
        return { party, experience, npc, join }
    }
    const refused = guest()
    expect(refused.party.apply({ ...formation, members: [{ ...formation.members[0], xp: requirement(2) }] })).toBe(false)
    expect(refused.join).not.toHaveBeenCalled()
    expect(refused.experience.progress).toEqual({ level: 1, xp: 0, total: 0 })
    const above = guest()
    above.party.apply({ ...formation, members: [{ ...formation.members[0], total: formation.total + 1 }] })
    expect(above.join).not.toHaveBeenCalled()
    const ok = guest()
    expect(ok.party.apply(structuredClone(formation))).toBe(true)
    expect(ok.experience.progress).toEqual(host.progress)
    expect(ok.experience.member(3)).toEqual(host.member(3))
    expect(ok.npc.get(3)!.unit.level).toBe(2)
    // A companion already known never goes back: a regressive record refuses the whole snapshot.
    const known = guest()
    known.party.apply({ ...formation, members: [{ ...formation.members[0], level: 3, xp: 0, total: 95 }] })
    const state = () => ({
        progress: known.experience.snapshot(),
        member: known.experience.member(3),
        hero: known.party.people[0].unit.level,
        npc: known.npc.get(3)!.unit.level,
    })
    const before = state()
    expect(before).toEqual({ progress: host.progress, member: { level: 3, xp: 0, total: 95 }, hero: 4, npc: 3 })
    const ahead = { ...formation, revision: 3, level: 5, xp: 0, total: 900 }
    for (const member of [
        { level: 2, xp: 7, total: 200 },
        { level: 3, xp: 0, total: 94 },
    ]) {
        expect(known.party.apply({ ...ahead, members: [{ ...formation.members[0], ...member }] })).toBe(false)
        expect(state()).toEqual(before)
    }
    expect(known.party.apply({ ...ahead, members: [{ ...formation.members[0], level: 3, xp: 4, total: 120 }] })).toBe(true)
    expect(state()).toEqual({ progress: { level: 5, xp: 0, total: 900 }, member: { level: 3, xp: 4, total: 120 }, hero: 5, npc: 3 })
})
it("a ficha do convidado continua na última formação aceita quando o pacote da economia traz um NPC regressivo", () => {
    const experience = new AdventureExperience()
    const npc = new Map<number, { unit: ReturnType<typeof levelled>; ai: { state: string } }>()
    const join = vi.fn((_name: string, _owner: string, _replace: undefined, m: { serial: number; level: number }) => {
        npc.set(m.serial, { unit: levelled(m.level), ai: { state: "" } })
        return true
    })
    const hero = levelled(1)
    const party = Object.assign(Object.create(AdventureParty.prototype), {
        experience, npc, join, people: [{ unit: hero, encounter: { playerId: "guest" } }], recruitment: { revision: 0 },
        recruit: { set: vi.fn() }, recompose: vi.fn(),
    }) as AdventureParty
    const local = {
        unit: { ...hero, stopMoving: vi.fn(), attributes: { damage: { reset: vi.fn() }, power: { reset: vi.fn() } } },
        controller: { browsing: false, clearInput: vi.fn() }, epoch: 0, encounter: { playerId: "guest" },
    }
    const receiver = Object.assign(Object.create(AdventureEconomyReplication.prototype), {
        local, party: [local], formation: party, world: { sync: vi.fn() }, game: { events: { emit: vi.fn() } }, clear: vi.fn(), counter: 0,
    }) as AdventureEconomyReplication
    const member = { serial: 3, name: "grok", owner: "host", level: 3, xp: 4, total: 120, x: 1, y: 2, state: "Seguindo" }
    const accepted = { revision: 1, level: 4, xp: 0, total: 500, members: [member] }
    const packet = (seq: number, formation: unknown, panel = "") => ({
        wallet: { playerId: "guest", gold: 0 }, revision: seq, seq, epoch: 0, panel, stats: {}, market: {}, companions: {}, details: {}, formation,
    })
    const published: { formation?: unknown; panel?: string }[] = []
    const listen = (s: { formation?: unknown; panel?: string }) => published.push(structuredClone({ formation: s.formation, panel: s.panel }))
    const regressive = { ...accepted, level: 5, total: 900, members: [{ ...member, level: 2, xp: 7, total: 200 }] }
    EventBus.on("adventure-economy", listen)
    try {
        receiver.receive("host", "economy-state", packet(1, accepted))
        expect(experience.member(3)).toEqual({ level: 3, xp: 4, total: 120 })
        // The party total moved on, but the known companion came back one level lower with a valid bar.
        receiver.receive("host", "economy-state", packet(2, { ...regressive, revision: 2 }))
        // The same refusal on a recruitment packet: the last accepted formation has no offer, so the sheet gets no panel
        // (the close request to the host is covered by the host and guest test below).
        receiver.receive("host", "economy-state", packet(3, { ...regressive, revision: 3, offer: "vania" }, "recruit"))
        // An accepted recruitment opens the panel; a later refusal keeps it on the accepted offer.
        const offered = { ...accepted, revision: 4, offer: "vania" }
        receiver.receive("host", "economy-state", packet(4, offered, "recruit"))
        expect(local.controller.browsing).toBe(true)
        receiver.receive("host", "economy-state", packet(5, { ...regressive, revision: 5, offer: "arthas" }, "recruit"))
        expect(local.controller.browsing).toBe(true)
        expect(published.map((s) => [s.formation, s.panel])).toEqual([
            [accepted, ""],
            [accepted, ""],
            [accepted, ""],
            [offered, "recruit"],
            [offered, "recruit"],
        ])
    } finally {
        EventBus.off("adventure-economy", listen)
    }
    expect(experience.member(3)).toEqual({ level: 3, xp: 4, total: 120 })
    expect(npc.get(3)!.unit.level).toBe(3)
    expect(experience.progress).toEqual({ level: 4, xp: 0, total: 500 })
})
it("recrutamento recusado no convidado pede o fechamento ao anfitrião e o movimento volta a ser aceito", () => {
    const recruitment = new AdventureRecruitment()
    recruitment.set("vania")
    const member = { serial: 3, name: "grok", owner: "host", level: 3, xp: 4, total: 120, x: 1, y: 2, state: "Seguindo" }
    const accepted = { revision: 1, level: 4, xp: 0, total: 500, members: [member] }
    // The host's party moved on, but the guest already knows this companion one level higher.
    const regressive = { ...accepted, revision: 2, level: 5, total: 900, offer: "vania", members: [{ ...member, level: 2, xp: 7, total: 200 }] }
    let formation: object = accepted
    const unit = (id: string) => ({
        id, name: id, active: true, health: 1, items: [], speed: 100, stopMoving: vi.fn(), calculateAttackRange: () => 64, getAbilityDescription: () => "",
        attributes: { damage: { reset: vi.fn() }, power: { reset: vi.fn() } },
    })
    const participant = (id: string) => ({
        unit: unit(id), controller: { browsing: false, clearInput: vi.fn() }, epoch: 0, encounter: { playerId: id, phase: "playing", command: undefined },
    })
    const wallet = (playerId: string) => ({ playerId, gold: 0, inventory: [], equipped: [] })
    const authority = {
        panels: new Map<string, string>(), players: new Map([["host", wallet("host")], ["guest", wallet("guest")]]), revision: 0,
        sequences: new Map<string, number>(), market: {}, takeFalls:()=>[],
        run: vi.fn((id: string, seq: number, action: { op: string }) => {
            authority.sequences.set(id, seq)
            if (action.op === "close") {
                authority.panels.set(id, "")
                authority.revision++
            }
        }),
    }
    const hostSelf = participant("host"), remote = participant("guest"), local = participant("guest")
    let host: AdventureEconomyReplication
    const guestParty = Object.assign(Object.create(AdventureParty.prototype), {
        experience: new AdventureExperience(), npc: new Map(), people: [{ unit: local.unit, encounter: local.encounter }], recruitment: { revision: 0 },
        join: vi.fn(function (this: AdventureParty, _n: string, _o: string, _r: undefined, m: { serial: number; level: number }) {
            ;(this.npc as Map<number, unknown>).set(m.serial, { unit: levelled(m.level), ai: { state: "" } })
            return true
        }),
        recruit: { set: vi.fn() }, recompose: vi.fn(),
    }) as AdventureParty
    const guest = Object.assign(Object.create(AdventureEconomyReplication.prototype), {
        local, party: [local], formation: guestParty, config: { floor: 1 }, world: { sync: vi.fn() }, game: { events: { emit: vi.fn() } },
        clear: vi.fn(), counter: 0, session: { send: (kind: string, r: unknown) => host.receive("guest", kind, structuredClone(r)) },
    }) as AdventureEconomyReplication
    host = Object.assign(Object.create(AdventureEconomyReplication.prototype), {
        authority, local: hostSelf, party: [hostSelf, remote], config: { floor: 1 }, sent: new Map(), world: { sync: vi.fn(), objects: new Map() },
        game: { events: { emit: vi.fn() } }, clear: vi.fn(), counter: 0, gear: { temporary: () => [], sync: vi.fn() },
        formation: { npc: new Map(), recruitment, nearby: () => true, snapshot: () => structuredClone(formation) },
        session: {
            lobby: { find: () => ({ online: true }) },
            send: (kind: string, s: unknown, _full: boolean, to: string) => to === "guest" && guest.receive("host", kind, structuredClone(s)),
        },
    }) as AdventureEconomyReplication
    // Mirrors the host's input gate for a remote participant (AdventureReplication).
    const moveAccepted = () => !remote.controller.browsing && local.epoch === remote.epoch
    host.sync("guest")
    expect(guestParty.experience.member(3)).toEqual({ level: 3, xp: 4, total: 120 })
    expect(moveAccepted()).toBe(true)
    formation = regressive
    // `submit` is a bound field that only forwards to `request`; the prototype stand-in has no fields.
    ;(AdventureEconomyReplication.prototype as unknown as { request(a: object): void }).request.call(guest, { op: "use", id: recruitment.key })
    // The host opened the panel, the guest refused the formation and asked to close it; the host confirmed.
    expect(authority.run).toHaveBeenCalledWith("guest", expect.any(Number), { op: "close", id: "" }, expect.anything(), expect.anything())
    expect(authority.panels.get("guest")).toBe("")
    expect(guest.blocked).toBe(false)
    expect(local.controller.browsing).toBe(false)
    expect(moveAccepted()).toBe(true)
    expect(guestParty.experience.member(3)).toEqual({ level: 3, xp: 4, total: 120 })
})
it("retoma o NPC de checkpoint antigo no nível do andar em que ele foi gravado", () => {
    const experience = new AdventureExperience({ level: 3, xp: 0, total: 400 })
    const joined: unknown[] = []
    const npc = new Map<number, { unit: object; gear: { equipped?: unknown } }>()
    const party = Object.assign(Object.create(AdventureParty.prototype), {
        experience, npc, config: { floor: 2 },
        join: vi.fn((_n: string, _o: string, _r: undefined, _m: undefined, serial: number, progress: unknown) => {
            joined.push(progress)
            npc.set(serial, { unit: {}, gear: {} })
            return true
        }),
        economy: { authority: { reserve: vi.fn() }, gear: { sync: vi.fn() } }, rollOffer: vi.fn(), recompose: vi.fn(),
    }) as AdventureParty
    // Stair checkpoint to floor 2: the companion was last shown on floor 1.
    party.restore([{ serial: 1, name: "grok", owner: "local", earned: 50 }], 1)
    // Autosave already materialized on floor 2.
    party.restore([{ serial: 2, name: "yue", owner: "local", earned: 20 }])
    party.restore([{ serial: 3, name: "yue", owner: "local", experience: { level: 1, xp: 9, total: 30 } }], 1)
    expect(joined).toEqual([
        { level: 1, xp: 0, total: 50 },
        { level: 2, xp: 0, total: 20 },
        { level: 1, xp: 9, total: 30 },
    ])
})
it.each([
    ["accept", "decline"],
    ["decline", "accept"],
    ["npc:2", "npc:1"],
    ["accept", "accept"],
])("resolve uma vez %s × %s", (first, second) => {
    const r = new AdventureRecruitment(),
        join = vi.fn(() => true)
    r.set("grok")
    const key = r.key
    const decide = (action: string) => r.decide(key, action, 2, ["npc:1", "npc:2"], join)
    expect(decide(first)).toBe(true)
    expect(decide(second)).toBe(false)
    r.set("grok")
    expect(decide(first)).toBe(false)
    expect(r.offer).toBe("grok")
    expect(join).toHaveBeenCalledTimes(first === "decline" ? 0 : 1)
})
it("preserva oferta se não existe posição para entrar", () => {
    const r = new AdventureRecruitment()
    r.set("arthas")
    expect(r.decide(r.key, "npc:1", 1, ["npc:1"], () => false)).toBe(false)
    expect(r.offer).toBe("arthas")
})

it("autoriza uma decisão próxima após a consulta e ignora sequências antigas, andar incorreto e participantes indisponíveis", () => {
    const recruitment = new AdventureRecruitment()
    recruitment.set("vania")
    const id = "guest", unit = { active: true, health: 1, items: [], stopMoving: vi.fn(), calculateAttackRange:()=>64,getAbilityDescription:()=>"",speed:100 }
    const member = { unit, controller: { browsing: false, clearInput: vi.fn() }, epoch: 0, encounter: { phase: "playing", playerId: id, command: { moveX: 1 } } }
    const host = { ...member, controller: {...member.controller}, unit: {...unit, id:'lalatina', name:'lalatina'}, encounter: {...member.encounter, playerId:'host'} }
    const changeStance = vi.fn(() => true)
    const authority = { panels: new Map(), players: new Map([[id, { playerId: id }]]), revision: 0, sequences: new Map(),takeFalls:()=>[] }
    const connection = { online: true }, nearby = vi.fn(() => true), decide = vi.fn(() => true)
    const send = vi.fn()
    const receiver = Object.assign(Object.create(AdventureEconomyReplication.prototype), {
        authority, party: [host, member], config: { floor: 1 }, sent: new Map(), world: { sync: vi.fn() },
        session: { lobby: { find: () => connection }, send }, gear: { temporary: () => [] },
        formation: { npc:new Map(), recruitment, nearby, decide, changeStance, snapshot: () => ({}) },
    }) as AdventureEconomyReplication
    const use = (seq: number, other?: string, floor = 1, key = recruitment.key) =>
        receiver.receive(id, "economy", { floor, seq, action: { op: "use", id: key, other } })
    use(1, "accept")
    expect(decide).not.toHaveBeenCalled()
    use(2)
    expect(member.controller.browsing).toBe(true)
    expect(member.encounter.command).toBeUndefined()
    expect(member.epoch).toBe(1)
    authority.players.set('host', {playerId:'host'})
    receiver.receive('host', 'economy', {floor:1, seq:1, action:{op:'use', id:'stance'}})
    expect(changeStance).toHaveBeenCalledWith(host,host.unit.id)
    expect(authority.panels.get(id)).toBe('recruit')
    expect(member.controller.browsing).toBe(true)
    use(2, "accept")
    use(3, "accept", 2)
    connection.online = false
    use(4, "accept")
    connection.online = true
    unit.health = 0
    use(5, "accept")
    unit.health = 1
    nearby.mockReturnValueOnce(false)
    use(6, "accept")
    use(7, "accept", 1, "recruit:0")
    expect(decide).not.toHaveBeenCalled()
    use(8, "accept")
    use(8, "accept")
    expect(decide).toHaveBeenCalledTimes(1)
    expect(member.controller.browsing).toBe(false)
    expect(member.epoch).toBe(2)
    expect(send).toHaveBeenLastCalledWith("economy-state", expect.objectContaining({ panel: "", seq: 8 }), false, id)
})

it("um evento de morte atrasado não afeta o novo índice de ator", () => {
    const fresh = { active: true, body: { enable: true }, stopMoving: vi.fn() }
    const actors = [undefined, fresh]
    const events = new AdventureCombatEvents({} as never, { host: false } as never, actors as never, new Map(), vi.fn())
    events.receive({ action: "death", index: 0, seq: 1 })
    expect(fresh.active).toBe(true)
    events.receive({ action: "death", index: 1, seq: 2 })
    expect(fresh.active).toBe(false)
})

it("replica a emissão e a fase do impacto visível, sem iluminar o sprite comum", () => {
    const hit = Object.setPrototypeOf(
        {
            active: true,
            visible: true,
            cameraFilter: 0,
            texture: { key: fireVisuals.firehit.textureKey },
            frame: { name: "contact" },
            x: 15,
            y: 26,
            rotation: 0,
            scaleX: 1,
            scaleY: 1,
            depth: 1,
            originX: 0.5,
            originY: 0.5,
            alpha: 1,
        },
        runtime.GameObjects.Sprite.prototype,
    )
    const plain = Object.setPrototypeOf({ ...hit, texture: { key: "arrow" } }, runtime.GameObjects.Sprite.prototype)
    const params = { color: 0xff6600, radius: 100, intensity: 2, duration: 310 }
    const light = { params, elapsed: 87 }
    const host = {
        camera: { id: 1 },
        perRoundFx: { getChildren: () => [hit, plain] },
        visualEmitter: { emissionOf: (o: unknown) => (o === hit ? light : undefined) },
    }
    const emitLight = vi.fn()
    const sprite = () => ({
        setFrame: vi.fn().mockReturnThis(),
        setRotation: vi.fn().mockReturnThis(),
        setScale: vi.fn().mockReturnThis(),
        setFlip: vi.fn().mockReturnThis(),
        setOrigin: vi.fn().mockReturnThis(),
        setDepth: vi.fn().mockReturnThis(),
        setAlpha: vi.fn().mockReturnThis(),
        destroy: vi.fn(),
    })
    const guest = {
        visualEmitter: { emitLight },
        add: { sprite: vi.fn(sprite) },
        textures: { exists: () => true, get: () => ({ has: () => true }) },
    }
    const events = (game: unknown) => new AdventureCombatEvents(game as never, { host: false } as never, [], new Map(), vi.fn())
    const source = events(host),
        receiver = events(guest)
    const sync = () => receiver.apply(JSON.parse(JSON.stringify(source.capture())))
    sync()
    const remote = guest.add.sprite.mock.results[0].value
    expect(emitLight).toHaveBeenCalledExactlyOnceWith(remote, params, light.elapsed)
    light.elapsed += 50
    sync()
    expect(emitLight).toHaveBeenLastCalledWith(remote, params, light.elapsed)
    expect(guest.add.sprite).toHaveBeenCalledTimes(2)
    hit.cameraFilter = 1
    sync()
    expect(remote.destroy).toHaveBeenCalledOnce()
    expect(emitLight).toHaveBeenCalledTimes(2)
})
