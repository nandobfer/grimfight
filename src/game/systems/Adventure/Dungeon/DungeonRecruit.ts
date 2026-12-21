import { JsonAtlasCreatureVisualDefinition } from "../../../creature/visual/JsonAtlasCreatureVisualDefinition"
import { creatureAnimationKey } from "../../../creature/visual/CreatureAnimationLibrary"
import type { Interactive } from "../AdventureInteraction"
import type { DungeonVisibility } from "./DungeonVisibility"
import { tile, world } from "./DungeonGenerator"
import type { Point } from "../AdventureTypes"
import { characterDisplayName } from "../../../creature/CharacterDisplayName"

export class DungeonRecruit implements Interactive {
    id = -181
    label = "Conversar"
    readonly verb = 'Conversar'
    private readonly touch = globalThis.matchMedia?.('(any-pointer: coarse)').matches || globalThis.navigator?.maxTouchPoints > 0
    bounds
    x: number
    y: number
    private sprite?: Phaser.GameObjects.Sprite
    private tag: Phaser.GameObjects.Text
    private name?: string
    constructor(
        private scene: Phaser.Scene,
        private sight: DungeonVisibility,
        readonly activate: () => void,
    ) {
        const map = sight.geo.map,
            r = world(map.room("recrutamento")),
            g = map.doors.find((d) => d.gate)!
        const dx = Math.sign(r.x - g.x - g.width / 2),
            dy = Math.sign(r.y - g.y - g.height / 2)
        this.x = g.x + g.width / 2 + (dx * 1.75 - dy * 0.65) * tile
        this.y = g.y + g.height / 2 + (dy * 1.75 + dx * 0.65) * tile
        this.bounds = { x: this.x - 26, y: this.y - 40, width: 52, height: 64 }
        this.tag = scene.add
            .text(this.x, this.y - 42, "", { fontSize: "14px", color: "#ffe69b", backgroundColor: "#190f1ae8", padding: { x: 6, y: 3 } })
            .setOrigin(0.5, 1)
            .setDepth(9999)
            .setVisible(false)
        sight.geo.interaction.elements.push(this)
    }
    set(name?: string) {
        if (this.name === name) return
        this.name = name
        this.sprite?.destroy()
        this.sprite = undefined
        this.tag.setVisible(false)
        if (!name) return
        JsonAtlasCreatureVisualDefinition.fromRig(name).registerClips(this.scene, name, true)
        this.sprite = this.scene.add.sprite(this.x, this.y, name, "idle_down_0").setPipeline("Light2D").setDepth(this.y).setVisible(false)
        this.sprite.play({ key: creatureAnimationKey(name, "idle", "down"), repeat: -1 })
        this.tag.setText("◆ " + characterDisplayName(name).toUpperCase())
    }
    available() {
        return !!this.name
    }
    draw(living: Point[]) {
        if (!this.sprite) return
        const visible = living.some((u) => this.sight.sees(u, this))
        this.sprite.setVisible(visible)
        this.tag.setVisible(visible)
        const interaction = this.sight.geo.interaction
        const text = interaction.near === this ? (this.touch ? this.verb : "E · Conversar") : `◆ ${characterDisplayName(this.name!).toUpperCase()}`
        if (this.tag.text !== text) this.tag.setText(text)
        if (interaction.hovered === this) this.sprite.setTint(0xffd384)
        else this.sprite.clearTint()
    }
    dispose() {
        this.set()
        this.tag.destroy()
        const list = this.sight.geo.interaction.elements,
            i = list.indexOf(this)
        if (i >= 0) list.splice(i, 1)
    }
}
