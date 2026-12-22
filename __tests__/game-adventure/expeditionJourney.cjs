const test = require('node:test')
const assert = require('node:assert/strict')
const { party, click, wait, shot } = require('./economyBrowser.cjs')
const { zone } = require('./inventoryCanvas.cjs')
const { pilot } = require('./expeditionExperience.cjs')
const coop = !!process.env.LOCAL_SIGNAL
process.env.DUNGEON_SIZE = 'Pequena'
process.env.EXPEDITION_PREVIEW = '1'

// Read the floor to steer with WASD. Recompute after a dash, a fight or a door opening.
async function walk({point, key, radius = 36, fixedStep = false}) {
    const {bodyExtentsOf} = await import('/src/game/systems/Movement/ArenaBounds.ts')
    const body = bodyExtentsOf(h)
    const offset=(body.top-body.bottom)/2
    const nodes=new Map()
    for(let y=1;y<s.layout.height;y++) for(let x=1;x<s.layout.width;x++) {
        if([0,1].every(i=>s.layout.free(x-i,y)&&s.layout.free(x-i,y-1))) nodes.set(y*s.layout.width+x,{x:x*64,y:y*64+offset})
    }
    const nearest=p=>{
        let best, gap=Infinity
        for(const [id,q] of nodes){
            const d=(p.x-q.x)**2+(p.y-q.y)**2
            if(d<gap){best=id;gap=d}
        }
        return best
    }
    const dest=nearest(point), queue=[dest], nextStep=new Map([[dest,point]])
    for(const i of queue) for(const j of [i+1,i-1,i+s.layout.width,i-s.layout.width]) if(nodes.has(j)&&!nextStep.has(j)){
        nextStep.set(j,nodes.get(i));queue.push(j)
    }
    const distance = p => Math.hypot(p.x-h.x,p.y-h.y)
    const center = ({x,y,width,height}) => ({x:x+width/2,y:y+height/2})
    const emit = (code, down) => window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code}))
    let held = ''
    function move(goal) {
        let next = ''
        if(goal && Math.abs(goal.x-h.x)>8) next += goal.x<h.x?'A':'D'
        if(goal && Math.abs(goal.y-h.y)>8) next += goal.y<h.y?'W':'S'
        for(const k of held) if(!next.includes(k)) emit('Key'+k,false)
        for(const k of next) if(!held.includes(k)) emit('Key'+k,true)
        held = next
    }
    const start = s.combatClock.nowMs
    await new Promise((resolve,reject)=>{
        let finished=false
        function finish(error) {
            finished=true
            move()
            s.events.off('postupdate',step)
            if(error) reject(error)
            else resolve()
        }
        function step() {
            const near = s.geometry.interaction.near
            const enemy = s.enemyTeam.getChildren(true,true).filter(u=>u.visible && h.control.local(u)).sort((a,b)=>distance(a)-distance(b))[0]
            if(!h.active || s.combatClock.nowMs-start>(fixedStep?180000:90000)) return finish(Error(JSON.stringify({key,point,x:h.x,y:h.y,hp:h.health,near:near?.label,enemy:enemy?.name})))
            if(!enemy && (key ? near && (near.key===key || near.id===key || (key==='npc' && near===s.formation.recruit) || (key==='gate' && near.bounds.gate)) : distance(point)<radius)) return finish()
            const door = s.geometry.doors.find(d=>!d.bounds.gate && d.available() && s.geometry.interaction.eligible(h,d))
            if(door && near===door) {emit('KeyE',true);emit('KeyE',false)}
            const target = enemy || (door ? center(door.bounds) : point)
            const v=s.view, canvas=s.game.canvas, rect=canvas.getBoundingClientRect()
            canvas.dispatchEvent(new PointerEvent('pointermove',{pointerType:'mouse',clientX:rect.left+(target.x-v.x)*rect.width/v.width,clientY:rect.top+(target.y-v.y)*rect.height/v.height}))
            if(enemy) return move(distance(enemy)>h.calculateAttackRange()*.8 ? enemy : null)
            const i=nearest(h), goal=nextStep.get(i)
            move(distance(point)<110 ? point : distance(nodes.get(i))>48 ? nodes.get(i) : goal)
        }
        s.events.on('postupdate',step)
        if(fixedStep)window.pump(()=>finished,6000).catch(reject)
    })
}

module.exports = (label,seed,first,treasure=false) => test(label,async t=>{
    process.env.DUNGEON_THEME=label
    process.env.DUNGEON_SEED=seed
    const pages=await party(t,seed,coop,'Dracula','Frank')
    const [p,q]=pages
    // Keep the guest in range of the treasure guards on the tougher approaches.
    if(q && ['Masmorra','Catedral Congelada','Trono Infernal','Vazio Abissal'].includes(label)) await q.evaluate(()=>{
        const trail=[]
        let held=''
        function move(keys){
            for(const k of held) if(!keys.includes(k))window.dispatchEvent(new KeyboardEvent('keyup',{code:'Key'+k}))
            for(const k of keys) if(!held.includes(k))window.dispatchEvent(new KeyboardEvent('keydown',{code:'Key'+k}))
            held=keys
        }
        function follow(){
            const leader=s.party[0].unit
            if(!leader.active || !h.active)return move('')
            const last=trail.at(-1)
            if(!last || Math.hypot(last.x-leader.x,last.y-leader.y)>35)trail.push({x:leader.x,y:leader.y})
            while(trail.length && Math.hypot(trail[0].x-h.x,trail[0].y-h.y)<32)trail.shift()
            if(!trail.length)return move('')
            const dx=trail[0].x-h.x,dy=trail[0].y-h.y
            move((Math.abs(dx)<15?'':dx<0?'A':'D')+(Math.abs(dy)<15?'':dy<0?'W':'S'))
        }
        window.stopFollowing=()=>{s.events.off('postupdate',follow);move('')}
        s.events.on('postupdate',follow)
        s.events.once('shutdown',window.stopFollowing)
    })
    const go = async (point,key) => {
        console.log(seed,key,await p.evaluate(()=>[h.health,ec.wallet.gold,h.x,h.y]))
        await p.evaluate(walk,{point,key})
    }
    const interact = async (point,key) => {await go(point,key);await p.keyboard.press('e')}
    const {theme,room,chest,shop,gate,npc,stairs}=await p.evaluate(([id,treasure])=>{
        const center=({x,y,width,height})=>({x:x+width/2,y:y+height/2})
        const r=s.layout.rooms[id],c=s.expedition.center
        return {theme:s.settings.theme,room:{x:r.x*64+32,y:r.y*64+32},chest:s.economy.layout.chests[Number(treasure)],shop:s.economy.layout.shop,
            gate:center(s.expedition.gate.bounds),npc:center(s.formation.recruit.bounds),stairs:{x:c.x,y:c.y-190}}
    },[first,treasure])
    async function loot(){
        for(const d of await p.evaluate(()=>ec.market.ground.filter(d=>Math.hypot(d.x-h.x,d.y-h.y)<350))){
            for(let attempt=0;attempt<4;attempt++){
                if(!await p.evaluate(id=>ec.market.ground.some(d=>d.id===id),d.id)) break
                await interact(d,d.id)
                await p.waitForFunction(id=>!ec.market.ground.some(d=>d.id===id),d.id,{timeout:1500}).catch(error=>{
                    if(error.name!=='TimeoutError' || attempt===3) throw error
                })
            }
        }
    }
    await go(room)
    await loot()
    await go(chest,chest.id)
    // A kill on approach can put a drop under the cursor. Re-aim at the chest before E.
    for(let attempt=0;attempt<3;attempt++){
        if(await p.evaluate(()=>ec.market.opened.length))break
        await p.evaluate(walk,{point:chest,key:chest.id})
        await p.keyboard.press('e')
        await p.waitForFunction(()=>ec.market.opened.length,null,{timeout:1800}).catch(e=>{if(e.name!=='TimeoutError')throw e})
    }
    await wait(p,()=>ec.market.opened.length)
    await loot()
    await interact(shop,'shop')
    await wait(p,()=>ec.panel==='shop')
    const initial=await p.evaluate(()=>ec.wallet.gold)
    const equipment = async (wear=false) => {
        const index = await p.evaluate(async wear=>{
            const {ItemRegistry}=await import('/src/game/systems/Items/ItemRegistry.ts')
            const bag=ec.wallet.inventory
            const preferred=bag.findIndex(item=>item.key!=='healthpotion' && ItemRegistry.isComponent(item)!==wear)
            return preferred>=0?preferred:bag.findIndex(item=>item.key!=='healthpotion')
        },wear)
        assert.ok(index>=0)
        return zone(p,'bag:'+index)
    }
    await (await equipment()).dragTo(zone(p,'offer:1'))
    await wait(p,g=>ec.wallet.gold>g,initial)
    assert.ok(await p.evaluate(()=>ec.wallet.gold>=ec.market.offers[0].price))
    await zone(p,'offer:0').click()
    await zone(p,'Comprar').click()
    await wait(p,()=>ec.market.offers[0].sold)
    await p.keyboard.press('Escape')
    await wait(p,()=>!ec.panel)
    if (treasure) {
        await p.keyboard.press('i')
        for (let slot=0;slot<2;slot++) {
            if(await p.evaluate(()=>ec.wallet.equipped.some(item=>item.key==='thiefsgloves')))break
            const before=await p.evaluate(()=>ec.wallet.inventory.length)
            await (await equipment(true)).dragTo(zone(p,'gear:'+slot))
            await wait(p,n=>ec.wallet.inventory.length<n||s.inventoryHud.zones.some(z=>z.name==='Combinar'),before)
            if(await p.evaluate(n=>ec.wallet.inventory.length===n,before)) await click(p,'Combinar')
            await wait(p,n=>ec.wallet.equipped.length>0&&ec.wallet.inventory.length<n,before)
        }
        await p.keyboard.press('Escape')
    }
    await interact(npc,'npc')
    await wait(p,()=>!!ec.formation.offer)
    const hire=await p.evaluate(()=>ec.formation.offer)
    await click(p,'Recrutar')
    await wait(p,()=>s.formation.npc.size===1)
    await interact(gate,'gate')
    if(q)await q.evaluate(()=>window.stopFollowing?.())
    for(const page of pages) await click(page,coop?'Estou pronto':'Enfrentar')
    await Promise.all(pages.map(async page=>{
        await wait(page,()=>s.expedition.flow.phase==='battle')
        await page.evaluate(pilot,0)
    }))
    await p.waitForFunction(()=>journey.result,null,{timeout:240000})
    console.log(seed,await p.evaluate(()=>[journey.result,journey.at]))
    assert.equal(await p.evaluate(()=>journey.result.phase),'won')
    await wait(p,()=>s.economy.authority.snapshot().rewarded.includes('king'))
    await interact(stairs,-500)
    for(const page of pages) await click(page,coop?'Estou pronto':'Descer')
    for(const page of pages) await wait(page,()=>s.floor===2 && s.combatClock.nowMs>0)
    const observe=page=>page.evaluate(async()=>{
        const {EventBus}=await import('/src/game/tools/EventBus.ts')
        EventBus.once('game-ready',scene=>window.s=scene)
    })
    await p.reload({waitUntil:'domcontentloaded'})
    await observe(p)
    for(const name of ['Jogar','Aventura']) await click(p,name)
    if(q){
        await click(p,/Reunir grupo/i)
        const code=await p.getByTestId('room').innerText()
        await q.goto('about:blank')
        await q.goto(process.env.PREVIEW_URL+'/?preview=expedition#aventura='+code,{waitUntil:'domcontentloaded'})
        await observe(q)
        await wait(q,()=>document.body.innerText.includes('J2'))
        await click(q,/Frank/i)
        await click(q,/Estou pronto/i)
        await click(p,/Iniciar aventura/i)
    } else await click(p,/Continuar sozinho/i)
    for(const [i,page] of pages.entries()){
        await wait(page,([theme,hire,n])=>window.s?.floor===2 && s.settings.theme===theme && s.party.length===n && s.playerTeam.getChildren().some(u=>u.active && u.name===hire) && s.combatClock.nowMs>0,[theme,hire,pages.length])
        await shot(page,seed+'-retomada-'+i)
    }
})
module.exports.walk = walk
