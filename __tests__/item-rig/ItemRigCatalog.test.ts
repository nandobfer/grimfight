import { expect, it, vi } from "vitest"
import { readFileSync } from 'node:fs'
import ts from 'typescript'
import { catalog } from "../../scripts/item-rig/catalog.ts"
import { itemRigs, registerRigs, healthpotion } from "../../assets-src/items/index.ts"

it('keeps the adventure consumable outside equipment rigs',()=>{
    expect(healthpotion.parts.length).toBeGreaterThan(0)
    expect(itemRigs).not.toHaveProperty('healthpotion')
})
import { rod } from '../../assets-src/items/staves/rod.ts'
import { archangelstaff } from '../../assets-src/items/staves/archangelstaff.ts'
import { voidstaff } from '../../assets-src/items/staves/voidstaff.ts'
import { ludenstempest } from '../../assets-src/items/staves/ludenstempest.ts'
import { sword } from "../../assets-src/items/pilots/sword.ts"
import { deathblade } from "../../assets-src/items/pilots/deathblade.ts"
import { trinityforce } from "../../assets-src/items/pilots/trinityforce.ts"
import { bow } from "../../assets-src/items/pilots/bow.ts"
import { lastwhisper } from "../../assets-src/items/pilots/lastwhisper.ts"
import { giantslayer } from "../../assets-src/items/pilots/giantslayer.ts"
import { krakenslayer } from "../../assets-src/items/pilots/krakenslayer.ts"
import { goldcollector } from '../../assets-src/items/firearms/goldcollector.ts'
import { rapidfirecannon } from '../../assets-src/items/firearms/rapidfirecannon.ts'
import { hextechgunblade } from '../../assets-src/items/firearms/hextechgunblade.ts'
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import type { Game } from "../../src/game/scenes/Game"

vi.mock("phaser", async () => (await import("../game-items/phaserDeepMock")).createDeepPhaserMock())
vi.mock("../../src/game/tools/RNG", () => ({ RNG: { uuid: () => crypto.randomUUID(), pick: (keys: string[]) => keys[0] } }))

it("exports exactly the live registry and keeps anvil data free of sprites", () => {
    const keys = catalog()
    expect([...keys.keys()]).toEqual(ItemRegistry.entries())
    for (const [key, category] of keys) {
        const item = ItemRegistry.create(key, {} as Game, true)
        expect(item.sprite).toBeUndefined()
        expect(ItemRegistry.categoryOf(item)).toBe(category)
    }
    for (const [key, rig] of Object.entries(itemRigs)) expect(keys.get(key)).toBe(rig.category)
    expect(Object.keys(itemRigs).sort()).toEqual([...keys.keys()].sort())
    expect(keys.has("table")).toBe(false)
    expect(keys.has("dragonsclaw")).toBe(false)
})

it.each(Object.entries({ sword, deathblade, trinityforce }))("keeps the original pilot for %s", (key, rig) => {
    expect(itemRigs[key]).toBe(rig)
})

it.each(Object.entries({ bow, lastwhisper, giantslayer, krakenslayer }))("keeps the authored rig for %s", (key, rig) => {
    expect(itemRigs[key]).toBe(rig)
    expect(rig.category).toBe(key === "bow" ? "component" : "completed")
})

it.each(Object.entries({ goldcollector, rapidfirecannon, hextechgunblade }))('keeps the authored mechanism for %s', (key, rig) => {
    expect(itemRigs[key]).toBe(rig)
    expect(rig.category).toBe(key === 'hextechgunblade' ? 'completed' : 'artifact')
})

it.each(Object.entries({ rod, archangelstaff, voidstaff, ludenstempest }))('keeps the authored staff for %s', (key, rig) => {
    expect(itemRigs[key]).toBe(rig)
    expect(rig.category).toBe(key === 'rod' ? 'component' : key === 'ludenstempest' ? 'artifact' : 'completed')
})

it.each([
    ['vest','vest','bramblevest'], ['vest','cloak','gargoylestoneplate'],
    ['belt','belt','warmog'], ['tear','belt','spiritvisage'],
])('previews the armor recipe %s + %s in either order', (a,b,result) => {
    expect(ItemRegistry.combinationResultFor(a,b)).toBe(result)
    expect(ItemRegistry.combinationResultFor(b,a)).toBe(result)
})

it('declares each authored key once before object evaluation', () => {
    const source = readFileSync('assets-src/items/index.ts', 'utf8')
    const file = ts.createSourceFile('index.ts', source, ts.ScriptTarget.Latest)
    const keys: string[] = []
    for (const statement of file.statements) {
        if (!ts.isVariableStatement(statement)) continue
        for (const { name, initializer } of statement.declarationList.declarations) {
            if (name.getText(file) !== 'itemRigs' || !initializer || !ts.isCallExpression(initializer)) continue
            for (const entry of initializer.arguments) {
                if (!ts.isObjectLiteralExpression(entry) || entry.properties.length !== 1 || !ts.isShorthandPropertyAssignment(entry.properties[0])) throw Error('Expected one explicit rig per entry')
                keys.push(entry.properties[0].name.text)
            }
        }
    }
    const sortedKeys = keys.sort()
    expect(sortedKeys).toEqual(Object.keys(itemRigs).sort())
    expect(sortedKeys).toEqual(`sword deathblade trinityforce bloodthirster infinityedge guinsoo lichbane flickerblade witsend
        bow lastwhisper giantslayer krakenslayer goldcollector rapidfirecannon hextechgunblade rod archangelstaff voidstaff ludenstempest
        tear bluebuff redbuff talismanofascension ionicspark morello manazane dawncore innervatinglocket sinergizer
        gloves thiefsgloves jeweledgauntlet handofjustice sterak seekersarmguard vest bramblevest gargoylestoneplate warmog spiritvisage unendingdespair
        cloak belt nightedge quicksilver rabadon sunfire
        titanresolve adaptivehelm crownguard protectorsvow evenshroud steadfastheart
        shojin hullcrusher titanichydra strikersflail dragonclaw nashor prowlersclaw`.split(/\s+/).sort())
    expect(() => registerRigs({ sword }, { sword: deathblade })).toThrow('Duplicate item rig: sword')
})

it.each([
    ['sword','vest','nightedge'], ['cloak','gloves','quicksilver'], ['rod','rod','rabadon'],
    ['sword','tear','shojin'], ['belt','gloves','strikersflail'], ['cloak','cloak','dragonclaw'],
    ['belt','vest','sunfire'], ['sword','cloak','bloodthirster'],
    ['bow','vest','titanresolve'], ['tear','cloak','adaptivehelm'], ['rod','vest','crownguard'],
    ['tear','vest','protectorsvow'], ['belt','cloak','evenshroud'], ['vest','gloves','steadfastheart'],
])('previews %s + %s as %s in either order', (a,b,result) => {
    expect(ItemRegistry.combinationResultFor(a,b)).toBe(result)
    expect(ItemRegistry.combinationResultFor(b,a)).toBe(result)
})

it.each([['rod','tear','archangelstaff'], ['bow','tear','voidstaff'], ['rod','bow','nashor'], ['rod','belt','morello']])(
    'previews %s + %s as %s', (a,b,result) => {
        expect(ItemRegistry.combinationResultFor(a,b)).toBe(result)
        expect(ItemRegistry.combinationResultFor(b,a)).toBe(result)
    }
)

it.each([
    ['gloves','gloves','thiefsgloves'], ['rod','gloves','jeweledgauntlet'],
    ['tear','gloves','handofjustice'], ['sword','belt','sterak'],
])('previews the gauntlet recipe %s + %s in either order', (a,b,result) => {
    expect(ItemRegistry.combinationResultFor(a,b)).toBe(result)
    expect(ItemRegistry.combinationResultFor(b,a)).toBe(result)
})

it('shows the same gun blade for both component orders', () => {
    expect(ItemRegistry.combinationResultFor('sword', 'rod')).toBe('hextechgunblade')
    expect(ItemRegistry.combinationResultFor('rod', 'sword')).toBe('hextechgunblade')
})

it('keeps Prowler’s Claw exclusive to artifacts', () => {
    expect(ItemRegistry.artifacts()).toContain('prowlersclaw')
    for (const a of ItemRegistry.components()) for (const b of ItemRegistry.components()) {
        expect(ItemRegistry.combinationResultFor(a,b)).not.toBe('prowlersclaw')
    }
})

it("shares one output for two recipes with the same result", () => {
    expect(catalog(`ItemRegistry.registerCompleted("a", A, ["b","c"]); ItemRegistry.registerCompleted("a", A, ["d","e"])`).size).toBe(1)
})
