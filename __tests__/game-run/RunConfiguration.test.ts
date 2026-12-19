import {expect, it} from 'vitest'
import {readConfiguration} from '../../src/game/systems/Run/RunConfiguration'
import {initialAppearance} from '../../src/game/systems/Arena/ArenaThemeRegistry'

const valid = {mode:'infinite-tower', arenaSizeId:'rectangular', appearance:{theme:'dragons-lair', seed:0}}

it('upgrades missing and malformed settings without discarding independent choices', () => {
    for (const input of [null, undefined, 0, {}, {appearance:null}]) {
        expect(readConfiguration(input).value).toEqual({mode:valid.mode, arenaSizeId:'classic',appearance:initialAppearance})
    }
    expect(readConfiguration({...valid,mode:'adventure'})).toEqual({changed:true,value:valid})
    expect(readConfiguration({...valid,arenaSizeId:'9x8'}).value).toEqual({...valid,arenaSizeId:'classic'})
    expect(readConfiguration({...valid,appearance:{theme:'?',seed:0}}).value.appearance).toEqual({...initialAppearance,seed:0})
    expect(readConfiguration(valid)).toEqual({changed:false,value:valid})
})

it.each([NaN,Infinity,-1,2**32,'1',0.5,null])('repairs invalid visual seed %s once',seed => {
    const result = readConfiguration({...valid,appearance:{...valid.appearance,seed}})
    expect(result.changed).toBe(true)
    expect(result.value.appearance).toEqual({...valid.appearance,seed:initialAppearance.seed})
    expect(readConfiguration(result.value).changed).toBe(false)
})
