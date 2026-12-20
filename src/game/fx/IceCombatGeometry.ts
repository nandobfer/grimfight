// Legacy Arcade edges: -7.2 to -5.76 on each axis. Body.center floors the half-width.
export const shardBounds = { width: 1.44, height: 1.44, dx: -6.48, dy: -6.48 }
export const largeShardBounds = { width: 36, height: 36, dx: 0, dy: 0 }
export function stormBounds(scale: number) {
    return { width: 192 * scale, height: 192 * scale, dx: 0, dy: 0 }
}

export const frostStrikeClock = { frames: 15, frameMs: 1000 / 15 } as const
export function frostStrikeBounds(scale: number) {
    const side = 192 * scale
    return { width: side, height: side, dx: 0, dy: 0 }
}

// Legacy sizing uses the displayed dimensions AND the target scale, before rotation.
export function spikeSize(target: Pick<Phaser.GameObjects.Sprite, "displayWidth" | "displayHeight" | "scaleX" | "scaleY">) {
    return { width: target.displayWidth * target.scaleX * 1.05, height: target.displayHeight * target.scaleY * 1.15 }
}
