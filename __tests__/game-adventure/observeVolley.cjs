// Run in the page. Track only arrows created synchronously by this specific cast.
module.exports = function observeVolley() {
    const cast = h.castAbility.bind(h)
    h.castAbility = () => {
        h.castAbility = cast
        const target = h.target
        const previous = new Set(s.projectiles.getChildren())
        const result = cast()
        const arrows = s.projectiles.getChildren().filter(q => q.owner === h && q.sprite === "fx-arrow" && !previous.has(q))
        if (arrows.length < 2) throw Error("Rajada ausente")
        window.volley = arrows
        for (const arrow of arrows) {
            const hit = arrow.onHit.bind(arrow)
            arrow.onHit = victim => {
                if (victim !== target) return hit(victim)
                const before = victim.health, { x, y } = victim
                const visible = new Set(s.children.list.filter(o => o.front && o.visible))
                const damage = victim.takeDamage
                let ability = false
                victim.takeDamage = function (...args) {
                    ability = args[1] === h && args[5] === "Volley of arrows"
                    return damage.apply(this, args)
                }
                try {
                    hit(victim)
                } finally {
                    victim.takeDamage = damage
                }
                const loss = before - victim.health
                const drawn = o => o.visible && o.alpha > 0 && o.scaleX > 0 && o.scaleY > 0
                const number = s.children.list.find(o => o.front && !visible.has(o) && drawn(o) &&
                    Math.abs(o.x - x) <= 2 && o.y === y - 54 &&
                    [o.front, o.back].every(layer => drawn(layer) && layer.text === String(Math.round(loss))))
                if (ability && loss > 0 && number) window.volleyHit = { target: victim.id, loss, text: number.front.text }
            }
        }
        return result
    }
    h.mana = h.maxMana
}
