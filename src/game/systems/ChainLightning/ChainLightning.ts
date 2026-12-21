import type { Creature } from "../../creature/Creature"
import { ChainLightningFx } from "../../fx/ChainLightningFx"
import { chainDamage, orderChainTargets } from "./ChainLightningRules"

interface ChainConfig {
    visual?: "rodolfo"
    source: string
    damage: number
    limit: number
    ratio: number
}

export class ChainLightning {
    /** A lethal basic attack can leave only the original impact position. */
    static strike(caster: Creature, primary: Creature, config: ChainConfig, origin = { x: primary.x, y: primary.y }) {
        const scene = caster.scene
        if (!caster.active || scene.state !== "fighting" || config.limit <= 0) return
        const targets = primary.active && primary.canBeTargeted ? [primary] : []
        const candidates = [...new Set(caster.getEnemyTeam().getChildren(true, true))]
            .filter((enemy) => enemy !== primary && enemy.active && enemy.canBeTargeted && caster.control?.local?.(enemy)!==false)
            .map((target) => ({ target, x: target.x, y: target.y }))
        targets.push(...orderChainTargets(targets[0] ?? origin, candidates, config.limit - targets.length,caster.control?.clearLine.bind(caster.control)))
        if (!targets.length) return

        // A damage reaction may move another unit or end the fight synchronously.
        const start = caster.control && targets[0] !== primary ? origin : { x: caster.x, y: caster.y }
        const points = targets.map(({ x, y }) => ({ x, y }))
        const contacts = []
        const follow = config.visual === "rodolfo" ? [caster] : undefined
        for (const [index, target] of targets.entries()) {
            if (scene.state !== "fighting") return
            if (!target.active) continue
            const { value, crit } = caster.calculateDamage(chainDamage(config.damage, index, config.ratio))
            contacts.push(points[index])
            follow?.push(target)
            target.takeDamage(value, caster, "lightning", crit, true, config.source)
        }
        if (scene.state !== "fighting" || !contacts.length) return
        if (follow) new ChainLightningFx(scene, start, contacts, { follow })
        else new ChainLightningFx(scene, start, contacts)
    }
}
