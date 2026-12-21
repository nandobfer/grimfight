const { test } = require("node:test")
const assert = require("node:assert/strict")
const { chromium } = require("playwright-core")
const dir = process.env.ADVENTURE_SHOTS
const viewport = { width: 1366, height: 768 }
const timeout = 60000
test("Tower → Adventure → Continue: preserve the entire run and play the next round", async (t) => {
    const browser = await chromium.launch({ executablePath:process.env.CHROME_PATH,args: ["--disable-webgl"] })
    const {zone}=require('./inventoryCanvas.cjs')
    const p = await browser.newPage({ viewport, recordVideo: dir ? { dir, size: viewport } : undefined })
    const relay=[]
    if(process.env.COOP && process.env.LOCAL_SIGNAL) await require('./partySignal.cjs')(p,relay)
    const errors = []
    p.setDefaultNavigationTimeout(90000)
    p.on('dialog', dialog => dialog.accept())
    p.on("pageerror", (e) => {
        errors.push(e.message)
        console.error(e.stack)
    })
    t.after(async () => {
        await p.close()
        if (dir) await p.video().saveAs(`${dir}/Torre.webm`)
        await browser.close()
        assert.deepEqual(errors, [])
    })
    const click = (name) => p.getByRole("button", { name, exact: typeof name === "string" }).click()
    const wait = (fn) => p.waitForFunction(fn, null, { timeout })
    const watch = () =>
        p.evaluate(async () => {
            const { EventBus } = await import("/src/game/tools/EventBus.ts")
            EventBus.on("game-ready", (scene) => {
                window.s = scene
                window.h = s.playerTeam.getChildren()[0]
            })
            window.keys = ["characters", "store", "bench", "progress", "gamerecords", "runjournal"]
            window.snap = () => keys.map((key) => localStorage.getItem(key))
            window.tower = () => [
                s.floor,
                s.playerGold,
                s.playerLives,
                s.arena.definition.id,
                s.appearance,
                s.playerTeam.getChildren().map((u) => u.getDto()),
                localStorage.bench,
                localStorage.store,
            ]
        })
    await p.route("https://fonts.googleapis.com/**", (r) => r.abort())
    await p.goto(process.env.PREVIEW_URL || "http://localhost:6193", { waitUntil: "domcontentloaded" })
    await watch()
    await click("Jogar")
    await click("Torre Infinita")
    await click(/Ampliado/)
    await click("Catedral Congelada")
    await wait(() => window.s?.canPrepare())
    const count = await p.evaluate(() => s.inventory.size)
    await click('Open debug menu')
    const search = p.getByRole('combobox', {name: 'item', exact: true})
    await search.fill('krakenslayer')
    await p.getByRole('option', {name:'krakenslayer', exact:true}).click()
    await p.locator('form').filter({has:search}).getByRole('button', {name:'spawn'}).click()
    await p.waitForFunction(n => s.inventory.size === n + 1, count, {timeout})
    await p.mouse.click(5, 5)
    await search.waitFor({state:'hidden'})
    const before = await p.evaluate(() => [snap(), tower()])
    await p.reload({ waitUntil: "domcontentloaded" })
    await watch()
    await p.evaluate(() => {
        window.writes = []
        for (const method of ["setItem", "removeItem", "clear"]) {
            const original = Storage.prototype[method]
            Storage.prototype[method] = function (key, ...args) {
                if (!key || keys.includes(key)) writes.push(key)
                return original.call(this, key, ...args)
            }
        }
    })
    await click("Jogar")
    await click("Aventura")
    for (const [i, [name, key]] of [["Maximus", "maximus"], ["Laherce", "laherce"], ["Megamin", "megumin"]].entries()) {
        await click(new RegExp(name, "i"))
        await click(i ? 'Nova aventura' : 'Iniciar aventura')
        // Discarding the saved expedition is confirmed in the game's own dialog.
        if (i) await p.getByRole('dialog').getByRole('button', { name: 'Apagar e começar' }).click()
        await p.waitForFunction((hero) => window.h?.name === hero && s.combatClock.nowMs > 0, key, { timeout })
        if(process.env.PARTY_PREVIEW){
            await p.evaluate(()=>s.formation.configure('fill'))
            await wait(()=>s.formation.npc.size===5)
        }
        if (!i) {
            await p.mouse.move(900, 400)
            await p.keyboard.down("a")
            await wait(() => h.body.blocked.left || h.body.touching.left)
            await p.keyboard.up("a")
            await p.setViewportSize({ width: 1100, height: 670 })
            // Resize clears held keys and cursor in AdventureInput.
            await wait(() => s.camera.width === 1100)
            await p.mouse.move(899,400)
            await p.mouse.move(900,400)
            await p.keyboard.down("w")
            await wait(() => h.body.blocked.up || h.body.touching.up)
            await p.keyboard.up("w")
            const pointer = await p.evaluate(() => {
                const c = s.camera,
                    point = s.controls.cursor
                return [point, c.getWorldPoint(900, 400), h.x, h.y]
            })
            t.diagnostic(JSON.stringify(pointer))
            assert.ok(Math.hypot(pointer[0].x - pointer[1].x, pointer[0].y - pointer[1].y) < 1)
            await p.setViewportSize(viewport)
        }
        await p.keyboard.press("Escape")
        await zone(p,'Reiniciar encontro').click()
        await zone(p,'Confirmar').click()
        await wait(() => s.attempt === 2 && s.combatClock.nowMs > 0)
        await p.keyboard.press("Escape")
        await zone(p,i===2?'Voltar ao menu':'Trocar de herói').click()
        await zone(p,'Confirmar').click()
        assert.deepEqual(await p.evaluate(() => [snap(), writes]), [before[0], []])
    }
    if(process.env.COOP){
        const friend=await browser.newPage({viewport})
        if(process.env.LOCAL_SIGNAL) await require('./partySignal.cjs')(friend,relay)
        await friend.route('https://fonts.googleapis.com/**',r=>r.abort())
        for(const [host,guest] of [[p,friend],[friend,p]]){
            await friend.goto(process.env.PREVIEW_URL||'http://localhost:6193',{waitUntil:'domcontentloaded'})
            const press=(page,name)=>page.getByRole('button',{name,exact:typeof name==='string'}).click()
            for(const page of [p,friend]){await press(page,'Jogar');await press(page,'Aventura')}
            await press(host,/Convidar amigos/i);await guest.getByLabel('Código da sala').fill(await host.getByTestId('room').innerText())
            await press(guest,/Entrar com código/i);await guest.waitForFunction(()=>document.body.innerText.includes('J2'))
            await press(guest,/Laherce/i);await press(guest,/Estou pronto/i)
            await p.evaluate(()=>{window.s=undefined})
            await press(host,/Iniciar aventura/i)
            await p.waitForFunction(isHost=>window.s?.session?.host===isHost&&!s.loading&&s.combatClock.nowMs>0,host===p,{timeout})
            await p.keyboard.down('d');await p.waitForTimeout(500);await p.keyboard.up('d')
            await p.keyboard.press('Escape');await zone(p,'Voltar ao menu').click()
            if(p===host)await zone(p,'Confirmar').click()
            assert.deepEqual(await p.evaluate(()=>[snap(),writes]),[before[0],[]])
        }
        await friend.close()
    }
    await click("Continuar")
    await wait(() => s.usesBoard && s.canPrepare())
    assert.deepEqual(await p.evaluate(() => tower()), before[1])
    await p.evaluate(() => {
        writes.length = 0
        s.requestStartRound()
    })
    await wait(() => s.state === "fighting")
    await wait(() => s.state === "idle" && writes.includes("progress"))
})
