// Installed inside the browser. Observe the actual victim, including lethal and passive hits.
module.exports = function observe() {
    window.impacts = []
    window.visuals = []
    window.states = []
    window.tornadoes = []
    window.tempest = undefined
    window.armTempest = (unit) => {
        const roll = unit.rollDestiny
        unit.rollDestiny = function (faces) {
            const moving = this.moving && this.body.velocity.length() > 0
            const trigger = !window.tempest && (this !== h || moving)
            // Supply only the die's entropy. Keep Destiny, the proc check and the hit simulation intact.
            const random = Math.random
            try {
                Math.random = () => (trigger ? 1 - 0.5 / faces : 0)
                const value = roll.call(this, faces)
                if (trigger && value === faces && s.state === "fighting") {
                    const { x, y, target, id, abilityName } = this
                    window.tempest = { x, y, id, abilityName, moving, target, angle: Math.atan2(target.y - y, target.x - x) }
                }
                return value
            } finally {
                Math.random = random
            }
        }
        unit.once("destroy", () => {
            unit.rollDestiny = roll
        })
    }
    const blades = new Set()
    s.events.on("addedtoscene", (o) => {
        if (o.texture?.key === "fx-iago-whirlwind") tornadoes.push({ sprite: o, points: [{ x: o.x, y: o.y }] })
        if (o.texture?.key === "clover-dark-cleave") blades.add(o)
        if (o.texture?.key) visuals.push({ key: o.texture.key, x: o.x, y: o.y })
    })
    for (const victim of s.enemyTeam.getChildren()) {
        const original = victim.takeDamage
        victim.takeDamage = function (...args) {
            const [, attacker, type, , , source] = args
            const { x, y, health: before } = this
            const damage = original.apply(this, args)
            if (this.health < before)
                impacts.push({ id: attacker.id, type, source, x, y, before, after: this.health, aligned: this === window.tempest?.target })
            return damage
        }
    }
    const seen = new Set()
    s.events.on("postupdate", () => {
        for (const { sprite, points } of tornadoes) {
            if (sprite.active && sprite.visible && sprite.alpha > 0) points.push({ x: sprite.x, y: sprite.y })
        }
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
