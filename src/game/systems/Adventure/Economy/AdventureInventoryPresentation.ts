import type { EconomyView } from "../Multiplayer/AdventureEconomyReplication"
import type { Copy } from "./AdventureInventory"
import { AdventureItemDrag, type Destination, type Intent } from "./AdventureItemDrag"
import type { Catalog } from "./AdventureLoot"
import { AdventureHealthPotion } from "./AdventureHealthPotion"

export class AdventureInventoryPresentation {
    private resolver: AdventureItemDrag
    data?: EconomyView
    focus?: string
    selected = ""
    pair = ""
    selling = false
    page = 0
    scroll = 0
    constructor(private catalog: Catalog) {
        this.resolver = new AdventureItemDrag(catalog)
    }
    get npc() {
        return this.focus ? this.data?.companions[this.focus] : undefined
    }
    get gear() {
        return this.npc?.equipped ?? this.data?.wallet.equipped ?? []
    }
    get linked() {
        return this.npc?.temporary ?? this.data?.temporary ?? []
    }
    get bag() {
        return this.data?.wallet.inventory ?? []
    }
    get offers() {
        return this.data?.panel === "shop" ? this.data.market.offers : []
    }
    owned(id: string) {
        return this.bag.find((i) => i.id === id) ?? this.gear.find((i) => i.id === id)
    }
    find(id: string) {
        return this.owned(id) ?? this.offers.find((i) => i.id === id) ?? this.linked.find((i) => i.id === id)
    }
    pick(id = "", pair = "") {
        this.selected = id
        this.pair = pair
        this.selling = false
        this.page = 0
    }
    sync(next: EconomyView) {
        const old = this.data
        this.data = next
        const reset = next.full || old?.panel !== next.panel || old?.epoch !== next.epoch
        if (reset || (this.focus && !this.npc)) {
            this.focus = undefined
            this.scroll = 0
            this.pick()
        }
        if ((this.selected !== "stats" && !this.find(this.selected)) || (this.pair && !this.owned(this.pair))) this.pick()
        const receipt = next.purchase
        if (!reset && receipt?.seq === next.seq && receipt.target) {
            const a = this.bag.find((i) => i.id === receipt.id),
                b = this.bag.find((i) => i.id === receipt.target)
            if (a && b && this.catalog.combinationResultFor(a.key, b.key)) this.pick(a.id, b.id)
        }
        return reset || old?.formation?.revision !== next.formation?.revision
    }
    resolve(
        item: Copy,
        dest: Destination,
        point: { clientX: number; clientY: number },
        portrait?: string,
    ): { intent: Intent; patient?: ReturnType<EconomyView["targetAt"]> } {
        const data = this.data!
        const empty = typeof dest === "object" && dest.area === "bag" && !this.bag[dest.index]
        if (item.key === AdventureHealthPotion.key && this.bag.some((i) => i.id === item.id) && (portrait || empty || dest === "world")) {
            const patient = data.targetAt(point.clientX, point.clientY, portrait)
            return { patient, intent: patient?.valid ? { op: "drink", target: patient.id } : { op: "cancel" } }
        }
        const intent = this.resolver.resolve(
            item.id,
            dest,
            { ...data.wallet, equipped: this.gear },
            data.market.offers,
            data.panel === "shop",
        )
        if (this.focus && this.gear.some((i) => i.id === item.id) && (intent.op === "sell" || intent.op === "drop"))
            return { intent: { op: "cancel" } }
        return { intent }
    }
}
