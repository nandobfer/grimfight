import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'

const browser = await chromium.launch({args:[process.env.CANVAS ? '--disable-webgl' : '--enable-unsafe-swiftshader']})
const trio = ['jeweledgauntlet','handofjustice','sterak']
const pair = ['gloves','seekersarmguard']
const solo = ['thiefsgloves']
const pilots = ['sword','deathblade','trinityforce']
const recipes = [['gloves','gloves','thiefsgloves'],['rod','gloves','jeweledgauntlet'],['tear','gloves','handofjustice'],['sword','belt','sterak']]
for (const [mode,width,height] of [['touch',390,844],['desktop',1440,900],['small',360,800],['webgl',1440,900]]) {
    if (mode==='webgl' && process.env.CANVAS) continue
    if (process.env.MODE && process.env.MODE !== mode) continue
    const mobile = mode === 'touch' || mode === 'small'
    const viewport = {width,height}
    const page = await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile})
    page.setDefaultTimeout(30000)
    page.on('pageerror', e => console.error(e.message))
    // Same Phaser instance hook as GRI-111, only inside this fresh browser context.
    await page.addInitScript(() => {
        if (!matchMedia('(pointer: coarse)').matches) localStorage.setItem('graphics-preset','low')
        Object.defineProperty(Object.prototype,'removeCanvas',{configurable:true,set(value){
            Object.defineProperty(this,'removeCanvas',{value,writable:true,configurable:true})
            if (this.anims && this.textures && this.scene) window.gf=this
        }})
    })
    await page.goto(process.env.GF_URL ?? 'http://localhost:7166/')
    const click = name => page.getByRole('button',{name,exact:true}).click()
    await click('Nova Masmorra')
    await page.waitForFunction(()=>window.gf?.scene.getScene('Game')?.playerTeam?.getChildren().length)
    await page.evaluate(async()=>{
        const {CharacterRegistry}=await import('/src/game/creature/CharacterRegistry.ts')
        window.bus=(await import('/src/game/tools/EventBus.ts')).EventBus
        window.s=gf.scene.getScene('Game')
        for(const c of [...s.playerTeam.getChildren()]) s.playerTeam.remove(c,true,true)
        window.team=['edno','iago','nala','frank'].map((name,i)=>{
            const c=CharacterRegistry.create(name,s,`gauntlet-${i}`)
            s.playerTeam.add(c)
            const p=s.grid.cellToCenter(1+i,s.grid.rows-2)
            c.boardX=p.x;c.boardY=p.y;c.body.reset(p.x,p.y);c.refreshStats();c.updateDepth()
            return c
        })
    })
    const wait = ms => page.waitForTimeout(ms)
    const shot = async (name,expected) => {
        await wait(350)
        const images=await page.locator('img[src*="assets/items/"]:visible').evaluateAll(nodes=>nodes.map(n=>[n.alt,n.naturalWidth,n.width,n.height]))
        for(const [, ...size] of images) assert.deepEqual(size,[32,32,32])
        if(expected) assert.ok(images.some(([key])=>key===expected),`${name}: ${JSON.stringify(images)}`)
        if(mobile && name==='selection-thiefsgloves') {
            const tip=page.locator('[data-popper-placement]:visible').filter({has:page.locator(`img[alt="${expected}"]`)})
            const box=await tip.evaluate((element,key)=>{
                const {border}=[...s.inventory].find(o=>o.key===key)
                const bounds=border.getBounds()
                const pad=border.lineWidth/2
                const start=s.grid.worldToReact(bounds.left-pad,bounds.top-pad)
                const end=s.grid.worldToReact(bounds.right+pad,bounds.bottom+pad)
                const {left,right,top,bottom}=element.getBoundingClientRect()
                return {start,end,left,right,top,bottom}
            },expected)
            const {start,end,left,right,top,bottom}=box
            assert.ok(start.x>=0 && start.y>=0 && end.x<=width && end.y<=height, JSON.stringify(box))
            assert.ok(end.x<left || start.x>right || end.y<top || start.y>bottom, `Tooltip covers selection: ${JSON.stringify(box)}`)
        }
        await page.screenshot({path:`${mode}-${name}.jpg`,quality:95})
        console.log(mode,name)
    }
    const bag = async open => {
        await page.evaluate(open=>open?s.inventoryBag.open():s.inventoryBag.close(),open)
        await wait(450)
    }
    const point = (key,index=0) => page.evaluate(([key,index])=>{
        const o=typeof key==='number'?team[key]:[...s.inventory].filter(i=>i.key===key)[index].sprite
        if(!o.visible) throw Error(`Invisible ${key}`)
        const {x,y}=s.grid.worldToReact(o.x,o.y)
        return [x,y]
    },[key,index])
    const cdp=await page.context().newCDPSession(page)
    const touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x==null?[]:[{x,y}]})
    const selections=new Set([...trio,...pair,...solo])
    async function drag(key,target,result){
        const [x,y]=await point(key), [a,b]=await point(target,Number(target===key))
        if(mobile) await touch('touchStart',x,y)
        else {await page.mouse.move(x,y);await page.mouse.down()}
        await wait(100)
        if(selections.delete(key)) {
            // A stationary hover can leave the border behind the bag panel.
            // Start a real drag. On narrow screens move Thief's Gloves toward
            // the center so Popper has room below the pointer instead of over the border.
            for(const u of [x+36,x]) {
                if(mobile) await touch('touchMove',u,y);else await page.mouse.move(u,y)
                if(mobile) await wait(100)
            }
            // Phaser preserves the pointer offset at dragstart, after the threshold.
            const [currentX]=await point(key)
            const captureX=mobile && key==='thiefsgloves' ? width*.4 : x
            const aligned=captureX+(x-currentX)
            if(mobile) await touch('touchMove',aligned,y);else await page.mouse.move(aligned,y)
            // Touch can settle at the loose drag opacity (Item.showLooseBorder).
            await page.waitForFunction(key=>{
                const {sprite,border}=[...s.inventory].find(o=>o.key===key)
                return border.visible && border.alpha>=.59 && border.depth>sprite.depth && border.x===sprite.x && border.y===sprite.y
            },key,{timeout:2500})
            assert.ok(Math.abs((await point(key))[0]-captureX)<2)
            await shot(`selection-${key}`,key)
        }
        for(let i=1;i<=8;i++) {
            const u=x+(a-x)*i/8,v=y+(b-y)*i/8
            if(mobile) await touch('touchMove',u,v);else await page.mouse.move(u,v)
        }
        if(result) await shot(`${result}-${typeof target==='number'?'hero':'bag'}`,result)
        if(mobile) await touch('touchEnd');else await page.mouse.up()
        await wait(220)
    }
    async function equip(index,keys){
        for(const key of keys) await drag(key,index)
        const actual=await page.evaluate(i=>[...team[i].items].map(o=>[o.key,o.sprite.displayWidth]),index)
        assert.deepEqual(actual,keys.map(k=>[k,16]))
    }
    async function remove(index,keys,name){
        await bag(false)
        if(mobile) await page.touchscreen.tap(...await point(index));else await page.mouse.click(...await point(index))
        const icons=page.locator('.MuiDrawer-paper img[src*="assets/items/"]')
        await icons.first().waitFor()
        await shot(name,keys[0])
        assert.deepEqual(await icons.evaluateAll(ns=>ns.map(n=>n.alt)),keys)
        for(const key of keys) await page.locator(`.MuiDrawer-paper img[alt="${key}"]`).click()
        await wait(500)
        assert.equal(await page.evaluate(i=>team[i].items.size,index),0)
        await page.evaluate(()=>bus.emit('select-char',null))
        await wait(350)
        await bag(true)
    }
    async function spawn(startKeys){
        if (mode==='webgl') {
            await page.evaluate(keys=>keys.forEach(k=>s.spawnItem(k)),startKeys)
            await page.waitForFunction(()=>[...s.inventory].every(o=>!s.inventoryBag.isPending(o)))
            return
        }
        await click('Open debug menu')
        const field=page.getByRole('combobox',{name:'item',exact:true})
        for(const [index,key] of startKeys.entries()){
            if(key!==startKeys[index-1]) {
                await field.fill(key)
                await page.getByRole('option',{name:key,exact:true}).click()
            }
            await field.locator('xpath=ancestor::form').getByRole('button',{name:/spawn/i}).click()
        }
        await page.mouse.click(width-4,height/2)
        await wait(400)
        await page.waitForFunction(()=>[...s.inventory].every(o=>!s.inventoryBag.isPending(o)))
    }
    async function captureCombat() {
        await page.evaluate(()=>{
            s.rebuildFloorForSoak(7)
            s.setManualGameSpeed(.5)
        })
        await wait(500)
        await page.evaluate(()=>{
            window.startHealth = [...team, ...s.enemyTeam.getChildren()].map(unit=>({unit, hp:unit.health}))
            s.startRound()
        })
        await shot('battle')
        await page.waitForFunction(()=>s.state==='fighting' && startHealth.some(({unit,hp})=>unit.health<hp))
        const visible = () => page.evaluate(()=>{
            if(s.state!=='fighting') return []
            return team.slice(0,3).flatMap(c=>[...c.items].filter(({sprite,temporarySource})=>{
                if(temporarySource) return false
                const b=sprite.getBounds()
                return sprite.visible && sprite.alpha>0 && b.width===16 && b.height===16 &&
                    b.left>=0 && b.top>=0 && b.right<=s.scale.width && b.bottom<=s.scale.height
            }).map(item=>item.key))
        })
        assert.deepEqual(await visible(),[...trio,...pair,...solo])
        await page.screenshot({path:`${mode}-damage.jpg`,quality:95})
        assert.deepEqual(await visible(),[...trio,...pair,...solo])
    }
    const keys = [...trio,...pair,...solo,...pilots]
    await spawn(keys)
    await bag(true)
    const visible = await page.evaluate(() => [...s.inventory].filter(({sprite}) =>
        sprite.visible && sprite.displayWidth === 32 && sprite.displayHeight === 32
    ).map(item => item.key))
    assert.deepEqual(visible.sort(), keys.sort())
    await shot('bag')
    if (mode==='webgl' || process.env.COMBAT_ONLY) {
        if(mode==='webgl') assert.equal(await page.evaluate(()=>gf.renderer.type),2)
        await page.evaluate(groups=>{
            s.inventoryBag.close()
            groups.forEach((keys,i)=>keys.forEach(key=>team[i].requestEquip([...s.inventory].find(o=>o.key===key))))
        },[trio,pair,solo,pilots])
        await page.waitForFunction(()=>team[0].items.size===3 && team[1].items.size===2)
        await shot('equipped')
    } else {
        await equip(3,pilots)
        await equip(2,solo)
        await equip(0,trio)
        await equip(1,pair)
        await bag(false)
        await shot('equipped')
        if(mode==='small') {
            await page.close()
            continue
        }
        await remove(2,solo,'solo-sheet')
        await remove(1,pair,'pair-sheet')
        await remove(0,trio,'trio-sheet')
        await shot('returned')
        await equip(1,pair)
        await bag(false)
        await spawn(['gloves'])
        await bag(true)
        await drag('gloves',1)
        assert.deepEqual(await page.evaluate(()=>[...team[1].items].map(i=>i.key)),pair)
        await shot('refused-merge')
        await equip(2,solo)
        await drag('gloves',2)
        assert.equal(await page.evaluate(()=>team[2].items.size),1)
        await shot('refused-equip')
        await remove(2,solo,'solo-return')
        for(const [first,second,result] of recipes){
            await bag(false)
            await spawn(result==='thiefsgloves'?[first]:[first,second])
            await bag(true)
            await drag(second,first,result)
            assert.equal(await page.evaluate(key=>[...s.inventory].filter(o=>o.key===key).length,result),1)
            await drag(first,0)
            await drag(second,0,result)
            assert.deepEqual(await page.evaluate(()=>[...team[0].items].map(o=>o.key)),[result])
            await remove(0,[result],`${result}-merged`)
            assert.deepEqual(await page.evaluate(key=>[...s.inventory].filter(o=>o.key===key).map(o=>o.sprite.texture.key),result),Array(2).fill(`item-${result}`))
            await shot(`${result}-copies`)
        }
        await equip(0,trio)
        await equip(2,solo)
    }
    await bag(true)
    await captureCombat()
    const info=await page.evaluate(()=>({renderer:gf.renderer.type,state:s.state,canMove:s.canRearrangeItems(),bagOpen:s.inventoryBag.opened}))
    assert.equal(info.bagOpen,false)
    assert.equal(info.state,'fighting')
    assert.equal(info.canMove,false)
    info.temporary=await page.evaluate(()=>[...team[2].items].filter(i=>i.temporarySource).map(i=>i.key))
    assert.equal(info.temporary.length,2)
    await page.evaluate(()=>s.setManualGameSpeed(3))
    await page.waitForFunction(()=>s.state==='idle' && team[2].items.size===1)
    assert.deepEqual(await page.evaluate(()=>[...team[2].items].map(i=>i.key)),solo)
    await shot('idle')
    writeFileSync(`${mode}.json`,JSON.stringify({viewport,version:browser.version(),...info},null,2))
    await page.close()
}
await browser.close()
