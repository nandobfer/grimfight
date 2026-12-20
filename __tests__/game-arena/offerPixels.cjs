// Runs inside page.evaluate. Read WebGL before the browser discards its drawing buffer.
module.exports = async function assertOwnedPixels(index) {
    const { highlightGeometry } = await import('/src/game/ui/Preparation/StoreOfferHighlight.ts')
    const rect = window.scene.preparation.layout.offers[index]
    const { width, height, gem, ringHeight } = highlightGeometry(rect)
    const canvas = document.createElement('canvas')
    canvas.width = Math.ceil(rect.w)
    canvas.height = Math.ceil(height) + 2
    const ctx = canvas.getContext('2d')
    const x = Math.round(rect.x), y = Math.floor(rect.foot - height)
    const pixels = await new Promise(resolve => window.scene.game.events.once('postrender', () => {
        ctx.drawImage(window.scene.game.canvas, -x, -y)
        resolve(ctx.getImageData(0, 0, canvas.width, canvas.height).data)
    }))
    // Exclude the sprite's centre, captions and the diffuse amber wash.
    const counts = { ring: 0, left: 0, right: 0 }
    for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i] < 220 || pixels[i+1] < 160 || pixels[i+2] > 125) continue
        const dx = x + (i / 4) % canvas.width + 0.5 - (rect.x + rect.w / 2)
        const above = rect.foot - (y + Math.floor(i / 4 / canvas.width) + 0.5)
        if (above >= 0 && above < ringHeight / 2 && Math.abs(dx) > width / 4 && Math.abs(dx) < width / 2) counts.ring++
        if (Math.abs(above - height * 0.54) < gem && Math.abs(Math.abs(dx) - (width / 2 - gem)) < gem)
            counts[dx < 0 ? 'left' : 'right']++
    }
    if (counts.ring < 6 || counts.left < 2 || counts.right < 2)
        throw Error(`Missing rendered gold on offer ${index}: ${JSON.stringify(counts)}`)
}
