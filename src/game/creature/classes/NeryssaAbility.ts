export const tide = { speed: 900, acceleration: 0.1, minimumMs: 120, margin: 48, push: 16, damage: 1, shield: 0.8 }

export function lifeTideImpactCount(ap: number, base: number) {
    if (!(base > 0) || !Number.isFinite(ap / base)) return 3
    const steps = Math.max(0, (ap / base - 1) * 2)
    return 3 + 2 * Math.floor(steps + Number.EPSILON * Math.max(4, steps))
}

export function lifeTidePower(ap: number, offensive: boolean, multiplier = 1) {
    return ap * multiplier * (offensive ? tide.damage : tide.shield)
}
