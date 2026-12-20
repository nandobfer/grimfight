import { Game } from "../../scenes/Game"
import { RNG } from "../../tools/RNG"
import { Belt } from "./components/Belt"
import { Bow } from "./components/Bow"
import { Cloak } from "./components/Cloak"
import { Gloves } from "./components/Gloves"
import { Item } from "./Item"
import type { InventoryCategory } from "./ItemInventoryLayout"
import { toItemMetadata, type ItemMetadata } from "./ItemMetadata"
import { Rod } from "./components/Rod"
import { Sword } from "./components/Sword"
import { Tear } from "./components/Tear"
import { Vest } from "./components/Vest"
import { Shojin } from "./completed/Shojin"
import { Deathblade } from "./completed/Deathblade"
import { Giantslayer } from "./completed/Giantslayer"
import { Nightedge } from "./completed/Nightedge"
import { Bloodthirster } from "./completed/Bloodthirster"
import { Hextechgunblade } from "./completed/Hextechgunblade"
import { Sterak } from "./completed/Sterak"
import { Infinityedge } from "./completed/Infinityedge"
import { Krakenslayer } from "./completed/Krakenslayer"
import { Redbuff } from "./completed/Redbuff"
import { Titanresolve } from "./completed/Titanresolve"
import { Guinsoo } from "./completed/Guinsoo"
import { Jeweledgauntlet } from "./completed/Jeweledgauntlet"
import { Dragonclaw } from "./completed/Dragonclaw"
import { Warmog } from "./completed/Warmog"
import { Spiritvisage } from "./completed/Spiritvisage"
import { Handofjustice } from "./completed/Handofjustice"
import { Morello } from "./completed/Morello"
import { Bluebuff } from "./completed/Bluebuff"
import { Archangelstaff } from "./completed/Archangelstaff"
import { Bramblevest } from "./completed/Bramblevest"
import { Rabadon } from "./completed/Rabadon"
import { Voidstaff } from "./completed/Voidstaff"
import { Nashor } from "./completed/Nashor"
import { Lastwhisper } from "./completed/Lastwhisper"
import { Gargoylestoneplate } from "./completed/Gargoylestoneplate"
import { Crownguard } from "./completed/Crownguard"
import { Adaptivehelm } from "./completed/Adaptivehelm"
import { Evenshroud } from "./completed/Evenshroud"
import { Ionicspark } from "./completed/Ionicspark"
import { Protectorsvow } from "./completed/Protectorsvow"
import { Quicksilver } from "./completed/Quicksilver"
import { Steadfastheart } from "./completed/Steadfastheart"
import { Strikersflail } from "./completed/Strikersflail"
import { Sunfire } from "./completed/Sunfire"
import { Thiefsgloves } from "./completed/Thiefsgloves"
import { TrinityForce } from "./artifact/TrinityForce"
import { Sinergizer } from "./artifact/Sinergizer"
import type { SavedItem } from "./SavedItem"
import { Dawncore } from "./artifact/Dawncore"
import { GoldCollector } from "./artifact/GoldCollector"
import { Hullcrusher } from "./artifact/Hullcrusher"
import { InnervatingLocket } from "./artifact/InnervatingLocket"
import { LichBane } from "./artifact/LichBane"
import { LudensTempest } from "./artifact/LudensTempest"
import { Manazane } from "./artifact/Manazane"
import { ProwlersClaw } from "./artifact/ProwlersClaw"
import { RapidFireCannon } from "./artifact/RapidFireCannon"
import { SeekersArmGuard } from "./artifact/SeekersArmGuard"
import { WitsEnd } from "./artifact/WitsEnd"
import { TalismanOfAscension } from "./artifact/TalismanOfAscension"
import { UnendingDespair } from "./artifact/UnendingDespair"
import { TitanicHydra } from "./artifact/TitanicHydra"
import { FlickerBlade } from "./artifact/FlickerBlade"
export interface Recipe {
    components: [string, string]
    result: string
}

/** Item class as registered: constructible, with its static display definition. */
export type ItemClass = (new (scene: Game, texture: string, dataOnly?: boolean) => Item) & { readonly metadata?: ItemMetadata }

// Create a character registry
export class ItemRegistry {
    private static componentRegistry: Map<string, ItemClass> = new Map()
    private static completedRegistry: Map<string, ItemClass> = new Map()
    private static artifactRegistry: Map<string, ItemClass> = new Map()
    private static registry: Map<string, ItemClass> = new Map()
    private static recipes: Recipe[] = []
    // Plain descriptive data per key; never holds a scene, sprite or item instance.
    private static metadataCache: Map<string, ItemMetadata> = new Map()

    static registerArtifact(name: string, itemClass: ItemClass) {
        this.artifactRegistry.set(name, itemClass)
        this.registry.set(name, itemClass)
    }
    static registerComponent(name: string, itemClass: ItemClass) {
        this.componentRegistry.set(name, itemClass)
        this.registry.set(name, itemClass)
    }
    static registerCompleted(name: string, itemClass: ItemClass, components: [string, string]) {
        this.completedRegistry.set(name, itemClass)
        this.registry.set(name, itemClass)

        this.recipes.push({ components: components.sort(), result: name })
    }

    /** Whether an item key is registered (saved keys of removed items are not). */
    static has(name: string): boolean {
        return this.registry.has(name)
    }

    static create(name: SavedItem, scene: Game, dataOnly?: boolean): Item {
        if (typeof name !== "string") return new Sinergizer(scene, name.key, dataOnly, name.trait)
        const ItemClass = this.registry.get(name)
        if (!ItemClass) {
            throw new Error(`Item class not found: ${name}`)
        }
        const item = new ItemClass(scene, name, dataOnly)
        return item
    }

    /**
     * Name and description of a registered item, for tooltips and merge previews.
     * Read from the class' static definition: no item is constructed, and only a
     * frozen plain copy is cached.
     */
    static describe(name: string): ItemMetadata {
        const cached = this.metadataCache.get(name)
        if (cached) return cached

        const ItemClass = this.registry.get(name)
        if (!ItemClass) {
            throw new Error(`Item class not found: ${name}`)
        }

        if (!ItemClass.metadata) {
            throw new Error(`Item metadata not found: ${name}`)
        }

        const metadata = toItemMetadata(ItemClass.metadata)
        this.metadataCache.set(name, metadata)
        return metadata
    }

    static entries(): string[] {
        return Array.from(this.registry.keys())
    }

    static components(): string[] {
        return Array.from(this.componentRegistry.keys())
    }

    static completed(): string[] {
        return Array.from(this.completedRegistry.keys())
    }

    static artifacts(): string[] {
        return Array.from(this.artifactRegistry.keys())
    }

    static randomComponent(scene: Game, exclude: string[] = [], dataOnly = false) {
        const name = RNG.pick(this.components().filter((item) => !exclude.includes(item)))
        return this.create(name, scene, dataOnly)
    }

    static randomCompleted(scene: Game, exclude: string[] = [], dataOnly = false) {
        const name = RNG.pick(this.completed().filter((item) => !exclude.includes(item)))
        return this.create(name, scene, dataOnly)
    }

    static randomArtifact(scene: Game, exclude: string[] = [], dataOnly = false) {
        const name = RNG.pick(this.artifacts().filter((item) => !exclude.includes(item)))
        return this.create(name, scene, dataOnly)
    }

    static merge(scene: Game, items: [Item, Item], dataOnly?: boolean) {
        const result = this.getCombinationResult(items)
        if (result) {
            return this.create(result, scene, dataOnly)
        }
    }

    static getCombinationResult(items: [Item, Item]): string | null {
        return this.combinationResultFor(items[0].key, items[1].key)
    }

    /** Recipe lookup by registry keys; the order of the two keys does not matter. */
    static combinationResultFor(firstKey: string, secondKey: string): string | null {
        const components = [firstKey, secondKey].sort() as [string, string]
        const recipe = this.recipes.find((recive) => recive.components[0] === components[0] && recive.components[1] === components[1])
        return recipe ? recipe.result : null
    }

    static isComponent(item: { readonly key: string }) {
        return this.componentRegistry.has(item.key)
    }

    static isArtifact(item: { readonly key: string }) {
        return this.artifactRegistry.has(item.key)
    }

    /** Classifies an item into its backpack divider. */
    static categoryOf(item: Item): InventoryCategory {
        if (this.artifactRegistry.has(item.key)) return "artifact"
        if (this.componentRegistry.has(item.key)) return "component"
        return "completed"
    }

    static getComponentRecipes(key: string) {
        return this.recipes.filter((recipe) => recipe.components.includes(key))
    }
}

// components
ItemRegistry.registerComponent("sword", Sword)
ItemRegistry.registerComponent("bow", Bow)
ItemRegistry.registerComponent("vest", Vest)
ItemRegistry.registerComponent("cloak", Cloak)
ItemRegistry.registerComponent("rod", Rod)
ItemRegistry.registerComponent("tear", Tear)
ItemRegistry.registerComponent("belt", Belt)
ItemRegistry.registerComponent("gloves", Gloves)

// completed items (curiosidade, a quantidade de itens completados = n * (n + 1) / 2 onde n = quantidade total de componentes)
// sword
ItemRegistry.registerCompleted("shojin", Shojin, ["sword", "tear"])
ItemRegistry.registerCompleted("deathblade", Deathblade, ["sword", "sword"])
ItemRegistry.registerCompleted("krakenslayer", Krakenslayer, ["sword", "bow"])
ItemRegistry.registerCompleted("nightedge", Nightedge, ["sword", "vest"])
ItemRegistry.registerCompleted("bloodthirster", Bloodthirster, ["sword", "cloak"])
ItemRegistry.registerCompleted("hextechgunblade", Hextechgunblade, ["sword", "rod"])
ItemRegistry.registerCompleted("sterak", Sterak, ["sword", "belt"])
ItemRegistry.registerCompleted("infinityedge", Infinityedge, ["sword", "gloves"])

// bow
ItemRegistry.registerCompleted("guinsoo", Guinsoo, ["bow", "bow"])
ItemRegistry.registerCompleted("titanresolve", Titanresolve, ["bow", "vest"])
ItemRegistry.registerCompleted("giantslayer", Giantslayer, ["bow", "cloak"])
ItemRegistry.registerCompleted("nashor", Nashor, ["bow", "rod"])
ItemRegistry.registerCompleted("voidstaff", Voidstaff, ["bow", "tear"])
ItemRegistry.registerCompleted("redbuff", Redbuff, ["bow", "belt"])
ItemRegistry.registerCompleted("lastwhisper", Lastwhisper, ["bow", "gloves"])

// rod
ItemRegistry.registerCompleted("rabadon", Rabadon, ["rod", "rod"])
ItemRegistry.registerCompleted("jeweledgauntlet", Jeweledgauntlet, ["rod", "gloves"])
ItemRegistry.registerCompleted("archangelstaff", Archangelstaff, ["rod", "tear"])
ItemRegistry.registerCompleted("morello", Morello, ["rod", "belt"])
ItemRegistry.registerCompleted("crownguard", Crownguard, ["rod", "vest"])
ItemRegistry.registerCompleted("ionicspark", Ionicspark, ["rod", "cloak"])

// tear
ItemRegistry.registerCompleted("bluebuff", Bluebuff, ["tear", "tear"])
ItemRegistry.registerCompleted("handofjustice", Handofjustice, ["tear", "gloves"])
ItemRegistry.registerCompleted("spiritvisage", Spiritvisage, ["tear", "belt"])
ItemRegistry.registerCompleted("adaptivehelm", Adaptivehelm, ["tear", "cloak"])
ItemRegistry.registerCompleted("protectorsvow", Protectorsvow, ["tear", "vest"])

// belt
ItemRegistry.registerCompleted("warmog", Warmog, ["belt", "belt"])
ItemRegistry.registerCompleted("evenshroud", Evenshroud, ["belt", "cloak"])
ItemRegistry.registerCompleted("strikersflail", Strikersflail, ["belt", "gloves"])
ItemRegistry.registerCompleted("sunfire", Sunfire, ["belt", "vest"])

// vest
ItemRegistry.registerCompleted("bramblevest", Bramblevest, ["vest", "vest"])
ItemRegistry.registerCompleted("gargoylestoneplate", Gargoylestoneplate, ["vest", "cloak"])
ItemRegistry.registerCompleted("steadfastheart", Steadfastheart, ["vest", "gloves"])

// cloak
ItemRegistry.registerCompleted("dragonclaw", Dragonclaw, ["cloak", "cloak"])
ItemRegistry.registerCompleted("quicksilver", Quicksilver, ["cloak", "gloves"])

// gloves
ItemRegistry.registerCompleted("thiefsgloves", Thiefsgloves, ["gloves", "gloves"])

// artifacts
ItemRegistry.registerArtifact("trinityforce", TrinityForce)
ItemRegistry.registerArtifact("dawncore", Dawncore)
ItemRegistry.registerArtifact("goldcollector", GoldCollector)
ItemRegistry.registerArtifact("hullcrusher", Hullcrusher)
ItemRegistry.registerArtifact("innervatinglocket", InnervatingLocket)
ItemRegistry.registerArtifact("lichbane", LichBane)
ItemRegistry.registerArtifact("ludenstempest", LudensTempest)
ItemRegistry.registerArtifact("manazane", Manazane)
ItemRegistry.registerArtifact("prowlersclaw", ProwlersClaw)
ItemRegistry.registerArtifact("rapidfirecannon", RapidFireCannon)
ItemRegistry.registerArtifact("seekersarmguard", SeekersArmGuard)
ItemRegistry.registerArtifact("witsend", WitsEnd)
ItemRegistry.registerArtifact("talismanofascension", TalismanOfAscension)
ItemRegistry.registerArtifact("unendingdespair", UnendingDespair)
ItemRegistry.registerArtifact("titanichydra", TitanicHydra)
ItemRegistry.registerArtifact("flickerblade", FlickerBlade)
ItemRegistry.registerArtifact("sinergizer", Sinergizer)
