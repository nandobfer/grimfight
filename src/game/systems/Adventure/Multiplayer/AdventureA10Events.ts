import type { Creature } from "../../../creature/Creature"
import type { Game } from "../../../scenes/Game"
import { DranhoArcaneChannelFx } from "../../../fx/DranhoArcaneChannelFx"
import { SilviaChainsFx } from "../../../fx/SilviaChainsFx"
import type { Dranho } from "../../../creature/classes/Dranho"
import type { Silvia } from "../../../creature/classes/Silvia"
import type { Point } from "../AdventureTypes"

type Minion = {
    id: string
    owner: number
    target: number
    name: string
    texture: string
    frame: string
    x: number
    y: number
    scale: number
    alpha: number
    depth: number
    hp: number
    max: number
    mana: number
}
type Beam = { owner: number; target: number; sources: number[] }
type Strand = { start: Point; lateralOffset: number; progress: number }
type Chain = { id: string; depth: number; left: Strand; right: Strand; end: Point; pull?: number }
type Effects = { minions: Minion[]; beams: Beam[]; chains: Chain[] }

/** Only presentation objects live on the peer. No secondary combat groups or physics. */
export class AdventureA10Events {
    readonly minions = new Map<string, { unit: Minion; sprite: Phaser.GameObjects.Sprite; bar: Phaser.GameObjects.Rectangle }>()
    private beams = new Map<number, { fx: DranhoArcaneChannelFx; sources: Creature[] }>()
    private chains = new Map<string, { fx: SilviaChainsFx; strands: Strand[] }>()
    constructor(
        private game: Game,
        private actors: Creature[],
    ) {}
    capture(): Effects {
        const minions: Minion[] = [],
            beams: Beam[] = [],
            chains: Chain[] = []
        for (const u of this.game.playerTeam.minions.getChildren(false, true)) {
            if (!u.master || !u.visible) continue
            minions.push({
                id: u.id,
                name: u.name,
                owner: this.actors.indexOf(u.master),
                target: u.target ? this.actors.indexOf(u.target) : -1,
                texture: u.texture.key,
                frame: u.frame.name,
                x: u.x,
                y: u.y,
                scale: u.scale,
                alpha: u.alpha,
                depth: u.depth,
                hp: u.health,
                max: u.maxHealth,
                mana: u.mana,
            })
        }
        this.actors.forEach((u, owner) => {
            if (u.name === "dranho" && (u as Dranho).channel.target && u.target) {
                const sources = this.game.playerTeam
                    .getChildren(false, true)
                    .filter((a) => a !== u && u.control?.local?.(a))
                    .map((a) => this.actors.indexOf(a))
                beams.push({ owner, target: this.actors.indexOf(u.target), sources })
            }
            if (u.name === "silvia") for (const chain of (u as Silvia).visualChains()) chains.push({ ...chain, id: `${owner}:${chain.id}` })
        })
        return { minions, beams, chains }
    }
    apply(state: Effects) {
        if (!state || !Array.isArray(state.minions) || !Array.isArray(state.beams) || !Array.isArray(state.chains)) return
        const live = new Set<string>()
        for (const m of state.minions) {
            if (
                !m ||
                !/^summon:\d+$/.test(m.id) ||
                !this.actors[m.owner] ||
                ![m.x, m.y, m.scale, m.alpha, m.depth, m.hp, m.max, m.mana].every(Number.isFinite) ||
                m.max <= 0 ||
                !this.game.textures.exists(m.texture) ||
                !this.game.textures.get(m.texture).has(m.frame)
            )
                continue
            const entry = this.minions.get(m.id) ?? {
                sprite: this.game.add.sprite(m.x, m.y, m.texture, m.frame),
                bar: this.game.add.rectangle(0, 0, 32, 3, 0x56d082).setOrigin(0, 0),
                unit: m,
            }
            entry.unit = m
            entry.sprite.setPosition(m.x, m.y).setFrame(m.frame).setScale(m.scale).setDepth(m.depth).setAlpha(m.alpha)
            if (m.name !== "chichi") entry.sprite.setTint(0x6645aa)
            entry.bar
                .setPosition(m.x - 16, m.y - 46 * m.scale)
                .setScale(Math.min(1, Math.max(0, m.hp / m.max)), 1)
                .setDepth(m.depth + 10000)
            this.minions.set(m.id, entry)
            live.add(m.id)
        }
        for (const [id, m] of this.minions)
            if (!live.has(id)) {
                m.sprite.destroy()
                m.bar.destroy()
                this.minions.delete(id)
            }
        for (const [owner, b] of this.beams)
            if (!state.beams.some((v) => v?.owner === owner && this.actors[v.target] === b.fx.target)) {
                b.fx.destroy()
                this.beams.delete(owner)
            }
        for (const b of state.beams) {
            if (!b || !Array.isArray(b.sources)) continue
            const caster = this.actors[b.owner],
                target = this.actors[b.target]
            if (caster?.name !== "dranho" || !target) continue
            let entry = this.beams.get(b.owner)
            if (!entry || entry.fx.released) {
                const sources: Creature[] = []
                entry = {
                    sources,
                    fx: new DranhoArcaneChannelFx(
                        caster,
                        target,
                        (n) => sources.slice(0, n),
                        () => {},
                        true,
                    ),
                }
                this.beams.set(b.owner, entry)
            }
            entry.sources.splice(0, entry.sources.length, ...b.sources.map((i) => this.actors[i]).filter(Boolean))
            entry.fx.time = this.game.combatClock.nowMs
        }
        for (const [id, c] of this.chains)
            if (!state.chains.some((v) => v?.id === id)) {
                c.fx.destroy()
                this.chains.delete(id)
            }
        for (const c of state.chains) {
            if (
                !c?.left?.start ||
                !c.right?.start ||
                !c.end ||
                ![
                    c.depth,
                    c.end.x,
                    c.end.y,
                    c.pull ?? 0,
                    ...[c.left, c.right].flatMap((v) => [v.start.x, v.start.y, v.progress, v.lateralOffset]),
                ].every(Number.isFinite)
            )
                continue
            const strands = [c.left, c.right]
            const entry = this.chains.get(c.id) ?? { strands, fx: new SilviaChainsFx(this.game, c.depth, strands, c.end) }
            this.chains.set(c.id, entry)
            strands.forEach((v, i) => Object.assign(entry.strands[i], v))
            if (c.pull === undefined) entry.fx.flight(c.end)
            else entry.fx.pull(c.left.start, c.right.start, c.end, c.pull)
        }
    }
    dispose() {
        this.apply({ minions: [], beams: [], chains: [] })
    }
}
