import { Creature } from "../../../creature/Creature"
import { Game, GameState } from "../../../scenes/Game"
import { activate } from "../../Audio/ArtifactAudio"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"
import { ItemRegistry } from "../ItemRegistry"

export class Thiefsgloves extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "thiefsgloves",
        name: "Thief's Gloves",
        descriptionLines: [
            "+30% chance de crítico",
            "Passiva: Equipa 2 itens completos aleatórios a cada rodada.",
            "Restrição: Não pode ser equipado com outros itens que não tenham sido gerados a partir deste.",
        ],
    }
    items = new Set<Item>()

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-thiefsgloves", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.critChance += 30
        if (this.expedition || (this.inherited && !creature.royalShadow)) return

        const scope = this.modifierScope(creature)

        const equipRandomItems = (state: GameState) => {
            if (state === "idle") {
                this.clearItems(creature)
            } else {
                const before = this.items.size
                this.equipRandomItem(creature)
                this.equipRandomItem(creature)
                creature.refreshStats()
                if (this.items.size > before) activate(creature,"thiefsgloves")
            }
        }

        // Silvano must finish equipping both replicas before opening shields are dispatched.
        if (creature.name === "silvano") {
            scope.on(this.scene.events, "before-fighting", equipRandomItems)
            scope.on(this.scene.events, "gamestate", (state: GameState) => {
                if (state === "idle") equipRandomItems(state)
            })
        } else scope.on(this.scene.events, "gamestate", equipRandomItems)
    }

    override cleanup(creature: Creature): void {
        if ((!this.inherited || creature.royalShadow) && !this.expedition && !creature.isRefreshing) this.clearItems(creature)
    }

    clearItems(creature: Creature) {
        for (const item of this.items) {
            if (item.inherited) {
                creature.equipment.detach(item)
                continue
            }
            creature.unequipItem(item, true)
            item.sprite.destroy(true)
        }
        this.items.clear()

        // A single pending refresh per holder, cancelled if the holder goes away first.
        const refresh = creature.resourceScopes.renew(`${this.scopeKey}:refresh`)
        refresh.addTimer(
            this.scene.time.delayedCall(100, () => {
                if (creature?.active && !creature.isRefreshing) creature.refreshStats()
            }),
        )
    }

    attachShadowPiece(creature: Creature, piece: Item) {
        piece.temporarySource = "thiefsgloves"
        piece.inherited = true
        this.items.add(piece)
        creature.equipment.attach(piece)
    }

    equipRandomItem(creature: Creature) {
        if (this.items.size === 2) return

        // excluindo luvas do ladrão
        const excludeList = ["thiefsgloves"]
        for (const item of this.items) {
            // excluindo item repetido
            excludeList.push(item.key)
        }

        const randomItem = ItemRegistry.randomCompleted(this.scene, excludeList, !!creature.royalShadow)
        if (creature.royalShadow) return this.attachShadowPiece(creature, randomItem)
        randomItem.temporarySource = "thiefsgloves"
        randomItem.removeDragHandlers()
        randomItem.snapToCreature(creature)
        this.items.add(randomItem)

        creature.equipItem(randomItem, true)
    }
}
