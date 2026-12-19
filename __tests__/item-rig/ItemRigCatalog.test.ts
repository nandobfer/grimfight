import { expect, it, vi } from "vitest"
import { readFileSync } from 'node:fs'
import ts from 'typescript'
import { catalog } from "../../scripts/item-rig/catalog.ts"
import { itemRigs } from "../../assets-src/items/index.ts"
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
vi.mock("../../src/game/tools/RNG", () => ({ RNG: { uuid: () => crypto.randomUUID() } }))

it("exports exactly the live registry and keeps anvil data free of sprites", () => {
    const keys = catalog()
    expect([...keys.keys()]).toEqual(ItemRegistry.entries())
    for (const [key, category] of keys) {
        const item = ItemRegistry.create(key, {} as Game, true)
        expect(item.sprite).toBeUndefined()
        expect(ItemRegistry.categoryOf(item)).toBe(category)
    }
    for (const [key, rig] of Object.entries(itemRigs)) expect(keys.get(key)).toBe(rig.category)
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
            if (name.getText(file) !== 'itemRigs' || !initializer || !ts.isObjectLiteralExpression(initializer)) continue
            for (const property of initializer.properties) {
                const key = property.name
                if (!key || !(ts.isIdentifier(key) || ts.isStringLiteral(key))) throw Error('Expected explicit item rig key')
                keys.push(key.text)
            }
        }
    }
    expect(keys).toEqual(Object.keys(itemRigs))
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

it("shares one output for two recipes with the same result", () => {
    expect(catalog(`ItemRegistry.registerCompleted("a", A, ["b","c"]); ItemRegistry.registerCompleted("a", A, ["d","e"])`).size).toBe(1)
})
