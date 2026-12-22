const test = require('node:test')
const { chromium } = require('playwright-core')

test('referências da Torre para as masmorras', async t => {
    const browser = await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--disable-webgl']})
    const dir = process.env.ADVENTURE_SHOTS
    const viewport = {width:1366,height:768}
    const ctx = await browser.newContext({viewport,recordVideo:dir?{dir:'/tmp',size:viewport}:undefined})
    const page = await ctx.newPage()
    t.after(async()=>{
        await ctx.close()
        if(dir) await page.video().saveAs(`${dir}/torre.webm`)
        await browser.close()
    })
    page.setDefaultTimeout(90000)
    await page.goto(process.env.PREVIEW_URL)
    await page.evaluate(async()=>{
        const {EventBus}=await import('/src/game/tools/EventBus.ts')
        EventBus.on('game-ready',scene=>window.scene=scene)
    })
    for(const name of [/Jogar/,/Torre Infinita/,/Masmorra/i]) await page.getByRole('button',{name}).click()
    await page.waitForFunction(()=>window.scene?.preparation)
    for(const theme of process.env.A14 ? ['dark-dungeon','dragons-lair'] : ['celestial-temple','abyssal-void']){
        await page.evaluate(async theme=>{
            scene.applyArenaTheme({theme,seed:42})
            if(scene.arenaDebug.appearance.theme!==theme) throw Error(`Tema incorreto: ${theme}`)
            for(let i=0;i<150;i++) await new Promise(resolve=>requestAnimationFrame(resolve))
        },theme)
        if(dir) await page.screenshot({path:`${dir}/${theme}.png`})
    }
})
