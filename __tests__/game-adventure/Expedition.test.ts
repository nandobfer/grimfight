import { describe, it, expect, vi } from "vitest"
import { AdventureExpedition } from "../../src/game/systems/Adventure/Expedition/AdventureExpedition"
import { AdventurePersistence, AdventureRoster, validate } from "../../src/game/systems/Adventure/Expedition/AdventurePersistence"
import { heroFactor, royalStrikes, scaleEnemy } from "../../src/game/systems/Adventure/Expedition/AdventureBalance"
import { AdventureBoss, hit } from "../../src/game/systems/Adventure/Expedition/AdventureBoss"
import { advanceParty } from "../../src/game/systems/Adventure/Party/AdventureRecruitment"
import { AdventureSession } from "../../src/game/systems/Adventure/Multiplayer/AdventureSession"
import { readLobby } from "../../src/game/systems/Adventure/Multiplayer/AdventureProtocol"
import type { Creature } from "../../src/game/creature/Creature"
import { AdventureEncounter } from "../../src/game/systems/Adventure/AdventureEncounter"
import { generate } from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
import { AdventureLoot } from "../../src/game/systems/Adventure/Economy/AdventureLoot"
import { AdventureEconomy } from "../../src/game/systems/Adventure/Economy/AdventureEconomy"
const catalog = { components: () => ["bow"], completed: () => ["armor"], combinationResultFor: () => null }
const config = { floor: 2, seed: 42, size: "medium", theme: "dark-dungeon" } as const
describe("Dark Dungeon", () => {
    it('relê poções e equipamentos permanentes sem colisões com assentos ausentes',()=>{
        let raw:string|null=null
        const storage=new AdventurePersistence(catalog,{getItem:()=>raw,setItem:(_,s)=>{raw=s},removeItem:()=>{raw=null}})
        const roster=new AdventureRoster()
        roster.seat('megumin').wallet.inventory.push({key:'healthpotion',id:'p1'})
        roster.seat('maximus').wallet.equipped.push({key:'armor',id:'i2'})
        const save=roster.snapshot(config,[{name:'grok',owner:'megumin',serial:1,equipped:[{key:'armor',id:'i3'}]}])
        save.returns = [{key:'armor',id:'i5'}]
        storage.write(undefined,save)
        expect(storage.read()).toEqual(save)
        for (const item of [...save.returns, ...save.members[0].equipped!, ...save.seats[1].wallet.equipped, ...save.seats[0].wallet.inventory]) {
            expect(() => validate({...save, returns: [...save.returns!, item]}, catalog)).toThrow()
        }
        for(const [key,id] of [['armor','i2'],['healthpotion','i4'],['bow','i4~1']]){
            const next=structuredClone(save)
            next.revision++
            next.members[0].equipped=[{key,id}]
            expect(()=>storage.write(save,next)).toThrow()
            expect(storage.read()).toEqual(save)
        }
    })
    it.each([true, false])("recusa checkpoint encerrado em outra aba (solo=%s)", (solo) => {
        const db = new Map<string, string>()
        const storage = new AdventurePersistence(catalog, {
            getItem: (k) => db.get(k) ?? null,
            setItem: (k, v) => db.set(k, v),
            removeItem: (k) => db.delete(k),
        })
        const roster = new AdventureRoster()
        roster.seat("megumin")
        storage.write(undefined, roster.snapshot(config, []))
        const menu = storage.read()!
        const launch = vi.fn(),
            session = new AdventureSession(launch, () => storage.read())
        const connect = vi.spyOn(session, "connect").mockImplementation(() => {})
        storage.write(menu)
        session.resume(menu, solo)
        expect(connect).not.toHaveBeenCalled()
        expect(launch).not.toHaveBeenCalled()
        expect(session.roster.saved).toBeUndefined()
    })
    it.each(["derrota", "revisão", "troca", "falha"])("protege a retomada durante a espera no lobby: %s", (reason) => {
        const roster = new AdventureRoster()
        roster.seat("megumin")
        const save = roster.snapshot({ ...config, floor: 3 }, [{ serial: 1, name: "vania", owner: "megumin" }])
        const read = vi.fn((): typeof save | undefined => structuredClone(save))
        const launch = vi.fn(),
            session = new AdventureSession(launch, read)
        vi.spyOn(session, "connect").mockImplementation(() => {})
        session.resume(save, false)
        expect(session.roster.saved).toEqual(save)
        if (reason === "falha") {
            session["stop"]("Falha de conexão")
            expect(session.roster.saved).toBeUndefined()
            session.start()
            expect(launch).toHaveBeenCalledWith({ kind: "adventure", hero: "maximus", config: session.lobby.config })
            expect(read()).toEqual(save)
            return
        }
        const guest = "a".repeat(24)
        session.lobby.add(guest)
        session.lobby.choose(guest, "laherce")
        session.lobby.ready(guest, session.lobby.revision, true)
        expect(session.lobby.canStart).toBe(true)
        read.mockReturnValue(
            reason === "derrota" ? undefined : reason === "troca" ? { ...save, id: "B".repeat(32) } : { ...save, revision: save.revision + 1 },
        )
        session.start()
        expect(launch).not.toHaveBeenCalled()
        expect(session.roster.saved).toBeUndefined()
    })
    it("preserva os índices do andar quando J2 recebe start depois da saída de J3", () => {
        const session = new AdventureSession(vi.fn()),
            j2 = "2".repeat(24),
            j3 = "3".repeat(24)
        const l = session.lobby
        l.add(j2)
        l.add(j3)
        l.choose(j2, "laherce")
        l.choose(j3, "megumin")
        session.restart()
        try {
            session["remove"](j2, false)
            session["remove"](j3, true)
            l.find(j2)!.online = true
            const received = readLobby(structuredClone(l), l.attempt, j2)!
            expect(received.find(j3)).toBeUndefined()
            expect(received.actors?.map((a) => a.id)).toEqual(["host", j2, j3])
            session.restart()
            expect(l.actors?.map((a) => a.id)).toEqual(["host", j2])
        } finally {
            session.close()
        }
    })
    it("conta o chefe vencido mesmo após derrota antes de descer", () => {
        const flow = new AdventureExpedition()
        flow.phase = "battle"
        expect(flow.bossesDefeated(3)).toBe(2)
        flow.resolve(true, false)
        flow.resolve(false, false)
        expect(flow.phase).toBe("lost")
        expect(flow.bossesDefeated(3)).toBe(3)
    })
    it("reúne os convidados em ordem invertida, exigindo credencial ou autorização", () => {
        const roster = new AdventureRoster()
        roster.seat("maximus")
        const second = roster.seat("laherce"),
            third = roster.seat("megumin")
        const s = new AdventureSession(vi.fn(), () => roster.snapshot(config, []))
        vi.spyOn(s, "connect").mockImplementation(async () => {})
        s.resume(roster.snapshot(config, []), false)
        const a = "1".repeat(24),
            b = "2".repeat(24)
        s.lobby.add(a)
        s.lobby.add(b)
        const choose = (id: string, hero: string, token: string) =>
            s["receive"](id, { kind: "choose", attempt: "", room: "", v: "", data: [hero, token] }, false)
        choose(a, third.hero, third.token)
        expect(s.lobby.find(a)?.hero).toBe(third.hero)
        expect(s.decision).toBeUndefined()
        choose(b, second.hero, third.token)
        expect(s.decision).toMatchObject({ kind: "authorize", id: b, hero: second.hero })
        s.decide(s.decision!.ticket, false)
        expect(s.lobby.find(b)?.hero).toBeUndefined()
        choose(b, second.hero, "")
        expect(s.lobby.find(b)?.hero).toBeUndefined()
        s.decide(s.decision!.ticket, true)
        expect(s.lobby.find(b)?.hero).toBe(second.hero)
        choose(b, third.hero, third.token)
        expect(s.lobby.find(b)?.hero).toBe(second.hero)
        expect(s.decision).toBeUndefined()
    })
    it("não espera vaga offline na barreira, mas exige a assinatura do participante conectado", () => {
        const s = new AdventureSession(vi.fn()),
            sync = vi.fn()
        s.onPacket = sync
        s.lobby.add("a")
        s.lobby.add("b")
        s.lobby.find("a")!.online = false
        s.lobby.attempt = "floor"
        const loaded = { kind: "loaded", room: "", v: "", attempt: "old", data: "42" }
        s.spawned("42")
        s["receive"]("b", loaded, false)
        expect(sync).not.toHaveBeenCalled()
        s["receive"]("b", { ...loaded, attempt: "floor" }, false)
        expect(sync).toHaveBeenCalledTimes(1)
        s.lobby.find("a")!.online = true
        s["receive"]("a", { ...loaded, attempt: "floor" }, false)
        expect(sync).toHaveBeenLastCalledWith("host", expect.objectContaining({ kind: "sync", data: "a" }), false)
    })
    it("aplica níveis altos diretamente, com o nível próprio do companheiro", () => {
        const member = () => ({
            level: 1,
            advanceProfile: vi.fn(),
            setAdventureLevel(n: number, factor: number) {
                this.level = n
                expect(factor).toBe(heroFactor(n))
            },
        })
        const hero = member(),
            npc = member()
        for (const n of [2, 3, 10001, 10001]) {
            expect(advanceParty(n, [hero], [{ unit: npc, level: n - 1 }])).toBe(true)
            expect(hero.level).toBe(n)
            expect(npc.level).toBe(n - 1)
        }
        expect(hero.advanceProfile).not.toHaveBeenCalled()
        expect(npc.advanceProfile).not.toHaveBeenCalled()
    })
    it("mantém a mira travada até o impacto, cancela ao congelar e não acerta duas vezes", () => {
        const unit = {
            scene: { floor: 1 },
            active: true,
            health: 10,
            maxHealth: 10,
            x: 0,
            y: 0,
            canBeTargeted: true,
            attackDamage: 1,
            abilityPower: 1,
            animator: { keyFor: () => "" },
            getAnimation: () => undefined,
            stopMoving: vi.fn(),
            idle: vi.fn(),
            setTint: vi.fn(),
            calculateDamage: () => ({ value: 1 }),
        }
        const target = { ...unit, x: 10, takeDamage: vi.fn() }
        const control = new AdventureBoss(unit as unknown as Creature, new AdventureEncounter("king", "host"), [])
        const tick = (delta: number) => control.tick(delta, [target as unknown as Creature])
        tick(2000)
        const s = control.strike!
        target.x = s.radius + 1
        tick(s.duration)
        expect(target.takeDamage).not.toHaveBeenCalled()
        target.x = 10
        tick(2000)
        const cone = control.strike!
        target.x = -10
        tick(cone.duration)
        expect(target.takeDamage).not.toHaveBeenCalled()
        tick(2000)
        tick(control.strike!.duration)
        tick(1)
        expect(target.takeDamage).toHaveBeenCalledTimes(1)
        unit.health = 1
        control.center = { x: 0, y: 0 }
        tick(2000)
        expect(control.strike).toBeDefined()
        Object.assign(unit, { frozen: true })
        tick(2000)
        expect(control.strike).toBeUndefined()
        expect(unit.setTint).toHaveBeenCalledTimes(1)
        expect(target.takeDamage).toHaveBeenCalledTimes(1)
    })
    it("retoma sozinho sem perder o herói, os itens ou a credencial do convidado", () => {
        const launch = vi.fn(),
            session = new AdventureSession(launch, () => structuredClone(save)),
            roster = new AdventureRoster()
        roster.seat("megumin")
        roster.seat("laherce").wallet.gold = 60
        const save = roster.snapshot(config, [])
        session.resume(save, true)
        expect(launch).toHaveBeenCalledWith(expect.objectContaining({ hero: "megumin", config }))
        expect(session.lobby.members).toHaveLength(1)
        expect(session.roster.seat("laherce")).toEqual(save.seats[1])
    })
    it.each([1, 2, 3])("confirma todos os %i humanos, ignora duplicação e voto antigo", (n) => {
        const f = new AdventureExpedition(),
            ids = ["a", "b", "c"].slice(0, n)
        f.call(ids, 0, "party")
        const old = f.revision
        f.check(1, "changed")
        expect(f.vote).toBeUndefined()
        f.call(ids, 2, "party")
        expect(f.confirm("a", old)).toBe(false)
        const current = f.revision
        for (const id of ids) {
            expect(f.confirm(id, current)).toBe(id === ids.at(-1))
            expect(f.confirm(id, current)).toBe(false)
        }
        f.call(ids, 3, "party")
        f.check(f.vote!.until, "party")
        expect(f.vote).toBeUndefined()
    })
    it("prioriza derrota simultânea, resolve uma única vitória", () => {
        const f = new AdventureExpedition()
        f.phase = "battle"
        expect(f.resolve(true, false)).toBe("won")
        expect(f.resolve(true, false)).toBeUndefined()
        f.phase = "battle"
        expect(f.resolve(false, false)).toBe("lost")
        expect(f.resolve(true, false)).toBeUndefined()
    })
    it.each([1, 2, 10, 50, 100, 1000, 10000])("andar %i tem planta válida e escala finita", (floor) => {
        expect(generate({ ...config, floor }).room("chefe")).toBeDefined()
        expect(heroFactor(floor + 1)).toBeGreaterThan(heroFactor(floor))
        const solo = { baseMaxHealth: 1, baseAttackDamage: 1, baseAbilityPower: 1 },
            party = { ...solo }
        scaleEnemy(solo, floor, 1, 0, true)
        scaleEnemy(party, floor, 3, 3, true)
        expect(party.baseMaxHealth).toBeGreaterThan(solo.baseMaxHealth)
        expect(Object.values(party).every((v) => v > 0 && Number.isFinite(v))).toBe(true)
    })
    it.each([0, 1, 2, 3])("área travada do ataque %i permite esquiva", (kind) => {
        const s = { kind, shape: royalStrikes[kind].shape, angle: 0, origin: { x: 0, y: 0 }, points: [{ x: 0, y: 0 }], radius: 8, length: 18, duration: 1, remaining: 0 }
        expect(hit(s, { x: 8, y: 0 })).toBe(true)
        expect(hit(s, { x: 0, y: 10 })).toBe(false)
        if (kind === 1 || kind === 3) expect(hit(s, { x: -2, y: 0 })).toBe(false)
    })
    it("premia uma vez e reserva itens ausentes", () => {
        const a = new AdventureEconomy(new AdventureLoot(config, catalog), new Map(), ["a", "b"])
        a.reserve({ playerId: "c", inventory: [{ key: "armor", id: "i1" }], equipped: [], gold: 1 })
        a.prize({ x: 0, y: 0 })
        const first = a.carry()
        a.prize({ x: 0, y: 0 })
        expect(a.carry()).toEqual(first)
        expect(first.players.every((p) => p.gold > 0)).toBe(true)
        expect(a.market.ground).toHaveLength(1)
        expect(a.market.ground[0].item.id).not.toBe("i1")
    })
    it("preserva carteiras, rejeita corrupção, quota, revisão antiga e retomada após derrota", () => {
        const db = new Map<string, string>()
        let full = false
        const storage = new AdventurePersistence(catalog, {
            getItem: (k) => db.get(k) ?? null,
            setItem: (k, v) => {
                if (full) throw Error("quota")
                db.set(k, v)
            },
            removeItem: (k) => db.delete(k),
        })
        const roster = new AdventureRoster()
        roster.seat("maximus")
        roster.seat("laherce").wallet.inventory.push({ id: "i1", key: "armor" })
        const s = roster.snapshot(config, [{ serial: 1, name: "arthas", owner: "laherce" }])
        storage.write(undefined, s)
        expect(storage.read()).toEqual(s)
        expect(() => validate({ ...s, version: 0 as 1 }, catalog)).toThrow()
        expect(() => validate({ ...s, seats: [s.seats[0], s.seats[0]] }, catalog)).toThrow()
        const next = { ...s, revision: s.revision + 1 }
        full = true
        expect(() => storage.write(s, next)).toThrow()
        expect(storage.read()).toEqual(s)
        full = false
        storage.write(s, next)
        expect(() => storage.discard(s)).toThrow()
        expect(() => storage.discard("invalid")).toThrow()
        expect(() => storage.write(s)).toThrow()
        storage.write(next)
        expect(storage.read()).toBeUndefined()
        expect(() => storage.write(next, { ...next, revision: 3 })).toThrow()
    })
})
