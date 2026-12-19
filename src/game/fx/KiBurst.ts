import { FxSprite } from "./FxSprite"
import type { Game } from "../scenes/Game"

/** One-shot with baked highlights, including when the round is disposed directly. */
export abstract class KiBurst extends FxSprite {
    constructor(scene: Game, x: number, y: number, key: string) {
        super(scene, x, y, key, 1)
        this.resetPipeline()
        scene.perRoundFx.add(this)
        const end = () => this.destroy()
        for (const event of ["shutdown", "destroy"]) {
            scene.events.once(event, end)
            this.lifecycle.addDisposer(() => scene.events.off(event, end))
        }
    }
}
