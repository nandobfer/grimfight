import type { Game } from '../scenes/Game'
import { FxSprite } from './FxSprite'
import { nalaVisuals } from './visual/EffectVisualRegistry'

export class NalaSerpentSplashFx extends FxSprite {
    constructor(scene: Game, x: number, y: number, angle: number, depth: number) {
        super(scene, x, y, nalaVisuals.splash.textureKey, 1)
        if (this.body) this.body.enable = false
        this.setRotation(angle).setDepth(depth)
        scene.perRoundFx.add(this)
    }
}
