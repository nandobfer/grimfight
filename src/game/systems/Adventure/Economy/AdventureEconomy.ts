import type { Point } from "../AdventureTypes"
import { AdventureHealthPotion as Potion, type Patient } from "./AdventureHealthPotion"
import { AdventureLoot, type Source } from "./AdventureLoot"
import { chestBonus, economy } from "./AdventureEconomyBalance"
import { restore, transfer, supportedItems, type Carry, type Copy } from "./AdventureInventory"

export type Action = {
    op: "drink" | "use" | "buy" | "sell" | "equip" | "remove" | "combine" | "drop" | "move" | "bag" | "close" | "debug" | "spawn"
    target?: string
    id: string
    other?: string
}
type Drop = { kind: "item"; item: Copy; returned?: true } | { kind: "gold"; amount: number; source?: Source }
export type Ground = Point & { id: string } & Drop
export type Trade = "buy" | "sell" | "equip" | "remove" | "combine" | "move" | "drop"
export function isTrade(op: string): op is Trade {
    return ["buy", "sell", "equip", "remove", "combine", "move", "drop"].includes(op)
}
export type Receipt = {
    exploration?: {chest?:string; drops?:string[]; taken?:string; patient?:string; potion?:string; recruit?:number; actor?:string; seq?:number}
    destiny?: {drop:string; tier:NonNullable<ReturnType<typeof resolveSoritaDrop>>}
    openedChest?: true; share?: number; pooled?: boolean; purchase?: { seq: number; id: string; target?: string }
    trade?: { seq: number; outcome: Trade | "refused" | "cancelled"; key?: string }
    placed?: string
}
export type Market = { offers: ReturnType<AdventureLoot["stock"]>; opened: string[]; ground: Ground[] }
export type Panel = "bag" | "shop" | "recruit" | "debug" | ""
export type Access = {
    position: Point
    near: (id: string) => boolean
    place: (point: Point, ground: Ground[]) => Point | undefined
    patient?: (id?: string) => Patient | undefined
    companion?: (id: string) => { equipped: Copy[] } | undefined
}
export function requestValid(a: Action) {
    return (
        !!a &&
        ["drink", "use", "buy", "sell", "equip", "remove", "combine", "drop", "move", "bag", "close", "debug", "spawn"].includes(a.op) &&
        (a.target === undefined ||
            (["drink", "equip", "remove", "combine"].includes(a.op) &&
                typeof a.target === "string" &&
                a.target.length > 0 &&
                a.target.length <= 80)) &&
        (!(a.op === "debug" || a.op === "spawn") || (a.other === undefined && Object.keys(a).every((k) => ["op", "id", "other"].includes(k)))) &&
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
    private dice=new Set<string>()
    private rewarded = new Set<string>()
    private serial = 0
    private potionSerial = 0
    // A separate descending range keeps ordinary loot IDs (and glove seeds) unchanged.
    private debugSerial = Number.MAX_SAFE_INTEGER
    private reserved = new Set<string>()
    private entryQueue: (Copy & {destiny?:{source:string;face:number}})[] = []
    revision = 0
    snapshot(){
        return {market:structuredClone(this.market),rewarded:[...this.rewarded],serial:this.serial,potionSerial:this.potionSerial,
            dice:[...this.dice] as string[]|undefined,debugSerial:this.debugSerial,queue:structuredClone(this.entryQueue)}
    }
    resume(s:ReturnType<AdventureEconomy['snapshot']>){
        Object.assign(this.market,structuredClone(s.market))
        this.serial=s.serial
        this.debugSerial=s.debugSerial
        this.potionSerial=s.potionSerial
        this.rewarded=new Set(s.rewarded)
        this.dice=new Set(s.dice)
        this.entryQueue=structuredClone(s.queue)
        this.reserve({inventory:this.entryQueue,equipped:this.market.ground.flatMap(d=>d.kind==='item'?[d.item]:[])})
    }
    get consumed(){return this.rewarded.size}
    constructor(
        readonly loot: AdventureLoot,
        readonly chests: Map<string, "chest" | "treasure">,
        ids: string[],
        carry?: Carry,
        saved?:ReturnType<AdventureEconomy['snapshot']>,
        public goldRemainder = 0,
    ) {
        this.market = { offers: saved?[]:loot.stock(), opened: [], ground: [] }
        if(saved)this.resume(saved)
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
    reserve(wallet: Pick<Carry["players"][number], "inventory" | "equipped">) {
        for (const i of [...wallet.inventory, ...wallet.equipped]) this.reserved.add(i.id)
    }
    prepare(wallet: Carry["players"][number]) {
        if (wallet.equipped.length) return
        const keys = this.loot.catalog.completed().filter((k) => k !== "thiefsgloves")
        wallet.equipped = keys.slice(0, 3).map((key) => ({ id: this.next(), key }))
    }
    private falls:string[]=[]
    takeFalls(){
        return this.falls.splice(0)
    }
    prize(position: Point) {
        if (this.rewarded.has("king")) return
        this.rewarded.add("king")
        for (const wallet of this.players.values()) wallet.gold += economy.complete.price
        this.put({ kind: "item", item: { id: this.next(), key: this.loot.king() } }, position)
        this.falls.push(this.market.ground[this.market.ground.length-1].id)
    }
    // Gloves derive their draw from the equipment serial. Potions must never advance it.
    private nextPotion() {
        let id: string
        do id = "p" + ++this.potionSerial
        while (this.reserved.has(id))
        return id
    }
    destiny(source:string,roll:()=>number,access:Access){
        if(this.dice.has(source))return
        this.dice.add(source)
        const face=roll(),tier=resolveSoritaDrop(face),catalog=this.loot.catalog
        if(!tier)return {face}
        const pool=tier==='artifact'?artifacts(catalog):tier==='completed'?catalog.completed():catalog.components()
        if(!pool.length)return {face}
        let id:string
        do id='i'+this.debugSerial--
        while(this.reserved.has(id))
        this.reserved.add(id)
        const item={id,key:destinyStream(this.loot.config,'sorita:'+source).pick(pool)}
        const point=access.place(access.position,this.market.ground)
        const drop='drop:'+id.slice(1)
        if(point)this.market.ground.push({id:drop,kind:'item',item,x:point.x,y:point.y})
        else this.entryQueue.unshift({...item,destiny:{source,face}})
        return {face,item,tier,drop:point?drop:undefined}
    }
    private next() {
        let id: string
        do id = "i" + ++this.serial
        while (this.reserved.has(id))
        return id
    }
    dropCopy(item: Copy, point: Point) {
        this.put({ kind: "item", item, returned: true }, point)
    }
    restoreReturns(player: string, pending: Copy[], dismissed: Copy[], access: Access) {
        const bag = this.players.get(player)!.inventory
        const room = economy.capacity - bag.length
        this.reserve({ inventory: pending, equipped: dismissed })
        bag.push(...dismissed.slice(0, room))
        const items = [...pending, ...dismissed.slice(room)]
        for (const [index, item] of items.entries()) {
            const point = access.place(access.position, this.market.ground)
            if (!point) {
                this.entryQueue.unshift(...items.slice(index).reverse())
                break
            }
            this.dropCopy(item, point)
        }
    }
    pendingReturns() {
        const visible = this.market.ground.flatMap((d) => d.kind === "item" && d.returned ? [d.item] : [])
        return [...visible, ...this.entryQueue.slice().reverse()].map(({ id, key }) => ({ id, key }))
    }
    private put(drop: Drop, point: Point) {
        this.market.ground.push({ id: "drop:" + ++this.serial, ...drop, x: point.x, y: point.y })
    }
    reward(source: Source, id: string, access: Access) {
        if (this.rewarded.has(id)) return false
        this.rewarded.add(id)
        const { gold, keys, potion } = this.loot.roll(source, id)
        const start=this.market.ground.length
        const place = () => access.place(access.position, this.market.ground) ?? access.position
        const bonus = source === 'chest' ? chestBonus(this.loot.config.size, this.players.size) : 0
        if(gold) this.put({ kind: "gold", amount: gold + bonus, source }, place())
        else this.serial++ // Preserve the old coin slot in the equipment/gloves sequence.
        if(!gold && !keys.length && !potion) return false
        for (const key of keys) this.put({ kind: "item", item: { id: this.next(), key } }, place())
        if (potion) {
            const { x, y } = place(),
                id = this.nextPotion()
            this.market.ground.push({ id: "drop:" + id, kind: "item", item: { id, key: Potion.key }, x, y })
        }
        for(const drop of this.market.ground.slice(start))this.falls.push(drop.id)
        this.revision++
        return true
    }
    run(player: string, seq: number, a: Action, access: Access, receipt: Receipt = {}) {
        const p = this.players.get(player)
        if (!p || !requestValid(a) || !Number.isSafeInteger(seq) || seq <= (this.sequences.get(player) ?? 0)) return
        this.sequences.set(player, seq)
        // A valid request may consume its sequence without advancing the market revision.
        if (isTrade(a.op)) receipt.trade = { seq, outcome: "refused" }
        const panel = this.panels.get(player),
            m = this.market,
            catalog = this.loot.catalog
        const full = p.inventory.length >= economy.capacity
        const ok = (message = "", key?: string, outcome: Action["op"] | "cancelled" = a.op) => {
            if (isTrade(outcome) || outcome === "cancelled") receipt.trade = { seq, outcome, key }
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
                receipt.openedChest = true
                return "Baú aberto"
            }
            if (!d) {
                this.panels.set(player, "shop")
                return ok()
            }
            if(d.kind==='item' && full)return 'Mochila cheia.'
            m.ground.splice(m.ground.indexOf(d), 1)
            const next=this.entryQueue.pop()
            if(next){
                const {destiny,...item}=next
                this.dropCopy(item,d)
                if(destiny && this.dice.has(destiny.source)){
                    const tier=resolveSoritaDrop(destiny.face)
                    if(tier) receipt.destiny={drop:m.ground[m.ground.length-1].id,tier}
                }
            }
            if (d.kind === "gold") {
                const monster = d.source === 'common' || d.source === 'strong'
                const total = d.amount + (monster ? this.goldRemainder : 0)
                const share = Math.floor(total / this.players.size)
                if (monster) {
                    this.goldRemainder = total % this.players.size
                    if (!share) receipt.pooled = true
                }
                for (const wallet of this.players.values()) wallet.gold += share
                receipt.share = share
                return ok()
            }
            p.inventory.push(d.item)
            return ok("Item coletado")
        }
        if (panel !== "bag" && panel !== "shop") return "Abra a mochila."
        if ((a.op === "buy" || a.op === "sell") && (panel !== "shop" || !access.near("shop"))) return "Você está longe do comerciante."
        if (a.op === "buy") {
            const offer = m.offers.find((o) => o.id === a.id)
            if (!offer || offer.sold) return "Esta oferta já foi comprada."
            if (p.gold < offer.price) return "Ouro insuficiente."
            if (full) return "Mochila cheia."
            offer.sold = offer.remaining === undefined || --offer.remaining === 0
            p.gold -= offer.price
            const id = offer.key === Potion.key ? this.nextPotion() : this.next()
            const target = p.inventory.find((i) => i.id === a.other && catalog.combinationResultFor(offer.key, i.key))
            p.inventory.push({ id, key: offer.key })
            receipt.purchase = { seq, id, target: target?.id }
            return ok("Compra realizada", offer.key)
        }
        const owner = a.target && a.op !== "drink" ? access.companion?.(a.target) : p
        if (!owner) return "Companheiro indisponível."
        const bag = p.inventory,
            all = [...bag, ...owner.equipped],
            item = all.find((i) => i.id === a.id),
            other = all.find((i) => i.id === a.other)
        if (!item) return "Item indisponível."
        const equipped = owner.equipped.includes(item),
            origin = equipped ? owner.equipped : bag
        const remove = () => origin.splice(origin.indexOf(item), 1)
        if (a.op === "drink") {
            if (equipped || item.key !== Potion.key) return "Poção indisponível."
            const patient = access.patient?.(a.target)
            const error = Potion.consume(patient)
            if (error) return error
            remove()
            return ok(patient?.name === "abel" ? "Escudo recebido" : "Vida recuperada")
        }
        if (a.op !== "move" && (item.key === Potion.key || other?.key === Potion.key)) return "Operação incompatível."
        switch (a.op) {
            case "move": {
                if (equipped || !other || !bag.includes(other)) break
                const i = bag.indexOf(item),
                    j = bag.indexOf(other)
                bag[i] = other
                bag[j] = item
                return ok("", item.key, i === j ? "cancelled" : "move")
            }
            case "sell":
                remove()
                p.gold += economy[catalog.components().includes(item.key) ? "component" : "complete"].sell
                return ok("Item vendido", item.key)
            case "drop": {
                const point = access.place(access.position, m.ground)
                if (!point) return "Sem espaço no chão."
                remove()
                this.put({ kind: "item", item }, point)
                receipt.placed = m.ground[m.ground.length - 1].id
                return ok("Item solto", item.key)
            }
            case "remove":
                if (!equipped) break
                if (full) return "Mochila cheia. Libere um espaço para retirar este equipamento."
                remove()
                bag.push(item)
                return ok("Equipamento removido", item.key)
            case "combine":
            case "equip": {
                if (a.op === "combine") {
                    if (!other || other === item) break
                    const key = catalog.combinationResultFor(item.key, other.key)
                    if (!key) break
                    if (!equipped && bag.includes(other)) {
                        remove()
                        bag.splice(bag.indexOf(other), 1, { id: this.next(), key })
                        return ok("Itens combinados", item.key)
                    }
                    if (equipped && bag.includes(other)) {
                        a = { ...a, id: other.id, other: item.id }
                    } else if (equipped) break
                }
                const incoming = bag.find((i) => i.id === a.id)
                if (!incoming) break
                const plan = transfer(catalog, owner.equipped, incoming)
                if (a.target && a.op === "equip" && plan.kind === "merge") return "Confirme a combinação."
                if (plan.kind === "reject") return plan.reason === "full" ? "Equipamentos completos." : "Luvas exigem todos os espaços."
                if (a.op === "combine" && (plan.kind !== "merge" || plan.component.id !== a.other)) break
                transfer(catalog, owner.equipped, incoming, (result) => (owner.equipped = result), plan.kind === "merge" ? this.next() : incoming.id)
                bag.splice(bag.indexOf(incoming), 1)
                return plan.kind === "merge" ? ok("Itens combinados", incoming.key, "combine") : ok("Item equipado", incoming.key)
            }
        }
        return "Operação incompatível."
    }
}
import {artifacts} from './AdventureArtifacts'
import {stream as destinyStream} from './AdventureLoot'
import {resolveSoritaDrop} from '../../../creature/classes/SoritaDice'
