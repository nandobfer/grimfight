import { expect, it } from "vitest"
import { AdventureItemDrag, type Destination } from "../../src/game/systems/Adventure/Economy/AdventureItemDrag"

const resolver = new AdventureItemDrag({
    components: () => ["rod"],
    completed: () => ["staff"],
    combinationResultFor: (a, b) => (a === "rod" && b === "rod" ? "staff" : null),
})
const rod = (id: string) => ({ key: "rod", id })
const wallet = { playerId: "me", gold: 10, equipped: [rod("w")], inventory: [rod("a"), rod("b"), { id: "c", key: "staff" }] }
const offers = [{ ...rod("o"), sold: false, price: 1 }]
const bag = (index: number) => ({ area: "bag", index }) as const,
    gear = (index: number) => ({ area: "gear", index }) as const
const resolve = (id: string, d: Destination) => resolver.resolve(id, d, wallet, offers, true)
it('protege a poção fora da mochila e aceita compra e reorganização',()=>{
    const potion={key:'healthpotion',id:'i1'}
    const state={...wallet,inventory:[potion,rod('i2')]}
    for(const dest of ['world','shop','cancel',gear(0),gear(1)] as const)
        expect(resolver.resolve(potion.id,dest,state,[],true).op).toBe('cancel')
    expect(resolver.resolve(potion.id,bag(1),state,[],true)).toEqual({op:'move',other:'i2'})
    expect(resolver.resolve('potion',bag(1),state,[{...potion,id:'potion',sold:false,price:10}],true).op).toBe('buy')
})
it("mostra a receita das luvas na oferta mesmo quando a fusão equipada é proibida", () => {
    const gloves = new AdventureItemDrag({
        components: () => ["gloves"],
        completed: () => ["thiefsgloves", "deathblade"],
        combinationResultFor: (a, b) => (a === "gloves" && b === "gloves" ? "thiefsgloves" : null),
    })
    const equipped = [{ id: "w", key: "gloves" }, { id: "c", key: "deathblade" }]
    const state = { ...wallet, equipped, inventory: [{ id: "a", key: "gloves" }] }
    const stock = [{ ...offers[0], key: "gloves" }]
    expect(gloves.resolve("o", gear(0), state, stock, true)).toMatchObject({ op: "preview", result: "thiefsgloves" })
    expect(gloves.resolve("a", gear(0), state, stock, true).op).toBe("cancel")
    expect(gloves.resolve("w", bag(0), state, stock, true).op).toBe("cancel")
    const held = { ...wallet, inventory: [{ id: "g", key: "thiefsgloves" }], equipped: [equipped[1]] }
    expect(gloves.resolve("g", gear(1), held, [], false)).toMatchObject({ op: "cancel", hint: expect.stringContaining("Luvas") })
    expect(gloves.resolve("g", gear(0), { ...held, equipped: [] }, [], false).op).toBe("equip")
})
it("identifica o par, a cópia e a ação pelo destino", () => {
    expect(resolve("a", bag(1))).toEqual({ op: "pair", other: "b", result: "staff" })
    expect(resolve("a", bag(0)).op).toBe("cancel")
    expect(resolve("a", bag(2)).op).toBe("move")
    expect(resolve("a", gear(0)).op).toBe("pair")
    expect(resolve("c", gear(0)).op).toBe("cancel")
    expect(resolve("c", gear(1)).op).toBe("equip")
    expect(resolve("w", bag(0)).op).toBe("pair")
    expect(resolve("w", bag(2)).op).toBe("remove")
    for (const id of ["a", "w"]) {
        expect(resolve(id, "world").op).toBe("drop")
        expect(resolve(id, "cancel").op).toBe("cancel")
        expect(resolve(id, "shop").op).toBe("sell")
    }
    for (const d of ["world", "shop"] as const) for (const id of ["o", "w~1"]) expect(resolve(id, d).op).toBe("cancel")
})
it("oferta apenas informa no equipamento e compra na mochila", () => {
    expect(resolve("o", gear(0))).toMatchObject({ op: "preview", result: "staff" })
    expect(resolve("o", bag(0))).toEqual({ op: "buy", other: "a", result: "staff" })
    expect(resolve("o", bag(19))).toEqual({ op: "buy" })
    expect(resolve("o", bag(2))).toEqual({ op: "buy" })
    expect(resolver.resolve("o", bag(0), wallet, [{ ...offers[0], sold: true }], true)).toEqual({ op: "buy" })
    expect(resolver.resolve("o", bag(0), wallet, [], true)).toEqual({ op: "cancel" })
})
