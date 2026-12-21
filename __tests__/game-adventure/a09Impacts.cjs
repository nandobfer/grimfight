// Match the rendered damage number to the exact reliable event on each client.
module.exports = function observe() {
    const combat = s.replication?.combat
    window.impacts = []
    window.figures = new Set()
    window.rays = []
    const draw = () => {
        const visible = s.children.list.filter(o => o.active && o.visible && o.alpha > 0 && o.texture)
        const shapes = visible.filter(o => /^fx-rokmora-(archer|dragon|chalice)$/.test(o.texture.key))
        // During the intentional crossfade both figures have fractional alpha.
        if (shapes.some(o => o.alpha === 1)) figures.add(shapes.map(o => o.texture.key).join('+'))
        for (const o of visible) if (o.texture.key === 'fx-fire-ray-tip') rays.push([o.x,o.y])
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
                impacts.push({...event,x:target.x,y:target.y})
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
