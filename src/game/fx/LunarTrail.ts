type Sprite = Phaser.GameObjects.Sprite
const trails = new WeakMap<Sprite, { x: number; y: number; sprite: Sprite }[]>()

/** Cosmetic only: sample each local or interpolated sprite after motion. */
export function syncLunarTrail(shot: Sprite) {
    let links = trails.get(shot)
    if (!links) {
        links = Array.from({ length: 3 }, (_, i) => {
            const sprite = shot.scene.add.sprite(shot.x, shot.y, "luna-trail", "luna-trail-0")
            sprite.setVisible(false).setAlpha(0.9 - i * 0.28)
            return { x: shot.x, y: shot.y, sprite }
        })
        trails.set(shot, links)
        shot.once("destroy", () => {
            for (const link of links!) link.sprite.destroy()
            trails.delete(shot)
        })
    }
    let x = shot.x,
        y = shot.y
    for (const link of links) {
        const dx = x - link.x,
            dy = y - link.y
        const length = Math.hypot(dx, dy)
        const sprite = link.sprite
        sprite.setVisible(length > 0 && shot.visible)
        if (length) {
            sprite.setPosition(x - dx / 2, y - dy / 2).setRotation(Math.atan2(dy, dx))
            sprite.setScale(length / (sprite.width * 0.9), shot.scaleY).setDepth(shot.depth - 1)
        }
        x = link.x
        y = link.y
    }
    if (Math.hypot(shot.x - links[0].x, shot.y - links[0].y) >= 10) {
        for (let i = links.length - 1; i >= 0; i--) {
            links[i].x = i ? links[i - 1].x : shot.x
            links[i].y = i ? links[i - 1].y : shot.y
        }
    }
}
