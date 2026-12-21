import { it, expect, vi } from "vitest"
import { material } from "../../src/game/systems/Adventure/Dungeon/DungeonComposition"
import { hasDetour } from "../../src/game/systems/Adventure/Dungeon/DungeonValidation"
import { generate, presets, tile, world, type Config } from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
import { DungeonGeometry, openingMs } from "../../src/game/systems/Adventure/Dungeon/DungeonGeometry"
import { freeSpawn, clearLine } from "../../src/game/systems/Adventure/AdventureGeometry"
import { AdventureInteraction } from "../../src/game/systems/Adventure/AdventureInteraction"
import { wallContact } from "../../src/game/systems/Adventure/AdventureFlight"
import atlas from "../../public/assets/arenas/dark-dungeon-adventure.json"
import { AdventureInput } from "../../src/game/systems/Adventure/AdventureInput"
import { AdventureEncounter } from "../../src/game/systems/Adventure/AdventureEncounter"
import { encounters, densities, budgets } from "../../src/game/systems/Adventure/Dungeon/DungeonEncounters"
const definitions = ["skeleton", "zombie", "armored_skeleton", "skeleton_archer"].map((name, i) => ({
    name,
    challengeRating: 2 + i * 0.4,
}))

const base: Config = { seed: 0, theme: "dark-dungeon", floor: 1, size: "medium" }
it("mantém as consultas locais equivalentes à varredura completa antes e depois de abrir", () => {
    const map = generate({ ...base, size: "large" }),
        geo = new DungeonGeometry(map)
    for (const door of geo.doors) {
        const r = door.bounds
        const x = r.x + r.width / 2,
            y = r.y + r.height / 2
        const dx = r.width === tile ? tile : 0,
            dy = r.height === tile ? tile : 0
        const a = { x: x - dx, y: y - dy },
            b = { x: x + dx, y: y + dy }
        for (const opened of [false, true]) {
            if (opened) {
                door.activate()
                geo.tick(openingMs, () => {})
            }
            for (const [prev, position] of [
                [a, b],
                [b, a],
            ]) {
                const body = { prev, position, width: 0, height: 0, isCircle: true, halfWidth: 0 }
                const hit = wallContact(body, geo.nearby(prev, position))
                expect(hit).toEqual(wallContact(body, geo.walls))
                expect(!!hit).toBe(!opened)
                expect(clearLine(prev, position, geo)).toBe(opened)
            }
        }
    }
    for (const a of map.rooms)
        for (const b of map.rooms) {
            const from = world(a),
                to = world(b)
            expect(clearLine(from, to, geo)).toBe(clearLine(from, to, geo.walls))
        }
})
it("distingue um ciclo lateral de uma rota alternativa para a antessala", () => {
    const n = [[1], [0, 2, 3, 4], [1], [1, 4], [1, 3]]
    expect(hasDetour(n, 0, 2)).toBe(false)
    expect(hasDetour(n, 0, 3)).toBe(true)
})
it("recompõe um bloco fora de ordem sem modificar o piso físico", () => {
    const m = generate(base),
        cells = m.cells.slice(),
        start = m.room("entrada")
    const points = Array.from({ length: 64 }, (_, i) => ({ x: start.x + (i % 8) - 4, y: start.y + Math.floor(i / 8) - 4 }))
    const sample = ({ x, y }: { x: number; y: number }) => material(m, x, y, 20)
    const forward = points.map(sample)
    expect(points.reverse().map(sample).reverse()).toEqual(forward)
    expect(forward.some((p) => p.mask)).toBe(true)
    expect(forward.some((p) => p.stone)).toBe(true)
    expect(m.cells).toEqual(cells)
})
for (const size of Object.keys(presets) as Config["size"][])
    it(`1000 plantas ${size}`, () => {
        const routes = new Set<string>(),
            distances = []
        const fallback = generate({ ...base, size }, 0)
        expect(fallback.distance).toBeGreaterThan(0)
        for (let i = 0; i < 1000; i++) {
            const c = { ...base, size, seed: i === 999 ? 0xffffffff : i, floor: (i % 11) + 1 }
            const m = generate(c),
                g = new DungeonGeometry(m),
                w = m.width
            if (i % 100 === 0) expect(generate(c)).toEqual(m)
            distances.push(m.distance)
            const gate = m.room("chefe"),
                entry = m.room("entrada")
            routes.add([entry.id, gate.id, ...m.links.map((l) => l.a + ":" + l.b).sort()].join(","))
            expect(m.links.length).toBeGreaterThanOrEqual(m.rooms.length)
            const n = m.rooms.map(() => [] as number[])
            for (const { a, b } of m.links) {
                n[a].push(b)
                n[b].push(a)
            }
            expect(hasDetour(n, entry.id, m.room("recrutamento").id)).toBe(true)
            expect(m.links.filter((l) => l.a === gate.id || l.b === gate.id)).toHaveLength(1)
            expect(m.links.filter((l) => l.a === entry.id || l.b === entry.id).every((l) => l.door)).toBe(true)
            const closed = m.distances(true),
                open = m.distances()
            expect(closed[gate.y * w + gate.x]).toBe(-1)
            expect(m.rooms.every((r) => r === gate || closed[r.y * w + r.x] >= 0)).toBe(true)
            expect(
                m.cells.every((f, k) => !f || (open[k] >= 0 && k % w > 0 && k % w < w - 1 && k >= w && k < m.cells.length - w)),
            ).toBe(true)
            const groups = encounters(m, c, definitions),
                [min, max] = densities[size]
            const ordinary=groups.filter(g=>g.room!==m.treasure?.room)
            expect(ordinary.length >= min && ordinary.length <= max).toBe(true)
            expect(
                ordinary.every(
                    ({ room, zone, cost, members }) =>
                        m.rooms[room].role === "sala" &&
                        cost >= budgets[zone][0] &&
                        cost <= budgets[zone][1] &&
                        members.length <= 3 &&
                        members.filter((u) => u.name === "skeleton_archer").length <= 1 &&
                        members.every((u) => u.patrol.length),
                ),
            ).toBe(true)
            const spawns = [world(entry), ...groups.flatMap((g) => g.members.map((m) => m.origin))]
            expect(new Set(spawns.map((p) => p.x + p.y * 10000)).size).toBe(spawns.length)
            expect(spawns.every(({ x, y }) => freeSpawn({ x: x - 32, y: y - 32, width: 64, height: 64 }, g.floor, g.walls))).toBe(true)
            // Rasterize the consolidated physical rectangles back to cells; the flood above
            // then proves passage of a full 64x64 box between adjacent cell centres.
            const solids = new Uint8Array(m.cells.length)
            for (const r of g.walls)
                if (!("gate" in r))
                    for (let y = r.y; y < r.y + r.height; y += tile) {
                        const k = (y / tile) * w + r.x / tile
                        solids.fill(1, k, k + r.width / tile)
                    }
            expect(solids.every((v, k) => v !== m.cells[k])).toBe(true)
            for (const { bounds: b } of g.doors) {
                const x = b.x + b.width / 2,
                    y = b.y + b.height / 2
                for (const side of [-1, 1]) {
                    g.interaction.resolve({ x: x + (b.width === 64 ? 64 * side : 0), y: y + (b.height === 64 ? 64 * side : 0) })
                    if (g.interaction.near?.bounds !== b) throw Error(JSON.stringify({ c, b }))
                }
            }
        }
        expect(routes.size).toBeGreaterThan(900)
        console.log(size, routes.size, Math.min(...distances), Math.max(...distances), distances.reduce((n, d) => n + d, 0) / 1000)
    }, 60000)

it("revalida clique e teclado, parede, alvo distante e liberação sincronizada", () => {
    const m = generate(base),
        g = new DungeonGeometry(m),
        [door, other] = g.doors,
        b = door.bounds
    const cursor = { x: b.x + 32, y: b.y + 32 },
        a = { x: cursor.x - (b.width === 64 ? 80 : 0), y: cursor.y - (b.height === 64 ? 80 : 0) },
        z = { x: 2 * cursor.x - a.x, y: 2 * cursor.y - a.y }
    g.interaction.resolve(a, other.bounds, other.bounds)
    expect(g.interaction.hovered).toBe(other)
    expect(door.available()).toBe(true)
    const blocked = new AdventureInteraction([door], [{ ...a, width: 5, height: 5 }])
    blocked.resolve(a, cursor, "key")
    expect(door.available()).toBe(true)
    for (const action of ["key", cursor] as const) {
        const geo = new DungeonGeometry(m)
        geo.interaction.resolve(a, cursor, action)
        geo.tick(openingMs / 2, () => {
            throw Error("early")
        })
        expect(clearLine(a, z, geo)).toBe(false)
        geo.interaction.resolve(z, cursor, action)
        geo.tick(openingMs / 2, (r) => expect(r).toBe(b))
        expect(clearLine(a, z, geo)).toBe(true)
        expect(geo.interaction.hovered).toBeUndefined()
    }
    expect(generate({ ...base, floor: 2 }).cells).not.toEqual(m.cells)
    expect(() => generate({ ...base, seed: -1 })).toThrow()
})
it("exporta todas as máscaras e fases nas duas orientações", () => {
    const frames = Object.keys(atlas.frames)
    for (let i = 1; i <= 15; i++) expect(frames).toContain("wall" + i)
    for (const prefix of ["door", "gate"])
        for (let i = 0; i <= 5; i++) for (const suffix of ["", "v"]) expect(frames).toContain(prefix + i + suffix)
    expect(frames.length).toBe(44)
})

it("consome uma ação por passo, reprojeta o ponteiro e descarta entradas antigas", () => {
    const target = new EventTarget(),
        view = { x: 0, y: 0, width: 500, height: 300 }
    const canvas = Object.assign(new EventTarget(), { getBoundingClientRect: () => view })
    const encounter = new AdventureEncounter("a", "b")
    vi.stubGlobal("window", target)
    vi.stubGlobal("document", new EventTarget())
    vi.stubGlobal("HTMLInputElement", class extends EventTarget {})
    try {
        const input = new AdventureInput(
            canvas as unknown as HTMLCanvasElement,
            encounter,
            () => {
                encounter.toggle()
                input.clear()
            },
            () => {},
        )
        const key = (repeat = false) => target.dispatchEvent(Object.assign(new Event("keydown"), { code: "KeyE", repeat }))
        const mouse = (event: string) => canvas.dispatchEvent(Object.assign(new Event(event), { button: 0, clientX: 30, clientY: 60 }))
        const sample = (x = 0) => {
            input.sample(view, { ...view, x })
            return encounter.command?.interaction
        }
        mouse("pointermove")
        key()
        expect(sample()).toBe("key")
        expect(input.cursor?.x).toBe(30)
        key(true)
        expect(sample(40)).toBeUndefined()
        expect(input.cursor?.x).toBe(70)
        key()
        mouse("click")
        expect(sample()).toEqual({ x: 70, y: 60 })
        expect(sample()).toBeUndefined()
        key()
        target.dispatchEvent(new Event("blur"))
        mouse("click")
        key()
        encounter.toggle()
        expect(sample()).toBeUndefined()
        input.dispose()
        key()
        mouse("click")
        expect(sample()).toBeUndefined()
    } finally {
        vi.unstubAllGlobals()
    }
})
it('valida a reanimação pelo socorrista que enviou o comando', () => {
    const host = { x: 0, y: 0 }, guest = { x: 1, y: 0 }
    const interactions = new AdventureInteraction([{
        id: -513, label: 'Reanimar', bounds: { x: 10, y: 0, width: 5, height: 5 },
        available: actor => actor === guest, activate() {},
    }], [])
    const shrine = interactions.elements[0]
    expect(interactions.eligible(host, shrine)).toBe(false)
    expect(interactions.eligible(guest, shrine)).toBe(true)
    expect(interactions.at(guest, shrine.bounds)).toBe(shrine)
    expect(interactions.at(host, shrine.bounds)).toBeUndefined()
})
it('revalidates the exact touched object, including after a same-label replacement',()=>{
    const hero={x:0,y:0}, item={id:1,label:'Coletar',bounds:{x:1,y:0,width:5,height:5},available:()=>true,activate() {}}
    const s=new AdventureInteraction([item],[]), used:number[]=[]
    const use=()=>s.resolve(hero,undefined,'key',t=>used.push(t.id),item)
    expect(s.at(hero,{x:2,y:1})).toBe(item)
    s.elements[0]={...item,id:2}
    use()
    s.elements[0]=item
    s.visible=()=>false
    use()
    s.visible=()=>true
    use()
    expect(used).toEqual([1])
})
