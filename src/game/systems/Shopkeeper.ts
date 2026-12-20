import { goldCoin } from "../ui/GoldCoinVisual"
import { ArenaEstablishment } from "./Arena/ArenaInteractiveVisuals"
import { Character } from "../creature/character/Character"
import { CharacterStore } from "../creature/character/CharacterStore"
import { Game } from "../scenes/Game"
import { EventBus } from "../tools/EventBus"

export class Shopkeeper extends ArenaEstablishment {
    declare scene: Game
    private costText: Phaser.GameObjects.Text
    private coinSprite: Phaser.GameObjects.Sprite
    store: CharacterStore
    private onSellCharacter?: (character: Character) => void

    constructor(scene: Game) {
        super(scene, "shop", () => EventBus.emit("toggle-store"))
        this.store = this.scene.playerTeam.store

        this.costText = this.scene.add
            .text(this.x, this.labelY, "", {
                fontFamily: "Georgia, 'Times New Roman', serif",
                fontSize: "20px",
                fontStyle: "bold",
                color: "#ffffff",
                stroke: "#000000",
                strokeThickness: 6,
            })
            .setOrigin(0.5)
            .setVisible(true)
            .setShadow(2, 2, "#000", 4, true, true)
            .setDepth(10001)

        this.coinSprite = goldCoin(this.scene, this.x + 36, this.labelY)
            .setDisplaySize(17, 17)
            .setDepth(10001)
            .setVisible(false)

        this.hideCharacterCost()
        this.handleMouseEvents()
    }

    protected override positionLabel(y: number) {
        this.costText.y = y
        this.coinSprite.y = y
    }

    handleMouseEvents(): void {
        this.onSellCharacter = (character: Character) => {
            this.store.sell(character)
        }
        EventBus.on("sell-character-shopkeeper", this.onSellCharacter)
    }

    dispose() {
        if (this.onSellCharacter) {
            EventBus.off("sell-character-shopkeeper", this.onSellCharacter)
            this.onSellCharacter = undefined
        }
        this.npcGlow.glow.dispose()
        this.removeAllListeners()
    }

    override destroy(fromScene?: boolean): void {
        this.dispose()
        this.costText?.destroy()
        this.coinSprite?.destroy()
        super.destroy(fromScene)
    }

    renderCharacterCost(character: Pick<Character,"level">) {
        const cost = this.scene.playerTeam.store.getCost(character.level)
        this.costText.setText(`SELL ${cost}`).setPosition(this.x - 10, this.labelY)
        this.costText.setScale(Math.min(1, 70 / this.costText.width))
        this.costText.setVisible(true)

        // Position coin to the right of text
        this.coinSprite.setPosition(this.costText.x + this.costText.displayWidth / 2 + 11, this.labelY)
        this.coinSprite.setVisible(true)
    }

    hideCharacterCost() {
        this.costText.setText(`SHOP`).setScale(1).setPosition(this.x, this.labelY)
        this.coinSprite.setVisible(false)
    }
}
