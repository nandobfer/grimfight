const { chromium } = require('playwright-core')
const sharp = require('sharp')
const fs = require('node:fs/promises')
const path = require('node:path')
const check = process.argv.includes('--check')

async function generate(page) {
    const expected = new Set()
    await page.exposeFunction('publish', async (relative, url) => {
        const file = path.join('public/assets', relative)
        expected.add(file)
        // The rig paints an opaque background. Encode only RGB for deterministic checks.
        const data = await sharp(Buffer.from(url.split(',')[1], 'base64')).removeAlpha().resize(448).webp({quality: 90}).toBuffer()
        if (check) {
            if (!data.equals(await fs.readFile(file))) throw Error(`Miniatura desatualizada: ${file}`)
        } else {
            await fs.mkdir(path.dirname(file), {recursive:true})
            await fs.writeFile(file, data)
        }
    })
    await page.evaluate(async () => {
        const { themes, initialAppearance } = await import('/src/game/systems/Arena/ArenaThemeRegistry.ts')
        const { arenas } = await import('/src/game/systems/Arena/ArenaPresets.ts')
        const { ArenaGeometry } = await import('/src/game/systems/Arena/ArenaGeometry.ts')
        const { compose } = await import('/src/game/systems/Arena/ArenaComposition.ts')
        const { paintArena, canvasSize, previewPath } = await import('/src/game/systems/Arena/ArenaCanvas.ts')
        for (const {id} of themes) {
            const base = `/assets/arenas/${id}`
            const {frames} = await (await fetch(base+'.json')).json()
            const image = new Image()
            image.src = base+'.png'
            await image.decode()
            const cut = name => {
                const {x,y,w,h} = frames[name].frame
                return {cutX:x,cutY:y,cutWidth:w,cutHeight:h}
            }
            for (const size of arenas) {
                const geometry = new ArenaGeometry(size)
                const canvas = Object.assign(document.createElement('canvas'), canvasSize(geometry))
                const plan = compose(geometry, {...initialAppearance, theme:id})
                paintArena(canvas.getContext('2d'), image, cut, geometry, plan, true)
                await window.publish(previewPath(id, size.id), canvas.toDataURL())
            }
        }
    })
    const dir = 'public/assets/arenas/previews'
    for (const entry of await fs.readdir(dir, {recursive:true})) {
        const file = path.join(dir,entry)
        if (file.endsWith('.webp') && !expected.has(file)) throw Error(`Miniatura órfã: ${file}`)
    }
    console.log(`${expected.size} miniaturas ${check ? 'verificadas' : 'geradas'}`)
}

async function main() {
    const {createServer} = await import('vite')
    const server = await createServer({configFile:false, server:{host:'127.0.0.1',port:0,watch:null}, optimizeDeps:{noDiscovery:true}})
    let browser
    try {
        await server.listen()
        browser = await chromium.launch({args:['--disable-gpu']})
        const page = await browser.newPage()
        await page.route('**/export.html', route => route.fulfill({contentType:'text/html', body:'<!doctype html>'}))
        await page.goto(server.resolvedUrls.local[0]+'export.html')
        await generate(page)
    } finally {
        await browser?.close()
        await server.close()
    }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
