import type { Point } from "../AdventureTypes"
import { AdventureLoot, type Source } from "./AdventureLoot"
import { economy } from "./AdventureEconomyBalance"
import { restore, transfer, supportedItems, type Carry, type Copy } from "./AdventureInventory"

export type Action = {
    op: "use" | "buy" | "sell" | "equip" | "remove" | "combine" | "drop" | "move" | "bag" | "close" | "debug" | "spawn"
    id: string
    other?: string
}
type Drop = { kind: "item"; item: Copy } | { kind: "gold"; amount: number }
export type Ground = Point & { id: string } & Drop
export type Receipt = { share?: number; purchase?: { seq: number; id: string; target?: string } }
export type Market = { offers: ReturnType<AdventureLoot["stock"]>; opened: string[]; ground: Ground[] }
export type Panel = "bag" | "shop" | "recruit" | "debug" | ""
export type Access = { position: Point; near: (id: string) => boolean; place: (point: Point, ground: Ground[]) => Point | undefined }
export function requestValid(a: Action) {
    return (
        !!a &&
        ["use", "buy", "sell", "equip", "remove", "combine", "drop", "move", "bag", "close", "debug", "spawn"].includes(a.op) &&
        (!(a.op === 'debug' || a.op === 'spawn') || (a.other === undefined && Object.keys(a).every(k => ['op','id','other'].includes(k)))) &&
        typeof a.id === "string" &&
        a.id.length <= 80 &&
        (a.other === undefined || (typeof a.other === "string" && a.other.length <= 80))
    )
}
export class AdventureEconomy {
    readonly players: ReturnType<typeof restore>
    readonly market: Market
    readonly panels = new Map<string, Panel>()
    readonly sequences = new Map<string, number>()
    private rewarded = new Set<string>()
    private serial = 0
    // A separate descending range keeps ordinary loot IDs (and glove seeds) unchanged.
    private debugSerial = Number.MAX_SAFE_INTEGER
    private reserved = new Set<string>()
    revision = 0
    constructor(
        readonly loot: AdventureLoot,
        readonly chests: Map<string, "chest" | "treasure">,
        ids: string[],
        carry?: Carry,
    ) {
        this.market = { offers: loot.stock(), opened: [], ground: [] }
        this.players = restore(
            carry ?? { version: 1, players: ids.map((playerId) => ({ playerId, gold: 0, inventory: [], equipped: [] })) },
            loot.catalog,
        )
        if (ids.length !== this.players.size || new Set(ids).size !== ids.length || ids.some((id) => !this.players.has(id)))
            throw Error("Grupo incompatível")
        for (const p of this.players.values()) for (const i of [...p.inventory, ...p.equipped]) this.reserved.add(i.id)
    }
    carry(): Carry {
        return { version: 1, players: structuredClone([...this.players.values()]) }
    }
    reserve(wallet: Carry["players"][number]) {
        for (const i of [...wallet.inventory, ...wallet.equipped]) this.reserved.add(i.id)
    }
    prepare(wallet: Carry["players"][number]) {
        if (wallet.equipped.length) return
        const keys = this.loot.catalog.completed().filter((k) => k !== "thiefsgloves")
        wallet.equipped = keys.slice(0, 3).map((key) => ({ id: this.next(), key }))
    }
    prize(position: Point) {
        if (this.rewarded.has("king")) return
        this.rewarded.add("king")
        for (const wallet of this.players.values()) wallet.gold += economy.complete.price
        this.put({ kind: "item", item: { id: this.next(), key: this.loot.king() } }, position)
    }
    private next() {
        let id: string
        do id = "i" + ++this.serial
        while (this.reserved.has(id))
        return id
    }
    private put(drop: Drop, point: Point) {
        this.market.ground.push({ id: "drop:" + ++this.serial, ...drop, x: point.x, y: point.y })
    }
    reward(source: Source, id: string, access: Access) {
        if (this.rewarded.has(id)) return false
        this.rewarded.add(id)
        const { gold, keys } = this.loot.roll(source, id)
        const place = () => access.place(access.position, this.market.ground) ?? access.position
        this.put({ kind: "gold", amount: gold }, place())
        for (const key of keys) this.put({ kind: "item", item: { id: this.next(), key } }, place())
        this.revision++
        return true
    }
    run(player: string, seq: number, a: Action, access: Access, receipt: Receipt = {}) {
        const p = this.players.get(player)
        if (!p || !requestValid(a) || !Number.isSafeInteger(seq) || seq <= (this.sequences.get(player) ?? 0)) return
        this.sequences.set(player, seq)
        const panel = this.panels.get(player),
            m = this.market,
            catalog = this.loot.catalog
        const full = p.inventory.length >= economy.capacity
        const ok = (message = "") => {
            this.revision++
            return message
        }
        if (a.op === 'debug') {
            if (panel || a.id) return 'Feche o painel.'
            this.panels.set(player, 'debug')
            return ok()
        }
        if (a.op === 'spawn') {
            if (panel !== 'debug' || !supportedItems(catalog).has(a.id)) return 'Item indisponível.'
            if (full) return 'Mochila cheia.'
            let id: string
            do id = 'i' + this.debugSerial--
            while (this.reserved.has(id))
            this.reserved.add(id)
            p.inventory.push({ id, key: a.id })
            return ok('Item criado.')
        }
        if (panel === 'debug' && a.op !== 'close') return 'Feche o painel.'
        if (a.op === "close" || a.op === "bag") {
            this.panels.set(player, a.op === "bag" ? "bag" : "")
            return ok()
        }
        if (a.op === "use") {
            if (panel) return "Feche o painel."
            const chest = this.chests.get(a.id),
                d = m.ground.find((x) => x.id === a.id)
            if (chest && m.opened.includes(a.id)) return "Baú já saqueado."
            if (!chest && !d && a.id !== "shop") return "Outro jogador já coletou este item."
            if (!access.near(a.id)) return "Aproxime-se."
            if (chest) {
                this.reward(chest, a.id, access)
                m.opened.push(a.id)
                return "Baú aberto"
            }
            if (!d) {
                this.panels.set(player, "shop")
                return ok()
            }
            if (d.kind === "gold") {
                m.ground.splice(m.ground.indexOf(d), 1)
                const share = Math.floor(d.amount / this.players.size)
                for (const wallet of this.players.values()) wallet.gold += share
                receipt.share = share
                return ok()
            }
            if (full) return "Mochila cheia."
            m.ground.splice(m.ground.indexOf(d), 1)
            p.inventory.push(d.item)
            return ok("Item coletado")
        }
        if (!panel) return "Abra a mochila."
        if ((a.op === "buy" || a.op === "sell") && (panel !== "shop" || !access.near("shop"))) return "Você está longe do comerciante."
        if (a.op === "buy") {
            const offer = m.offers.find((o) => o.id === a.id)
            if (!offer || offer.sold) return "Esta oferta já foi comprada."
            if (p.gold < offer.price) return "Ouro insuficiente."
            if (full) return "Mochila cheia."
            offer.sold = true
            p.gold -= offer.price
            const id = this.next()
            const target = p.inventory.find((i) => i.id === a.other && catalog.combinationResultFor(offer.key, i.key))
            p.inventory.push({ id, key: offer.key })
            receipt.purchase = { seq, id, target: target?.id }
            return ok("Compra realizada")
        }
        const bag = p.inventory,
            all = [...bag, ...p.equipped],
            item = all.find((i) => i.id === a.id),
            other = all.find((i) => i.id === a.other)
        if (!item) return "Item indisponível."
        const equipped = p.equipped.includes(item),
            origin = equipped ? p.equipped : bag
        const remove = () => origin.splice(origin.indexOf(item), 1)
        switch (a.op) {
            case "move": {
                if (equipped || !other || !bag.includes(other)) break
                const i = bag.indexOf(item),
                    j = bag.indexOf(other)
                bag[i] = other
                bag[j] = item
                return ok()
            }
            case "sell":
                remove()
                p.gold += economy[catalog.components().includes(item.key) ? "component" : "complete"].sell
                return ok("Item vendido")
            case "drop": {
                const point = access.place(access.position, m.ground)
                if (!point) return "Sem espaço no chão."
                remove()
                this.put({ kind: "item", item }, point)
                return ok("Item solto")
            }
            case "remove":
                if (!equipped) break
                if (full) return "Não há espaço para remover este equipamento."
                remove()
                bag.push(item)
                return ok("Equipamento removido")
            case "combine":
            case "equip": {
                if (a.op === "combine") {
                    if (!other || other === item) break
                    const key = catalog.combinationResultFor(item.key, other.key)
                    if (!key) break
                    if (!equipped && bag.includes(other)) {
                        remove()
                        bag.splice(bag.indexOf(other), 1, { id: this.next(), key })
                        return ok("Itens combinados")
                    }
                    if (equipped && bag.includes(other)) {
                        a = { ...a, id: other.id, other: item.id }
                    } else if (equipped) break
                }
                const incoming = bag.find((i) => i.id === a.id)
                if (!incoming) break
                const plan = transfer(catalog, p.equipped, incoming)
                if (plan.kind === "reject") return plan.reason === "full" ? "Equipamentos completos." : "Luvas exigem todos os espaços."
                if (a.op === "combine" && (plan.kind !== "merge" || plan.component.id !== a.other)) break
                transfer(catalog, p.equipped, incoming, (result) => (p.equipped = result), plan.kind === "merge" ? this.next() : incoming.id)
                bag.splice(bag.indexOf(incoming), 1)
                return ok(plan.kind === "merge" ? "Itens combinados" : "Item equipado")
            }
        }
        return "Operação incompatível."
    }
}
