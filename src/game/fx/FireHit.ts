// src/game/FireHit.ts
import { FxSprite } from "./FxSprite"
import { Game } from "../scenes/Game"
import { FIRE_SEQUENCES, fireFirstFrame, fireFrameNames, fireSpriteScale } from "./FireTextures"

const FIRE_HIT = FIRE_SEQUENCES.fireHit

export class FireHit extends FxSprite {
    constructor(scene: Game, x: number, y: number) {
        // the atlas is downscaled: compensate so the apparent size stays the original one
        const scale = fireSpriteScale(FIRE_HIT)
        super(scene, x, y, FIRE_HIT.key, scale.x, undefined, fireFirstFrame(FIRE_HIT))
        this.setScale(scale.x, scale.y)

        this.addLightEffect({
            color: 0xff6600,
            intensity: 1,
            radius: 150,
            duration: 300,
            maxIntensity: 4,
            minIntensity: 3,
            maxRadius: 120,
            minRadius: 80,
        })
    }

    override initAnimation(): void {
        if (!this.scene.anims.exists(FIRE_HIT.animationKey)) {
            this.scene.anims.create({
                key: FIRE_HIT.animationKey,
                frames: fireFrameNames(FIRE_HIT).map((frame) => ({ key: FIRE_HIT.key, frame })),
                frameRate: FIRE_HIT.frameRate,
                repeat: FIRE_HIT.repeat,
            })
        }
        this.play(FIRE_HIT.animationKey)
    }
}
