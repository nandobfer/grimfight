/** Run on a prepared row in a disposable scene. The caller supplies the live Phaser sprites. */
export function checkRow(units) {
    const tolerance = 1e-6
    const stats = {}
    for (const unit of units) {
        const scene = unit.scene
        const atlas = scene.cache.json.get(`${unit.name}-atlas-data`)
        const row = scene.grid.worldToCell(unit.x, unit.y).row
        const scale = unit.scaleY
        const feet = unit.y + scale * (atlas.meta.feet.y - 48)
        const bottom = unit.y + scale * (64 - 48)
        function aligned() {
            unit.body.updateFromGameObject()
            unit.updateDepth()
            const drawn = unit.y + unit.scaleY * (atlas.meta.feet.y - unit.displayOriginY)
            return Math.abs(drawn - feet) <= tolerance && Math.abs(unit.body.bottom - bottom) <= tolerance &&
                unit.scaleY === scale && unit.body.offset.y === 0 && unit.depth === row
        }
        let n = 0
        for (const key of Object.keys(atlas.animations)) {
            const clip = scene.anims.get(`${unit.name}-${key.replace('_', '-')}`)
            for (const frame of clip.frames) {
                unit.anims.setCurrentFrame(frame)
                if (!aligned()) throw new Error(`${unit.name}/${key}/${frame.index}: misaligned`)
                n++
            }
        }
        const release = scene.anims.get(`${unit.name}-attacking1-down`).frames[atlas.clips.attacking1_down.impactFrame - 1]
        unit.anims.setCurrentFrame(release)
        if (!aligned()) throw new Error(`${unit.name}: release`)
        try {
            unit.body.setOffset(0, 1)
            if (aligned()) throw new Error(`${unit.name}: missed mutation`)
        } finally {
            unit.body.setOffset(0, 0)
        }
        if (!aligned()) throw new Error(`${unit.name}: restoration`)
        unit.play(`${unit.name}-idle-down`)
        stats[unit.name] = { n, row, mutation: true, bodyBottom: unit.body.bottom, feet }
    }
    return stats
}
