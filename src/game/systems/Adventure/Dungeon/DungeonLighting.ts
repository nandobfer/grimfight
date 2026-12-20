import type { Game } from "../../../scenes/Game"
import { acquireDynamicLight, releaseDynamicLight, graphicsProfileOf } from "../../Graphics/SceneGraphics"
import { training, type Point } from "../AdventureTypes"

export class DungeonLighting {
    private light?: Phaser.GameObjects.Light
    private profile?: object
    constructor(private scene: Game) {}
    sync(hero: Point) {
        if (this.profile !== graphicsProfileOf(this.scene)) {
            this.profile = graphicsProfileOf(this.scene)
            this.light ??= acquireDynamicLight(this.scene, hero.x, hero.y, training.sight, 0xffcb88, 0.6, () => {
                this.light = undefined
            })
        }
        this.light?.setPosition(hero.x, hero.y)
    }
    dispose() {
        releaseDynamicLight(this.scene, this.light)
        this.light = undefined
    }
}
