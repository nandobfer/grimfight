import { describe, expect, it } from 'vitest'
import { ArenaGeometry } from '../../src/game/systems/Arena/ArenaGeometry'
import { arenas } from '../../src/game/systems/Arena/ArenaPresets'
import { preparationLayout } from '../../src/game/systems/Arena/ArenaPreparationLayout'
import { highlightGeometry, offerHighlight } from '../../src/game/ui/Preparation/StoreOfferHighlight'

describe('store offer highlight', () => {
    const copy = { name: 'vania', level: 1 }
    const upgraded = { ...copy, level: 2 }
    it('checks both groups by name independently of level', () => {
        expect(offerHighlight('frank', false, false, [copy], [upgraded])).toBe('none')
        expect(offerHighlight(copy.name, false, false, [copy], [])).toBe('owned')
        expect(offerHighlight(copy.name, false, false, [], [upgraded])).toBe('owned')
    })
    it.each([0, 1, 2])('uses the merge verdict with %i copies deployed and suppresses sold offers', count => {
        const copies = [copy, copy], field = copies.slice(0, count), reserve = copies.slice(count)
        expect(offerHighlight(copy.name, false, true, field, reserve)).toBe('merge')
        expect(offerHighlight(copy.name, false, false, field, reserve)).toBe('owned')
        expect(offerHighlight(copy.name, true, true, field, reserve)).toBe('none')
        expect(offerHighlight(copy.name, true, false, field, reserve)).toBe('none')
    })
    it.each(arenas)('keeps the glow above labels and inside each place on $name', preset => {
        for (const [w,h] of [[1920,1080],[1280,720],[360,800],[390,844],[844,390],[800,360],[640,200],[640,140]]) {
            for (const rect of preparationLayout(w,h,new ArenaGeometry(preset)).offers) {
                const geometry = highlightGeometry(rect)
                for (const value of Object.values(geometry)) {
                    expect(Number.isFinite(value)).toBe(true)
                    expect(value).toBeGreaterThan(0)
                }
                expect(geometry.width + 4).toBeLessThan(rect.w)
                expect(rect.foot - geometry.height).toBeGreaterThanOrEqual(rect.y)
                expect(geometry.ringHeight + 2).toBeLessThan(geometry.height)
            }
        }
    })
})
