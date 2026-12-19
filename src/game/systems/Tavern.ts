import { ArenaEstablishment } from "./Arena/ArenaInteractiveVisuals"
import { Bench } from "../creature/character/Bench"
import { Character } from "../creature/character/Character"
import { Game } from "../scenes/Game"
import { EventBus } from "../tools/EventBus"

export class Tavern extends ArenaEstablishment {
    declare scene: Game
    private text: Phaser.GameObjects.Text
    bench: Bench
    private onBenchCharacter?: (character: Character) => void

    constructor(scene: Game) {
        super(scene, "tavern", () => EventBus.emit("toggle-bench"))
        this.bench = this.scene.playerTeam.bench

        this.text = this.scene.add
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

        this.hideStoreLabel()
        this.handleMouseEvents()
    }

    protected override positionLabel(y: number) {
        this.text.y = y
    }

    handleMouseEvents(): void {
        // Single benching path: items return to the backpack once and the stored DTO has none.
        this.onBenchCharacter = (character: Character) => {
            this.scene.playerTeam.benchCharacter(character)
        }

        EventBus.on("bench-character-tavern", this.onBenchCharacter)
    }

    dispose() {
        if (this.onBenchCharacter) {
            EventBus.off("bench-character-tavern", this.onBenchCharacter)
            this.onBenchCharacter = undefined
        }
        this.npcGlow.glow.dispose()
        this.removeAllListeners()
    }

    override destroy(fromScene?: boolean): void {
        this.dispose()
        this.text?.destroy()
        super.destroy(fromScene)
    }

    renderStoreLabel() {
        this.text.setText(`STORE ↓`)
        this.text.setScale(Math.min(1, 92 / this.text.width))
        this.text.setVisible(true)
    }

    hideStoreLabel() {
        this.text.setText(`TAVERN`).setScale(1)
    }
}
