/**
 * Phase of flickering flames drawn in three phases (Fandral, GRI-69; Melisandre, GRI-74).
 *
 * Phase of frame `index` in a clip of `count` frames: a different one from the frame before, the loop's
 * wrap included. 0, 1, 2, 0, 1, 2...; a loop of 3n + 1 frames ends on 1 instead of 0, which differs from
 * both neighbours (the frame before it and the first frame of the next loop).
 */
export function flamePhaseIndex(index: number, count: number): number {
    if (count > 1 && count % 3 === 1 && index === count - 1) return 1
    return index % 3
}
