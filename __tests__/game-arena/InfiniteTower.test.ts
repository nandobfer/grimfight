import {expect, it} from 'vitest'
import {towerArena,readConfiguration} from '../../src/game/systems/Run/RunConfiguration'
import {arenas} from '../../src/game/systems/Arena/ArenaPresets'
import {ArenaGeometry} from '../../src/game/systems/Arena/ArenaGeometry'
import {themes} from '../../src/game/systems/Arena/ArenaThemeRegistry'
import {compose} from '../../src/game/systems/Arena/ArenaComposition'
import {calculateMaxCharactersInBoard} from '../../src/game/creature/character/boardLimit'

for (const preset of arenas) {
    it.each(themes)(`${preset.id} / $id keeps the grid and only replaces debug ally policy`, theme => {
        const appearance = {theme:theme.id,seed:0xffffffff}
        const config = readConfiguration({mode:'infinite-tower',arenaSizeId:preset.id,appearance}).value
        const arena = new ArenaGeometry(towerArena(config))
        expect(compose(arena,config.appearance)).toEqual(compose(new ArenaGeometry(preset),appearance))
        expect(arena.grid).toEqual(new ArenaGeometry(preset).grid)
        const capacity = arena.definition.capacity
        expect(capacity.enemies).toBe({classic:7,expanded:9,rectangular:12}[preset.id])
        expect([0,1,2,5,7,50].map(level=>calculateMaxCharactersInBoard(level,capacity))).toEqual([1,4,5,8,10,10])
        if (preset.id!=='classic') expect(calculateMaxCharactersInBoard(1,preset.capacity)).toBe(preset.id==='expanded'?12:15)
    })
}
