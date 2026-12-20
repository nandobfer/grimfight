// Observe game-ready from the shipped Phaser chunk without source imports.
module.exports = async function observeScene(page) {
    await page.evaluate(async () => {
        const preload = document.querySelector('link[rel="modulepreload"][href*="/phaser-"]')
        const chunk = await import(preload.href)
        const requirePhaser = Object.values(chunk).find((value) => typeof value === "function" && value.length === 0)
        const emitter = requirePhaser().Events.EventEmitter.prototype
        const emit = emitter.emit
        emitter.emit = function (name, ...args) {
            if (name === "game-ready") {
                window.s = window.scene = args[0]
                emitter.emit = emit
            }
            return emit.call(this, name, ...args)
        }
    })
}
