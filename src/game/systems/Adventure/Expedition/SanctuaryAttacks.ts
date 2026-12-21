import type { DungeonTheme } from "../Dungeon/DungeonThemeRegistry"
import { type BossAttack, royalStrikes } from "./AdventureBalance"
import type { Strike } from "./AdventureStrike"
import type { Point } from "../AdventureTypes"

type Pattern = readonly [BossAttack, ...BossAttack[]]
function pattern(ice: boolean): Pattern {
    const spell = {
        basic: false,
        attribute: "abilityPower",
        animation: "casting",
    } as const
    return [
        {
            name: ice ? "Martelo Glacial" : "Esmagamento",
            basic: true,
            shape: "cone",
            factor: 4.2,
            attribute: "attackDamage",
            approach: 110,
            radius: 160,
            duration: 840,
            animation: "attacking1",
        },
        {
            ...spell,
            name: ice ? "Galerias de Gelo" : "Raízes Rastejantes",
            shape: "strip",
            length: 480,
            arenaLimit: 246,
            charge: false,
            layout: ice ? 'grid' : 'fan',
            radius: 34,
            duration: 1080,
            factor: 3.3,
        },
        {
            ...spell,
            name: ice ? "Prisão Cristalina" : "Emaranhado",
            shape: "circles",
            centers: "targets",
            control: ice ? "freeze" : "root",
            radius: 59,
            duration: 1280,
            factor: 3.1,
        },
        {
            ...spell,
            name: ice ? "Sentença Invernal" : "Ira da Floresta",
            shape: "strip",
            length: 480,
            arenaLimit: 246,
            charge: false,
            layout: ice ? 'grid' : 'fan',
            wide: true,
            radius: 40,
            duration: 1240,
            factor: 4,
            animation: "attacking2",
        },
    ]
}
export const patterns: Record<DungeonTheme, Pattern> = {
    "dark-dungeon": royalStrikes,
    "frozen-cathedral": pattern(true),
    "forgotten-forest": pattern(false),
}

// Immutable world segments: the guest, navigator and damage resolver use the same union.
export function lanes(s: Strike, center: Point, ice: boolean, rage: boolean, cycle: number, last = false) {
    const lines: Strike[] = []
    const add = (o: Point, angle: number, length: number) => {
        const end = {
            x: o.x + Math.cos(angle) * length,
            y: o.y + Math.sin(angle) * length,
        }
        lines.push({ ...s, angle, length, origin: o, points: [end] })
    }
    if (ice) {
        const vertical = last !== !!(cycle % 2)
        for (const d of [-160, 0, 160])
            add(
                {
                    x: center.x + (vertical ? d : -252),
                    y: center.y + (vertical ? -252 : d),
                },
                vertical ? Math.PI / 2 : 0,
                504,
            )
        if (rage)
            add(
                {
                    x: center.x + (vertical ? -252 : 80),
                    y: center.y + (vertical ? 80 : -252),
                },
                vertical ? 0 : Math.PI / 2,
                504,
            )
    } else {
        const n = last ? (rage ? 6 : 4) : rage ? 3 : 2
        for (let i = 0; i < n; i++) add(s.origin, s.angle + (last ? (i * 2 * Math.PI) / n : (i - Math.floor(n / 2)) * 0.85), 290)
    }
    return lines
}
