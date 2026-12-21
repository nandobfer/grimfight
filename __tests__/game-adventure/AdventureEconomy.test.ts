import { expect, it, vi } from "vitest"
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
import { ItemRegistry as catalog } from "../../src/game/systems/Items/ItemRegistry"
import { MAX_EQUIPPED_ITEMS } from "../../src/game/systems/Items/ItemTransfer"
import { AdventureEconomy, type Action, requestValid } from "../../src/game/systems/Adventure/Economy/AdventureEconomy"
import { AdventureLoot } from "../../src/game/systems/Adventure/Economy/AdventureLoot"
import { artifacts } from "../../src/game/systems/Adventure/Economy/AdventureArtifacts"
import { economy } from "../../src/game/systems/Adventure/Economy/AdventureEconomyBalance"
import { restore, type Copy } from "../../src/game/systems/Adventure/Economy/AdventureInventory"
import { AdventureEquipment, projectStats, stats } from "../../src/game/systems/Adventure/Economy/AdventureEquipment"
import { economyLayout } from "../../src/game/systems/Adventure/Dungeon/DungeonEconomyLayout"
import { generate, tile, type Config } from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
import { createCreatureScene } from "../support/creatureWorld"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { AdventureController } from "../../src/game/systems/Adventure/AdventureController"
import { AdventureEncounter } from "../../src/game/systems/Adventure/AdventureEncounter"
import { INTERVAL_MS } from "../../src/game/systems/Items/completed/Archangelstaff"
import { AdventureSession } from "../../src/game/systems/Adventure/Multiplayer/AdventureSession"
import { AdventureProtocol } from "../../src/game/systems/Adventure/Multiplayer/AdventureProtocol"
import { version } from "../../src/game/systems/Adventure/Multiplayer/AdventureLobby"

const config: Config = { size: "medium", floor: 1, seed: 42, theme: "dark-dungeon" }
const loot = new AdventureLoot(config, catalog)
const access = { position: { x: 10, y: 10 }, near: () => true, place: () => ({ x: 10, y: 10 }) }
function setup() {
    const a = new AdventureEconomy(loot, new Map([["chest", "treasure"]]), ["a", "b"])
    const p = a.players.get("a")!,
        q = a.players.get("b")!
    let sequence = 0
    function run(op: Action["op"], id = "", other?: string, player = "a") {
        return a.run(player, ++sequence, { op, id, other }, access)
    }
    return { a, p, q, run }
}
function hero() {
    const { scene } = createCreatureScene({ state: "fighting", events: new Phaser.Events.EventEmitter(), combatClock: { nowMs: 0 } })
    const u = CharacterRegistry.create("maximus", scene, "a")
    u.refreshStats()
    Object.assign(scene, {
        onHitFx: vi.fn(),
        enemyTeam: { getChildren: () => [] },
        playerTeam: { contains: () => true, damageChart: { plotHealing: vi.fn() } },
    })
    return u
}
it("gera rotas, desvios, loja e recompensas independentes da ordem", () => {
    for (const size of Object.keys(economy.commonChests) as Config["size"][])
        for (let seed = 0; seed < 80; seed++) {
            const c = { ...config, seed, size },
                map = generate(c),
                layout = economyLayout(map, c),
                dist = map.distances(true)
            expect(layout).toEqual(economyLayout(map, c))
            expect(layout.chests.filter((o) => o.source === "chest")).toHaveLength(economy.commonChests[size])
            expect(layout.chests.filter((o) => o.source === "treasure")).toHaveLength(map.rooms.filter((r) => r.role === "tesouro").length)
            expect(layout.chests.some(o=>o.main)).toBe(true)
            if(layout.chests.length>1)expect(layout.chests.some(o=>!o.main)).toBe(true)
            for (const p of [...layout.chests, layout.shop])
                expect(dist[Math.floor(p.y / tile) * map.width + Math.floor(p.x / tile)]).toBeGreaterThan(0)
        }
    const before = loot.roll("strong", "one")
    loot.roll("common", "two")
    loot.stock()
    expect(loot.roll("strong", "one")).toEqual(before)
})
it("sorteia o prêmio do chefe entre completos e artefatos da Aventura na proporção 90/10", () => {
    const rare = new Set(artifacts(catalog))
    const complete = new Set(catalog.completed())
    const samples = 10000
    let count = 0
    expect(economy.king.artifactChance).toBe(0.1)
    for (let seed = 0; seed < samples; seed++) {
        const key = new AdventureLoot({ ...config, seed }, catalog).king()
        if (rare.has(key)) count++
        else if (!complete.has(key)) throw Error(`Prêmio inválido na seed ${seed}: ${key}`)
    }
    expect(Math.abs(count / samples - economy.king.artifactChance)).toBeLessThan(0.01)
})
it("aplica as taxas D2 e gera estoque de três componentes e um completo", () => {
    expect(loot.stock().filter(o=>o.remaining===undefined).map((o) => catalog.isComponent(o))).toEqual([true, true, true, false])
    expect(loot.stock().at(-1)).toMatchObject({key:'healthpotion',price:economy.complete.price,remaining:3})
    const rules = { common: [1, 3, 0.04, 0.005], strong: [2, 5, 0.08, 0.01], chest: [6, 12, 0.4, 0], treasure: [40, 56, 2, 1] }
    for (const source of Object.keys(rules) as (keyof typeof rules)[]) {
        const rule = economy[source]
        expect([rule.min, rule.max, "count" in rule ? rule.count : rule.component, rule.complete]).toEqual(rules[source])
        let coins=0,components = 0,
            completes = 0
        const samples = 100000
        let potions = 0
        for (let i = 0; i < samples; i++) {
            const { gold, keys, potion } = loot.roll(source, `sample:${i}`)
            if (potion) potions++
            if(gold)coins++
            if ((gold!==0 && gold < rule.min) || gold > rule.max || (source === 'treasure'?keys.length!==3:keys.length>1)) throw Error(source)
            for (const key of keys)
                if (catalog.isComponent({ key })) components++
                else completes++
        }
        expect(Math.abs(components / samples - rules[source][2])).toBeLessThan(0.02)
        expect(Math.abs(completes / samples - rule.complete)).toBeLessThan(0.003)
        expect(Math.abs(potions / samples - economy.potion.chance[source])).toBeLessThan(0.004)
        if (process.env.GRI214_OUT) console.log(source,{coins,components,completes,potions})
        expect(Math.abs(coins/samples-('goldChance' in rule?rule.goldChance:1))).toBeLessThan(.02)
    }
})
it.each([
    [1, 7, 7],
    [2, 7, 3],
    [3, 7, 2],
    [3, 2, 0],
    [4, 3, 0],
])("divide entre %i humanos inclusive carteiras reservadas", (count, amount, share) => {
    const a = new AdventureEconomy(loot, new Map(), ["a", "b", "c", "d"].slice(0, count))
    const p = a.players.get("a")!
    while (p.inventory.length < economy.capacity) p.inventory.push({ id: `full${p.inventory.length}`, key: "rod" })
    a.market.ground.push({ id: "coins", kind: "gold", amount, x: 0, y: 0 })
    const use = { op: "use", id: "coins" } as const
    expect(a.run("a", 1, use, { ...access, near: () => false })).toBe("Aproxime-se.")
    const receipt = {}
    a.run("a", 2, use, access, receipt)
    expect(receipt).toEqual({ share })
    a.run("a", 2, use, access)
    a.run(count > 1 ? "b" : "a", 3, use, access)
    expect(a.market.ground).toEqual([])
    for (const wallet of a.players.values()) expect(wallet.gold).toBe(share)
    expect(p.inventory).toHaveLength(economy.capacity)
})
it("baú, morte e disputa não duplicam a recompensa", () => {
    const { a, p, q, run } = setup()
    run("use", "chest")
    const state = structuredClone(a.market)
    run("use", "chest", undefined, "b")
    expect(a.market).toEqual(state)
    expect(a.reward("common", "enemy", access)).toBe(false)
    expect(a.market).toEqual(state)
    expect(a.reward("common", "enemy", access)).toBe(false)
    expect(p.gold).toBe(0)
    const piles = a.market.ground.filter((d) => d.kind === "gold")
    expect(piles.map((d) => d.amount)).toEqual([loot.roll("treasure", "chest").gold])
    for (const pile of piles) run("use", pile.id)
    expect(p.gold).toBe(piles.reduce((n, d) => n + Math.floor(d.amount / 2), 0))
    expect(q.gold).toBe(p.gold)
    const d = state.ground.find((d) => d.kind === "item")!
    run("use", d.id)
    run("use", d.id, undefined, "b")
    expect(p.inventory).toEqual([d.item])
    expect(q.inventory).toEqual([])
    run("bag")
    run("drop", d.item.id)
    const next = a.market.ground.find((o) => o.kind === "item" && o.item.id === d.item.id)!
    expect(next.id).not.toBe(d.id)
    run("use", d.id, undefined, "b")
    expect(q.inventory).toEqual([])
    run("use", next.id, undefined, "b")
    expect(q.inventory).toEqual([d.item])
    expect(p.inventory).toEqual([])
    run("sell", d.item.id)
    expect(q.inventory).toEqual([d.item])
    a.players.delete("b")
    run("close")
    const balance = q.gold
    a.reward("chest", "other", access)
    run("use", a.market.ground.find((d) => d.kind === "gold")!.id)
    expect(p.gold).toBe(balance + loot.roll("chest", "other").gold)
    expect(q.gold).toBe(balance)
})
it("aplica todas as receitas nos dois sentidos, inclusive mochila cheia e componente equipado", () => {
    for (const x of catalog.components())
        for (const y of catalog.components())
            for (const equipped of [true, false]) {
                const { run, p } = setup()
                run("bag")
                const first = { id: "i91", key: x },
                    second = { id: "i92", key: y }
                p.inventory.push(first, second)
                if (equipped) run("equip", first.id)
                while (p.inventory.length < economy.capacity) p.inventory.push({ key: "rod", id: "i" + (100 + p.inventory.length) })
                run("combine", second.id, second.id)
                expect(p.inventory).toContain(second)
                run("combine", first.id, second.id)
                const all = [...p.inventory, ...p.equipped]
                expect(all).not.toContain(first)
                expect(all).not.toContain(second)
                const result = all.filter((i) => i.key === catalog.combinationResultFor(x, y))
                expect(result).toHaveLength(1)
                expect(p.equipped.includes(result[0])).toBe(equipped)
            }
})
it("recusa excesso e luvas incompatíveis sem perda", () => {
    const { p, run, a } = setup()
    run("use", "chest")
    run("bag")
    for (let i = 0; i <= MAX_EQUIPPED_ITEMS; i++) {
        p.inventory.push({ id: "i" + (100 + i), key: "warmog" })
        run("equip", "i" + (100 + i))
    }
    expect(p.equipped).toHaveLength(MAX_EQUIPPED_ITEMS)
    expect(p.inventory).toHaveLength(1)
    p.inventory.push({ id: "i80", key: "thiefsgloves" })
    run("equip", "i80")
    expect(p.inventory).toHaveLength(2)
    while (p.inventory.length < economy.capacity) p.inventory.push({ id: "i" + (200 + p.inventory.length), key: "bow" })
    run("remove", p.equipped[0].id)
    expect(p.equipped).toHaveLength(MAX_EQUIPPED_ITEMS)
    run("close")
    const d = a.market.ground.find((d) => d.kind === "item")!
    run("use", d.id)
    expect(a.market.ground).toContain(d)
})
it("compra única, recusas idempotentes, saldo exato, venda sem reposição", () => {
    const { p, q, a, run } = setup()
    const o = a.market.offers[0]
    run("use", "shop")
    run("use", "shop", undefined, "b")
    const buy: Action = { op: "buy", id: o.id }
    expect(a.run("a", 3, buy, access)).toBe("Ouro insuficiente.")
    p.gold = q.gold = o.price
    a.run("a", 3, buy, access)
    expect(p.inventory).toHaveLength(0)
    const receipt = {}
    a.run("a", 4, buy, access, receipt)
    expect(receipt).toMatchObject({ purchase: { id: p.inventory[0].id, seq: 4 } })
    expect(a.run("a", 5, { op: "drop", id: p.inventory[0].id }, { ...access, place: () => undefined })).toBe("Sem espaço no chão.")
    a.run("b", 4, buy, access)
    expect(q.gold).toBe(o.price)
    expect(p.gold).toBe(0)
    const item = p.inventory[0]
    a.run("a", 6, { op: "sell", id: item.id }, access)
    const gold = p.gold
    a.run("a", 6, { op: "sell", id: item.id }, access)
    expect(p.gold).toBe(gold)
    expect(p.inventory).toHaveLength(0)
    expect(o.sold).toBe(true)
    expect(requestValid({ ...buy, id: 0 } as unknown as Action)).toBe(false)
    expect(a.run("a", 7, buy, { ...access, near: () => false })).toMatch(/longe/)
})
it("transporta somente cópias permanentes e rejeita DTO adulterado", () => {
    const { a, run, p } = setup()
    run("use", "chest")
    for (const d of [...a.market.ground]) run("use", d.id)
    run("bag")
    run("equip", p.inventory[0].id)
    const data = JSON.parse(JSON.stringify(a.carry()))
    const next = new AdventureEconomy(new AdventureLoot({ ...config, floor: 2 }, catalog), new Map(), ["a", "b"], data)
    expect(next.carry()).toEqual(data)
    expect(next.market.opened).toEqual([])
    expect(next.market.ground).toEqual([])
    expect(next.sequences.size).toBe(0)
    expect(next.players.get("a")!.equipped[0]).not.toBe(data.players[0].equipped[0])
    data.players[1].inventory.push(data.players[0].equipped[0])
    expect(() => restore(data, catalog)).toThrow()
    for (const invalid of [{ gold: -1 }, { gold: NaN }, { inventory: [{ id: "i9", key: "unknown" }] }, { equipped: [{ id: "i2~0", key: "warmog" }] }])
        expect(() => restore({ version: 1, players: [{ ...p, ...invalid }] }, catalog)).toThrow()
})
it("valida tentativa, vínculo da conexão e sequência antes de cobrar a oferta", () => {
    const session = new AdventureSession(() => {})
    session.lobby.add("a")
    session.lobby.attempt = "atual"
    const { a, p, q, run } = setup()
    run("use", "shop")
    const offer = a.market.offers[0]
    p.gold = q.gold = offer.price
    const protocol = new AdventureProtocol()
    const packet = {
        v: version,
        room: "sala",
        attempt: "atual",
        kind: "economy",
        data: { seq: 2, playerId: "b", action: { op: "buy", id: offer.id, price: 0 } },
    }
    session.onPacket = (id, msg) => {
        const { seq, action } = msg.data as { seq: number; action: Action }
        a.run(id, seq, action, access)
    }
    function deliver(id: string, attempt: string) {
        protocol.encode({ ...packet, attempt }, false, (text) => session["receive"](id, protocol.decode(text, false)!, false))
    }
    deliver("a", "anterior")
    deliver("intruso", "atual")
    expect(offer.sold).toBe(false)
    deliver("a", "atual")
    deliver("a", "atual")
    expect(p.gold).toBe(0)
    expect(p.inventory).toHaveLength(1)
    expect(q.inventory).toHaveLength(0)
    expect(q.gold).toBe(offer.price)
})
it("não comercializa temporários e não transporta sorteios, cargas ou fontes consumidas", () => {
    const { a, p, run } = setup()
    const gloves = { key: "thiefsgloves", id: "i42" }
    p.inventory.push(gloves)
    run("use", "shop")
    run("equip", gloves.id)
    const initial = a.carry()
    for (const item of loot.gloves(gloves.id)) {
        for (const op of ["drop", "remove", "sell", "combine"] as const) run(op, item.id, gloves.id)
    }
    expect(a.carry()).toEqual(initial)
    expect(a.market.ground).toEqual([])
    const nextLoot = new AdventureLoot({ ...config, floor: config.floor + 1 }, catalog)
    const restored = new AdventureEconomy(nextLoot, new Map(), ["a", "b"], JSON.parse(JSON.stringify(initial)))
    const u = hero()
    new AdventureEquipment(nextLoot).sync(u, restored.players.get("a")!.equipped)
    expect([...u.items].map((i) => i.key).sort()).toEqual([gloves, ...nextLoot.gloves(gloves.id)].map((i) => i.key).sort())
    expect(restored.carry()).toEqual(initial)
})
it("projeta o catálogo sem escopos e aplica sem restaurar vida, mana ou controles", () => {
    const u = hero(),
        gear = new AdventureEquipment(loot),
        base = stats(u)
    u.health = u.maxHealth * 0.37
    u.mana = 1
    u.frozen = true
    u.shield = 7
    for (const key of [...catalog.components(), ...catalog.completed()]) {
        const list = [{ key, id: key }],
            before = u.listenerCount("afterAttack")
        const forecast = projectStats(u, [...list, ...gear.temporary(list)], {})
        expect(u.listenerCount("afterAttack")).toBe(before)
        expect(stats(u)).toEqual(base)
        gear.sync(u, list)
        expect(stats(u), key).toEqual(forecast)
        expect(u.health / u.maxHealth).toBeCloseTo(0.37)
        expect(u.frozen).toBe(true)
        expect(u.shield).toBeGreaterThanOrEqual(7)
        gear.sync(u, [])
        expect(stats(u)).toEqual(base)
        expect(u.listenerCount("afterAttack")).toBe(before)
        expect(u.health / u.maxHealth).toBeCloseTo(0.37)
    }
})
it("mantém amplificação, cargas, temporários e acúmulos durante recálculo", () => {
    const g = new AdventureEquipment(loot),
        u = hero(),
        v = hero(),
        list: Copy[] = ["deathblade", "krakenslayer", "sword"].map((key, i) => ({ key, id: "i" + i }))
    g.sync(u, list)
    g.sync(v, [...list].reverse())
    expect(stats(u)).toEqual(stats(v))
    const damage = u.attackDamage
    const enemy = Object.assign(hero(), { team: u.scene.enemyTeam })
    u.adventureCombat!.contact(enemy)
    u.emit("afterAttack", enemy)
    expect(u.attackDamage).toBeGreaterThan(damage)
    const boosted = u.attackDamage
    g.sync(u, list.slice(0, 2))
    g.sync(u, list)
    expect(u.attackDamage).toBeCloseTo(boosted)
    const charge = [{ key: "crownguard", id: "i51" }]
    g.sync(u, charge)
    expect(u.shield).toBeGreaterThan(0)
    g.sync(u, [])
    v.shield = 0
    g.sync(v, charge)
    expect(v.shield).toBe(0)
    const gloves = [{ key: "thiefsgloves", id: "i78" }]
    g.sync(u, gloves)
    const keys = [...u.items].map((i) => i.key)
    expect(new Set(keys).size).toBe(MAX_EQUIPPED_ITEMS)
    g.sync(u, [])
    g.sync(u, gloves)
    expect([...u.items].map((i) => i.key)).toEqual(keys)
})
it("inclui a armadura acumulada por Titan na conversão de Quicksilver ao reequipar", () => {
    const g = new AdventureEquipment(loot),
        u = hero()
    const titan = { key: "titanresolve", id: "i1" },
        silver = { key: "quicksilver", id: "i2" }
    g.sync(u, [titan])
    const enemy = Object.assign(hero(), {team:u.scene.enemyTeam})
    u.takeDamage(1,enemy,'true')
    const expected = projectStats(u, [titan, silver], { i1: 1 })
    g.sync(u, [silver, titan])
    expect(stats(u)).toEqual(expected)
    g.sync(u, [titan])
    g.sync(u, [titan, silver])
    expect(stats(u)).toEqual(expected)
})
it("suspende comandos e conjuração automática sem pausar o mundo", () => {
    const u = hero(),
        e = new AdventureEncounter("a", "p"),
        c = new AdventureController(u, e, [])
    expect(c.canCast()).toBe(true)
    c.browsing = true
    expect(c.canCast()).toBe(false)
    expect(e.phase).toBe("playing")
})
it("só conta confronto, preserva o resto e descarta o escopo do cajado", () => {
    const u = hero(),
        g = new AdventureEquipment(loot),
        clock = { nowMs: 0 }
    Object.assign(u.scene, { combatClock: clock })
    const event = Phaser.Scenes.Events.PRE_UPDATE,
        previous = u.scene.events.listenerCount(event)
    const advance = (dt: number) => {
        clock.nowMs += dt
        u.adventureCombat?.advance()
        u.scene.events.emit(event)
    }
    const staff = [{ key: "archangelstaff", id: "i1" }],
        base = u.abilityPower
    g.sync(u, staff)
    const ap = u.abilityPower
    advance(2 * INTERVAL_MS)
    expect(u.abilityPower).toBe(ap)
    u.target = hero()
    Object.assign(u.target, {team:u.scene.enemyTeam})
    advance(INTERVAL_MS)
    expect(u.abilityPower).toBe(ap)
    u.adventureCombat!.contact(u.target)
    advance(INTERVAL_MS / 2)
    g.sync(u, [...staff, { id: "i2", key: "bow" }])
    advance(INTERVAL_MS / 2)
    expect(u.abilityPower).toBeGreaterThan(ap)
    const earned = u.abilityPower
    u.target = undefined
    advance(INTERVAL_MS)
    g.sync(u, staff)
    expect(u.abilityPower).toBeGreaterThan(earned)
    advance(5000)
    expect(u.abilityPower).toBeCloseTo(ap)
    g.sync(u, [])
    expect(u.abilityPower).toBe(base)
    expect(u.scene.events.listenerCount(event)).toBe(previous)
})
it("preserva a carga de limiar na transferência, sem rearmar a cada troca", () => {
    const g = new AdventureEquipment(loot),
        u = hero(),
        v = hero(),
        copy = [{ key: "sterak", id: "i6" }]
    g.sync(u, copy)
    u.health = 1
    u.emit("damage-taken")
    expect(u.shield).toBeGreaterThan(0)
    g.sync(u, [])
    g.sync(v, copy)
    v.health = 1
    v.emit("damage-taken")
    expect(v.shield).toBe(0)
})
it("preserva a retaliação de Bramble Vest em ataques básicos com Night Edge", () => {
    const u = hero(),
        attacker = hero()
    u.control = new AdventureController(u, new AdventureEncounter("a", "p"), [])
    new AdventureEquipment(loot).sync(u, [
        { id: "i1", key: "nightedge" },
        { id: "i2", key: "bramblevest" },
    ])
    const hp = attacker.health
    u.takeDamage(1, attacker, "normal")
    expect(attacker.health).toBe(hp)
    const before = u.health
    attacker.onAttackLand("normal", u)
    expect(u.health).toBeLessThan(before)
    expect(u.health).toBeGreaterThan(0)
    expect(attacker.health).toBeLessThan(hp)
})
it("não deixa a reação de Ionic Spark atravessar cobertura", () => {
    const u = hero(),
        v = hero(),
        g = new AdventureEquipment(loot),
        walls = [{ x: 20, y: 0, width: 5, height: 100 }]
    u.control = new AdventureController(u, new AdventureEncounter("a", "p"), walls)
    Object.assign(u.scene.enemyTeam, { contains: () => true })
    Object.defineProperty(u.scene, "arena", { value: { grid: { cellW: tile, cellH: tile } } })
    g.sync(u, [{ id: "i5", key: "ionicspark" }])
    const hp = v.health
    const cast = () =>
        u.scene.events.emit(
            "creature-cast",
            v,
            new Map([
                [u, { x: 10, y: 10 }],
                [v, { x: 40, y: 10 }],
            ]),
        )
    cast()
    expect(v.health).toBe(hp)
    walls.length = 0
    cast()
    expect(v.health).toBeLessThan(hp)
    const after = v.health
    g.sync(u, [])
    cast()
    expect(v.health).toBe(after)
})
