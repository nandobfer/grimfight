import type { Game } from "../../scenes/Game"
import { CharacterRegistry } from "../../creature/CharacterRegistry"
import type { Neryssa } from "../../creature/classes/Neryssa"
import { MonsterRegistry } from "../../creature/monsters/MonsterRegistry"
import { lifeTideImpactCount } from "../../creature/classes/NeryssaAbility"
import { ItemRegistry } from "../Items/ItemRegistry"
import type { Creature } from "../../creature/Creature"

export const tideGroups = {
    Base: ["maximus"],
    Druidas: ["helyna", "rokmora", "fandral"],
    "Druidas + Rod": ["helyna", "rokmora", "fandral"],
    Winter: ["jacrost"],
    Chefe: [],
    Sorcerer: ["jadis"],
    "AP elevado": [],
}
export type TideGroup = keyof typeof tideGroups

export class NeryssaScenario {
    constructor(
        private scene: Game,
        private group: TideGroup,
        private bonus: number,
    ) {}
    play(group = this.group, bonus = this.bonus) {
        this.group = group
        this.bonus = bonus
        const s = this.scene
        s.clearFloor()
        s.playerTeam.clear(true, true)
        Phaser.Math.RND.sow(["tide-demo"])
        const team = ["neryssa", ...tideGroups[group]].map((name, i) => {
            const hero = CharacterRegistry.create(name, s, `tide-${i}`, 384 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 68, 460)
            s.playerTeam.add(hero)
            return hero
        })
        const u = team[0] as Neryssa
        if (group === "Druidas + Rod") u.equipItem(ItemRegistry.create("rod", s))
        const boss = group === "Chefe" || group === "AP elevado"
        const enemies = Array.from({ length: boss ? 1 : 3 }, () => {
            const v = MonsterRegistry.create(boss ? "skeleton_king" : "skeleton", s)
            s.enemyTeam.add(v)
            return v
        })
        s.startRound()
        enemies.forEach((v, i) => {
            v.teleportTo(384 + i * 70, 300 - i * 30)
            v.maxHealth = 100000
            v.health = v.maxHealth * (0.8 - 0.2 * i)
            v.update = () => v.updateCharUi()
        })
        if (team[1]) team[1].health *= 0.35
        if (group === "AP elevado") {
            u.addStatValue("abilityPower", u.baseAbilityPower * (1 + bonus / 100) - u.abilityPower)
            u.manaPerSecond = u.maxMana
        }
        const history: string[] = []
        const stats = s.add
            .text(16, 85, "", { fontSize: "14px", backgroundColor: "#072440", padding: { x: 6, y: 4 } })
            .setDepth(15000)
        const show = () => {
            const ap = u.abilityPower,
                base = u.baseAbilityPower
            stats.setText([
                `AP ${base} → ${ap.toFixed(1)} (+${Math.round((ap / base - 1) * 100)}%)`,
                `${lifeTideImpactCount(ap, base)} impactos · ${u.currents.size} correntes`,
                ...history,
            ])
        }
        const hit = (_: Neryssa, id: number, v: Creature) => {
            const current = [...u.currents].find((c) => c.state.id === id)
            history.push(`#${id} · ${current?.state.done}/${current?.state.total} → ${v.name}`)
            if (history.length > 6) history.shift()
        }
        show()
        s.events.on("tide-impact", hit)
        s.events.on("tide-count", show)
        s.onRoundDispose(() => {
            s.events.off("tide-impact", hit)
            s.events.off("tide-count", show)
            stats.destroy()
        })
    }
}
