import { ItemMergePreview } from "../../Items/ItemMergePreview"
import type { Market, Action } from "./AdventureEconomy"
import type { Catalog } from "./AdventureLoot"
import { transfer, type Wallet } from "./AdventureInventory"

export type Destination = "shop" | "world" | "cancel" | { area: "bag" | "gear"; index: number }
export type Intent = { op: Action["op"] | "pair" | "preview" | "cancel"; other?: string; result?: string }

export class AdventureItemDrag {
    private preview: ItemMergePreview
    constructor(private catalog: Catalog) {
        this.preview = new ItemMergePreview((a, b) => catalog.combinationResultFor(a, b))
    }
    resolve(id: string, dest: Destination, wallet: Wallet, offers: Market["offers"], shop: boolean): Intent {
        const { inventory, equipped } = wallet
        const offer = shop && offers.find((o) => o.id === id)
        const worn = equipped.find((i) => i.id === id)
        const source = offer || worn || inventory.find((i) => i.id === id)
        const cancel = { op: "cancel" } as const
        if (!source || dest === "cancel") return cancel
        if (dest === "shop") return shop && !offer ? { op: "sell" } : cancel
        if (dest === "world") return offer ? cancel : { op: "drop" }
        const gear = dest.area === "gear"
        const target = (gear ? equipped : inventory)[dest.index]
        if (target === source || (gear && worn)) return cancel
        // A sale by another player during the gesture still gets the official refusal.
        if (offer && offer.sold) return gear ? cancel : { op: "buy" }
        const key = this.preview.update(source, target).resultKey
        if (target && key) {
            if (offer && gear) return { op: "preview", other: target.id, result: key }
            if (gear || worn) {
                const plan = transfer(this.catalog, equipped, worn ? target : source)
                if (plan.kind !== "merge" || plan.component.id !== (worn ?? target).id) return cancel
            }
            return { op: offer ? "buy" : "pair", other: target.id, result: key }
        }
        if (offer) return gear ? cancel : { op: "buy" }
        if (gear) return target ? cancel : { op: "equip" }
        if (worn) return { op: "remove" }
        return target ? { op: "move", other: target.id } : cancel
    }
}
