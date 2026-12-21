import { expect, it } from 'vitest'
import { bossPlan, validBossPlan } from '../../src/game/systems/Adventure/Expedition/AdventureBossPlan'
import { bossEntry } from '../../src/game/systems/Adventure/Expedition/AdventureBossCatalog'
import { dungeons } from '../../src/game/systems/Adventure/Dungeon/DungeonThemeRegistry'

for (const theme of ['infernal-throne','necropolis'] as const) {
    it(`${theme}: chefe original com golpes temáticos e sucessão sem repetição`, () => {
        const seed = theme === 'infernal-throne' ? 415 : 20
        {
            const floor = {theme, seed, size:'small', floor:1} as const
            const plan=bossPlan(floor)
            expect(plan.monster).toBe(dungeons[theme].boss)
            expect(plan.attacks.every(id=>bossEntry(id).theme===theme)).toBe(true)
            expect(validBossPlan(floor,plan)).toBe(true)
            expect(bossPlan({...floor,floor:2},plan.monster).monster).not.toBe(plan.monster)
        }
    })
}
