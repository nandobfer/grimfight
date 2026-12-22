import type { Creature } from '../../creature/Creature'
import { hit, type Point, type Strike } from './StrikeGeometry'
import { unoccupied } from './EnemyGuards'

// Protection belongs to this warning, including on a promoted boss with a native shield.
export class StrikePreparation {
    private absorb = (amount: number) => {
        this.strike.aegis = Math.max(0, (this.strike.aegis ?? 0) - amount)
    }
    private dispose?: () => void

    constructor(private owner: Creature, private strike: Strike) {
        if (strike.preparation !== 'aegis') return
        const before = owner.shield
        if (strike.aegis === undefined) {
            owner.gainShield(owner.maxHealth * .045)
            strike.aegis = Math.max(0, owner.shield - before)
        } else strike.aegis = Math.max(0, Math.min(before, strike.aegis))
        owner.on('shield-absorbed', this.absorb)
        const end = () => this.finish()
        owner.on('frozen', end).on('died', end).on('destroy', end)
        this.dispose = () => {
            owner.off('shield-absorbed', this.absorb).off('frozen', end).off('died', end).off('destroy', end)
            const left = strike.aegis ?? 0
            strike.aegis = 0
            if (left > 0 && owner.active) owner.loseShield(left)
        }
    }

    finish() {
        const release = this.dispose
        this.dispose = undefined
        release?.()
    }

    // Small swept steps leave normal input and steering active. No forced movement on impact.
    tick(delta: number, targets: readonly Creature[], clear: (u: Creature, p: Point) => boolean) {
        const s = this.strike
        if (s.preparation !== 'gravity') return
        const ms = Math.min(delta, s.remaining - s.duration * .3)
        if (ms <= 0) return
        for (const u of new Set(targets)) {
            if (!u.active || u.health <= 0 || u.moveLocked || u.frozen || u.rooted || u.isInvulnerable || !hit(s,u)) continue
            const dx = s.origin.x-u.x, dy = s.origin.y-u.y, distance = Math.hypot(dx,dy)
            let left = Math.min(distance, Math.min(52, u.speed*.25)*ms/1000)
            while (left > 0) {
                const step = Math.min(left, 3)
                const p = { x:u.x + dx*step/distance, y:u.y + dy*step/distance }
                if (!clear(u,p) || !unoccupied(this.owner,u,p)) break
                // Arcade reset synchronises the body but clears the player's velocity.
                const { x, y } = u.body.velocity
                u.teleportTo(p.x,p.y)
                u.setVelocity(x,y)
                left -= step
            }
        }
    }
}
