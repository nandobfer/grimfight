import { Bench } from "../creature/character/Bench"
import { Character } from "../creature/character/Character"
import { Game } from "../scenes/Game"
import { EventBus } from "../tools/EventBus"
import { NpcGlow } from "../fx/NpcGlow"

export class Tavern extends Phaser.GameObjects.Image {
    declare scene: Game
    private text: Phaser.GameObjects.Text
    readonly npcGlow: NpcGlow
    bench: Bench
    private onBenchCharacter?: (character: Character) => void


    constructor(scene: Game) {
        const x = scene.background.x - scene.background.width / 3.7
        const y = scene.background.y + scene.background.height / 5
        super(scene, x, y, "shopkeeper")
        this.scene = scene
        this.setPipeline("Light2D")
        scene.add.existing(this)
        this.setScale(0.2)
        this.npcGlow = new NpcGlow(this, 0xff6404)
        this.bench = this.scene.playerTeam.bench


        this.text = this.scene.add
            .text(this.x, this.y - 80, "", {
                fontFamily: "Georgia, 'Times New Roman', serif",
                fontSize: "16px",
                color: "#ffffff",
                stroke: "#000000",
                strokeThickness: 6,
            })
            .setOrigin(0.5)
            .setVisible(true)
            .setShadow(2, 2, "#000", 4, true, true)
            .setPipeline("Light2D")

        this.hideStoreLabel()
        this.handleMouseEvents()
    }

    handleMouseEvents(): void {
        this.setInteractive({ useHandCursor: true, dropZone: true })

        // Single benching path: items return to the backpack once and the stored DTO has none.
        this.onBenchCharacter = (character: Character) => {
            this.scene.playerTeam.benchCharacter(character)
        }

        EventBus.on("bench-character-tavern", this.onBenchCharacter)

        this.on("pointerover", () => {
            this.onHoverGlow()
        })

        this.on("pointerout", () => {
            this.onHoverGlow(false)
        })

        this.on("pointerup", () => {
            console.log("oi")
            EventBus.emit("toggle-bench")
        })
    }

    dispose() {
        if (this.onBenchCharacter) {
            EventBus.off("bench-character-tavern", this.onBenchCharacter)
            this.onBenchCharacter = undefined
        }
        this.removeAllListeners()
    }

    override destroy(fromScene?: boolean): void {
        this.dispose()
        this.text?.destroy()
        super.destroy(fromScene)
    }

    onHoverGlow(active = true) {
        this.npcGlow.hover(active)
    }

    onCharacterDragGlow(active = true) {
        this.npcGlow.drag(active)
    }

    renderStoreLabel() {
        this.text.setText(`DROP HERE TO STORE`)
        this.text.setVisible(true)
    }

    hideStoreLabel() {
        this.text.setText(`TAVERN`)
    }



}
