import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
const browser = await chromium.launch({args:['--enable-unsafe-swiftshader']})
for (const mobile of [true,false]) {
    const mode = mobile?'touch':'desktop'
    if(process.env.MODE && process.env.MODE!==mode) continue
    const review = !!process.env.REVIEW
    const viewport = mobile ? (review ? {width:360,height:Number(process.env.HEIGHT ?? 390)} : {width:390,height:844}) : {width:1440,height:900}
    const page = await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile})
    page.setDefaultTimeout(15000)
    page.on('pageerror',e=>console.error(e.message))
    await page.addInitScript(()=>{
        Object.defineProperty(Object.prototype,'removeCanvas',{configurable:true,set(value){
            Object.defineProperty(this,'removeCanvas',{value,writable:true,configurable:true})
            if(this.anims && this.textures && this.scene) window.gf=this
        }})
        localStorage.setItem('gamerecords',JSON.stringify([{finishedAt:Date.now(),floor:12,comp:[{name:'edno',id:'record',level:1,items:['sword','deathblade','trinityforce']}],traits:[]}]))
    })
    const click=name=>page.getByRole('button',{name,exact:true}).click()
    const shot=async name=>{
        await page.waitForTimeout(320)
        const dimensions=await page.locator('img[src*="assets/items/"]:visible').evaluateAll(images=>images.map(i=>[i.naturalWidth,i.width,i.height]))
        for(const d of dimensions) assert.deepEqual(d,[32,32,32])
        if(['history','anvil','sheet'].includes(name)) assert.equal(dimensions.length,3)
        if(name==='recipe') {
            const images=await page.locator('img[src*="assets/items/"]:visible').evaluateAll(nodes=>nodes.map(node=>node.alt))
            assert.ok(images.join(',').includes('sword,sword,deathblade'))
        }
        if(name.startsWith('preview-')) assert.equal(await page.locator('img[alt="deathblade"]:visible').count(),1)
        await page.screenshot({path:`${mode}-${name}.jpg`,quality:94})
        console.log(mode,name,dimensions.length)
    }
    await page.goto(process.env.GF_URL??'http://127.0.0.1:7111/')
    await click('Nova Masmorra')
    await page.waitForFunction(()=>window.gf?.scene.getScene('Game')?.playerTeam?.getChildren().length)
    await page.evaluate(async()=>{
        const {CharacterRegistry}=await import('/src/game/creature/CharacterRegistry.ts')
        window.bus=(await import('/src/game/tools/EventBus.ts')).EventBus
        window.registry=(await import('/src/game/systems/Items/ItemRegistry.ts')).ItemRegistry
        window.s=gf.scene.getScene('Game')
        for(const c of [...s.playerTeam.getChildren()]) s.playerTeam.remove(c,true,true)
        for(const [i,name] of ['edno','iago','nala'].entries()) {
            const c=CharacterRegistry.create(name,s,`pilot-${i}`)
            s.playerTeam.add(c)
            const p=s.grid.cellToCenter(2+i,s.grid.rows-2)
            c.boardX=p.x;c.boardY=p.y;c.body.reset(p.x,p.y);c.refreshStats();c.updateDepth()
        }
        window.hero=s.playerTeam.getChildren()[1]
        for(const key of ['sword','sword','sword','deathblade','trinityforce','bow','vest','warmog','manazane']) s.spawnItem(key)
        s.inventoryBag.open()
    })
    await page.waitForTimeout(600)
    if (!review) await shot('bag')
    const point=(key,index=0)=>page.evaluate(([key,index])=>{
        const o=key?[...s.inventory].filter(i=>i.key===key)[index].sprite:hero
        const r=gf.canvas.getBoundingClientRect()
        return [r.left+r.width*o.x/768,r.top+r.height*o.y/768]
    },[key,index])
    const cdp=await page.context().newCDPSession(page)
    const touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x==null?[]:[{x,y}]})
    async function drag(key,to,name,cancel=false){
        const [x,y]=await point(key)
        const [a,b]=to
        if(mobile) await touch('touchStart',x,y)
        else {await page.mouse.move(x,y);await page.mouse.down()}
        await page.waitForTimeout(100)
        if(name==='preview-bag') await shot('recipe')
        for(let i=1;i<=8;i++) {
            const u=x+(a-x)*i/8,v=y+(b-y)*i/8
            if(mobile) await touch('touchMove',u,v);else await page.mouse.move(u,v)
        }
        if(name) await shot(name)
        if(name==='preview-adjacent' || name==='preview-hero') {
            const {box,obstacles}=await page.evaluate(()=>{
                const item=[...s.inventory].find(i=>i.key==='sword')
                const rect=o=>{const {x,y,width,height}=o.getBounds();return {x,y,width,height}}
                if(!s.grid.characterCountText.visible) throw Error('hidden counter')
                return {box:rect(item.sprite),obstacles:[...s.playerTeam.getChildren(),s.grid.characterCountText].map(rect)}
            })
            assert.ok([box.width,box.height].every(size=>Math.abs(size-32)<1e-6))
            for(const r of obstacles) assert.ok(box.x+32<r.x || box.x>r.x+r.width || box.y+32<r.y || box.y>r.y+r.height)
        }
        if(mobile) await touch(cancel?'touchCancel':'touchEnd');else await page.mouse.up()
        await page.waitForTimeout(160)
    }
    const equipped=()=>page.evaluate(()=>[...hero.items].map(i=>[i.key,i.sprite.displayWidth]))
    if(review && mobile){
        await touch('touchStart',...await point('sword'))
        await shot(`recipe-360x${viewport.height}`)
        const icons=page.locator('img[src*="assets/items/"]:visible')
        assert.equal(await icons.count(),25)
        const fullyVisible=nodes=>nodes.every(n=>{
            const r=n.getBoundingClientRect()
            const panel=n.closest('.MuiPaper-root').getBoundingClientRect()
            return r.width===32 && r.height===32 && r.left>=Math.max(0,panel.left) && r.top>=Math.max(0,panel.top)
                && r.right<=Math.min(innerWidth,panel.right) && r.bottom<=Math.min(innerHeight,panel.bottom)
        })
        if(viewport.height < 200){
            await touch('touchEnd')
            await page.waitForTimeout(200)
            assert.equal(await icons.count(),25)
            assert.equal(await icons.evaluateAll(nodes=>nodes.at(-1).getBoundingClientRect().bottom>innerHeight),true)
            await touch('touchStart',180,125)
            for(let y=115;y>=25;y-=10) await touch('touchMove',180,y)
            await touch('touchEnd')
            await shot(`recipe-360x${viewport.height}-end`)
            assert.equal(await icons.count(),25)
            assert.ok(await icons.evaluateAll(nodes=>{
                const panel=nodes[0].closest('.MuiPaper-root')
                return panel.scrollTop>0 && nodes.slice(-3).every(n=>{
                    const r=n.getBoundingClientRect()
                    return r.top>=panel.getBoundingClientRect().top && r.bottom<=Math.min(innerHeight,panel.getBoundingClientRect().bottom)
                })
            }))
            await page.touchscreen.tap(4,80)
            await icons.last().waitFor({state:'hidden'})
            await touch('touchStart',...await point('sword'))
            await icons.first().waitFor({state:'visible'})
            await touch('touchEnd')
            const panel=page.locator('.MuiPaper-root').filter({has:page.locator('img[alt="sword"]')})
            await page.waitForFunction(()=>{
                const tip=document.querySelector('img[alt="sword"]')?.closest('.MuiPaper-root')
                return tip && tip.scrollHeight>tip.clientHeight && getComputedStyle(tip).pointerEvents==='auto'
            })
            await page.keyboard.press('Space')
            await page.waitForFunction(()=>s.state==='fighting' && !s.inventoryBag.opened)
            await panel.waitFor({state:'detached',timeout:2000})
            await shot(`battle-360x${viewport.height}`)
            assert.equal(await icons.count(),0)
        } else {
            assert.ok(await icons.evaluateAll(fullyVisible), 'all eight recipes, including the last result, must fit on touch')
            await touch('touchCancel')
        }
        await page.close();continue
    }
    if(review){
        await page.evaluate(()=>{
            const p=s.grid.cellToCenter(3,s.grid.rows-1)
            const front=s.playerTeam.getChildren()[0]
            front.boardX=hero.x;front.boardY=hero.y;front.body.reset(hero.x,hero.y)
            hero.boardX=p.x;hero.boardY=p.y;hero.body.reset(p.x,p.y)
        })
        await drag('sword',await point())
        await drag('warmog',await point())
        await drag('deathblade',await point())
        assert.equal((await equipped()).length,3)
        await drag('trinityforce',await point(),'refused')
        assert.ok(await page.evaluate(()=>[...s.inventory].some(i=>i.key==='trinityforce')))
        await page.waitForTimeout(500)
        await drag('sword',await point(),'preview-adjacent')
        assert.deepEqual((await equipped()).map(([key])=>key).sort(),['deathblade','deathblade','warmog'])
        await page.close();continue
    }
    if(mobile) await drag('sword',await point(),null,true)
    await drag('sword',await point('sword',1),'preview-bag')
    assert.deepEqual(await equipped(),[])
    await drag('sword',await point())
    assert.deepEqual(await equipped(),[['sword',16]])
    await drag('sword',await point(),'preview-hero')
    assert.deepEqual(await equipped(),[['deathblade',16]])
    await shot('merged')
    if(process.env.RELOAD){
        assert.equal(await page.evaluate(()=>s.saveRunBeforeReload()),true)
        await page.reload()
        await click('Continuar')
        await page.waitForFunction(()=>window.gf?.scene.getScene('Game')?.playerTeam?.getChildren().length)
        await page.evaluate(()=>{
            window.s=gf.scene.getScene('Game')
            window.hero=s.playerTeam.getChildren().find(c=>c.id==='pilot-1')
        })
        assert.deepEqual(await equipped(),[['deathblade',16]])
        assert.equal(await page.evaluate(()=>[...s.inventory].filter(i=>i.key==='sword').length),1)
        await shot('reload')
        await page.evaluate(()=>{
            for(let i=0;i<20;i++) s.spawnItem('vest')
            s.inventoryBag.open()
        })
        await page.waitForTimeout(700)
        const [x,y]=await point('trinityforce')
        if(mobile){
            const [a,b]=await page.evaluate(()=>{
                const t=s.inventoryBag.scrollThumb,r=gf.canvas.getBoundingClientRect()
                return [r.left+(t.x+t.width/2)*r.width/768,r.top+(t.y+t.height/2)*r.height/768]
            })
            await touch('touchStart',a,b)
            for(let n=1;n<=6;n++) await touch('touchMove',a,b+n*6)
            await touch('touchEnd')
        } else {await page.mouse.move(x,y);await page.mouse.wheel(0,200)}
        await shot('scroll')
        assert.ok(await page.evaluate(()=>s.inventoryBag.scroll>0))
        await page.close()
        continue
    }
    await drag('trinityforce',await point())
    await drag('sword',await point())
    assert.deepEqual(await equipped(),[['deathblade',16],['trinityforce',16],['sword',16]])
    await page.evaluate(()=>s.inventoryBag.close())
    await shot('equipped')
    if(mobile) await page.touchscreen.tap(...await point());else await page.mouse.click(...await point())
    await page.locator('.MuiDrawer-paper img[alt="trinityforce"]').waitFor()
    await shot('sheet')
    await page.locator('.MuiDrawer-paper img[alt="sword"]').click()
    await page.waitForTimeout(550)
    await page.evaluate(()=>bus.emit('select-char',null))
    await page.waitForTimeout(350)
    await page.evaluate(()=>s.inventoryBag.open())
    await drag('sword',await point())
    assert.equal((await equipped()).length,3)
    await page.evaluate(()=>s.inventoryBag.close())
    await click('Open menu');await click('Histórico');await page.getByRole('tab',{name:/Runs/}).click()
    await shot('history')
    await click('Fechar histórico');await click('Fechar Menu')
    await page.evaluate(()=>bus.emit('choose-item-anvil',['deathblade','trinityforce','warmog'].map(k=>registry.create(k,s,true))))
    await shot('anvil')
    await page.evaluate(()=>{bus.emit('choice-offers-expired');s.startRound()})
    await shot('battle')
    writeFileSync(`${mode}.json`,JSON.stringify({viewport,version:browser.version(),...await page.evaluate(()=>({renderer:gf.renderer.type,state:s.state}))},null,2))
    await page.close()
}
await browser.close()
