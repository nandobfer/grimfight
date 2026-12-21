// Match the rendered damage number to the exact reliable event on each client.
module.exports = async function observe() {
    const { FireRayGeometry, RAY_CORE } = await import('/src/game/fx/FireRayGeometry.ts')
    const combat = s.replication?.combat
    window.impacts = []
    window.figures = new Set()
    window.rays = []
    const path = new FireRayGeometry()
    const frame = () => s.game.loop.frame
    const near = (o,x,y,tolerance) => Math.hypot(o.x-x,o.y-y) <= tolerance
    function observeRay(visible) {
        const source = visible.find(o=>o.texture.key==='fx-fire-ray-source')
        const tip = visible.find(o=>o.texture.key==='fx-fire-ray-tip')
        if (!source || !tip) return
        const caster = combat.actors.findIndex(u=>u?.name==='yue' && u.visible && near(source,u.x,u.y-18,16))
        if (caster < 0) return
        const strips = visible.filter(o=>o.texture.key==='fx-fire-ray-segment' && o.scaleX>0 && o.scaleY>0)
        // Compare the visible cores, excluding the atlas gutters. The guest interpolates positions.
        path.update({x:source.x,y:source.y+18},{x:tip.x,y:tip.y+18},1)
        if (!path.count || strips.length!==path.count) return
        for (let i=0;i<path.count;i++) {
            const length = path.end(i)-path.start(i), center = path.start(i)+length/2
            const j = strips.findIndex(o=>near(o,source.x+center*Math.cos(path.angle),source.y+center*Math.sin(path.angle),8) &&
                Math.cos(o.rotation-path.angle)>0.98 && Math.abs(RAY_CORE*o.scaleX/o.scaleY-length)<12)
            if (j<0) return
            strips.splice(j,1)
        }
        combat.actors.forEach((target,index)=>{
            if (target.visible && target!==combat.actors[caster] && near(tip,target.x,target.y-18,16))
                rays.push({caster,index,frame:frame(),x:tip.x,y:tip.y+18})
        })
    }
    const draw = () => {
        const visible = s.children.list.filter(o => o.active && o.visible && o.alpha > 0 && o.texture)
        const shapes = visible.filter(o => /^fx-rokmora-(archer|dragon|chalice)$/.test(o.texture.key))
        // During the intentional crossfade both figures have fractional alpha.
        if (shapes.some(o => o.alpha === 1)) figures.add(shapes.map(o => o.texture.key).join('+'))
        if (combat) observeRay(visible.filter(o=>o.willRender(s.camera)))
    }
    s.events.on('postupdate',draw)
    s.events.once('shutdown',()=>s.events.off('postupdate',draw))
    const number = (target,value) => s.children.list.some(o => o.visible && o.front?.text === String(Math.round(value)) &&
        Math.abs(o.x-target.x)<=2 && Math.abs(o.y-target.y+54)<1)
    if (s.isAdventureReplica) {
        const receive = combat.receive.bind(combat)
        combat.receive = event => {
            receive(event)
            const target = combat.actors[event.index]
            if (event.action === 'impact' && target && number(target,event.value))
                impacts.push({...event,x:target.x,y:target.y,frame:frame()})
        }
        return
    }
    for (const target of s.enemyTeam.getChildren()) {
        const original = target.takeDamage
        target.takeDamage = function(...args) {
            const [,owner,type,,,source] = args
            const before = this.health
            let impact
            const record = (unit,kind,value) => {
                if (unit !== this || s.state !== 'fighting' || !(this.health < before)) return
                const kit = owner.name === 'reno' ? source === 'Attack' && type === 'cold' :
                    source === (owner.name === 'freud' ? 'Mente Afiada' : owner.abilityName)
                impact = {id:owner.id,source,kit,seq:combat?.sequence,index:combat?.actors.indexOf(this),kind,value,
                    caster:combat?.actors.indexOf(owner),frame:frame(),
                    x:this.x,y:this.y,rendered:number(this,value),at:s.combatClock.nowMs}
            }
            s.events.on('adventure-impact',record)
            try { return original.apply(this,args) }
            finally {
                s.events.off('adventure-impact',record)
                if (impact) impacts.push(impact)
            }
        }
    }
    for (const {unit} of s.party) if (unit.name === 'freud') unit.critChance = 100
}
