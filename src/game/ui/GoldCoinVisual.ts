import { coin } from "./CounterAssets"

export function goldCoin(scene: Phaser.Scene, x: number, y: number) {
    if (!scene.anims.exists(coin.animation))
        scene.anims.create({
            key: coin.animation,
            frames: scene.anims.generateFrameNumbers(coin.key, { start: 0, end: coin.frames - 1 }),
            frameRate: coin.fps,
            repeat: -1,
        })
    return scene.add.sprite(x, y, coin.key).play(coin.animation)
}
