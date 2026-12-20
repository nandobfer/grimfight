// Installed inside the browser. Observe the actual victim, including lethal and passive hits.
module.exports = function observe() {
    window.impacts = []
    window.visuals = []
    window.states = []
    const blades = new Set()
    s.events.on("addedtoscene", (o) => {
        if (o.texture?.key === "clover-dark-cleave") blades.add(o)
        if (o.texture?.key) visuals.push({ key: o.texture.key, x: o.x, y: o.y })
    })
    for (const victim of s.enemyTeam.getChildren()) {
        const original = victim.takeDamage
        victim.takeDamage = function (...args) {
            const [, attacker, type, , , source] = args
            const { x, y, health: before } = this
            const damage = original.apply(this, args)
            if (this.health < before) impacts.push({ id: attacker.id, type, source, x, y, before, after: this.health })
            return damage
        }
    }
    const seen = new Set()
    s.events.on("postupdate", () => {
        // A guest may first see a projectile already in flight between snapshots.
        for (const blade of blades) {
            if (!blade.active) blades.delete(blade)
            else visuals.push({ key: blade.texture.key, x: blade.x, y: blade.y })
        }
        for (const victim of s.enemyTeam.getChildren()) {
            for (const effect of victim.statusEffects) {
                if (seen.has(effect)) continue
                seen.add(effect)
                states.push({ victim, effect, x: victim.x, y: victim.y, frozen: victim.frozen })
            }
        }
    })
}
