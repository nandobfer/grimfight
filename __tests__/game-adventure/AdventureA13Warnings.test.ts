import { expect, it, vi } from 'vitest'
import { lanes, solarStrikes } from '../../src/game/systems/MonsterAttacks/MonsterAttackPatterns'
import { drawStrike } from '../../src/game/systems/MonsterAttacks/StrikeWarning'
import { hit, type Strike } from '../../src/game/systems/MonsterAttacks/StrikeGeometry'

it.each([0, 1])('Juízo da Luz: núcleos simultâneos, paralelos e recortados na orientação %i', cycle => {
    const origin = { x: 512, y: 512 }
    const attack = solarStrikes[2]
    const strike: Strike = { ...attack, kind: 2, angle: 0, origin, points: [origin], length: 0, remaining: attack.duration }
    const lines = strike.lanes = lanes(strike, origin, true, true, cycle)
    expect(new Set(lines.map(line => line.angle)).size).toBe(1)
    const mid = lines[1]
    // One occluded lane. Keep the first half of its axis visible.
    const offset = (along: number, across: number) => ({
        x: mid.origin.x + (cycle ? across : along), y: mid.origin.y + (cycle ? along : across),
    })
    const half = mid.length / 2
    mid.regions = [[offset(0,-1), offset(half,-1), offset(half,1), offset(0,1)]]
    if (cycle) mid.regions[0].reverse()
    const cores: number[][] = []
    let width = 0
    const graphics = {
        lineStyle(w: number) { width = w; return this },
        moveTo(x: number,y: number) { if (width === 5) cores.push([x,y]); return this },
        lineTo(x: number,y: number) { if (width === 5) cores.at(-1)!.push(x,y); return this },
        beginPath() { return this }, closePath() { return this }, fillStyle() { return this },
        fillPath() { return this }, strokePath() { return this },
    }
    const random = vi.spyOn(Math,'random')
    try {
        drawStrike(graphics as unknown as Phaser.GameObjects.Graphics,strike)
        expect(random).not.toHaveBeenCalled()
    } finally { random.mockRestore() }
    expect(cores).toHaveLength(lines.length)
    for (const [i,line] of lines.entries()) {
        const end = line === mid ? origin : line.points[0]
        expect(cores[i].slice(0,2)).toEqual([line.origin.x,line.origin.y])
        expect(cores[i][2]).toBeCloseTo(end.x)
        expect(cores[i][3]).toBeCloseTo(end.y)
    }
    expect(hit(strike,offset(half-1,0))).toBe(true)
    expect(hit(strike,offset(half+1,0))).toBe(false)
})
