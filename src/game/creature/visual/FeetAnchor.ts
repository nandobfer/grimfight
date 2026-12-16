/**
 * Visual anchoring of a scale change on the feet line (GRI-38). Pure (no Phaser).
 *
 * A creature sprite scales around its origin, which sits above the feet of a rig atlas, so growing
 * the sprite would push its feet below the ground. While the scale differs from the one the change
 * started at, the origin moves so that the feet row stays on the same screen line. The Arcade body
 * is placed from the origin (`y + scale * (offset - displayOrigin)`), so its offset moves by the same
 * amount: the body, the hitbox and the creature position stay exactly where they would be without
 * the anchoring.
 */

export interface FeetAnchorInput {
    /** Ground row of the frame (atlas `meta.feet.y`), in frame pixels. */
    feetRow: number
    frameHeight: number
    /** Origin and body offset at rest (before the scale change). */
    restOriginY: number
    restBodyOffsetY: number
    /** Scale when the change started (the feet line is kept where it was at this scale). */
    fromScale: number
    scale: number
}

export interface FeetAnchor {
    originY: number
    bodyOffsetY: number
}

export function feetAnchor({ feetRow, frameHeight, restOriginY, restBodyOffsetY, fromScale, scale }: FeetAnchorInput): FeetAnchor {
    const restOrigin = restOriginY * frameHeight
    if (!(scale > 0) || !(fromScale > 0) || !(frameHeight > 0) || scale === fromScale) return { originY: restOriginY, bodyOffsetY: restBodyOffsetY }
    // Feet on screen: y + scale * (feetRow - origin) must equal y + fromScale * (feetRow - restOrigin).
    const origin = feetRow - (fromScale * (feetRow - restOrigin)) / scale
    return { originY: origin / frameHeight, bodyOffsetY: restBodyOffsetY + origin - restOrigin }
}

/** Screen offset of the feet row from the creature position, for a given origin and scale. */
export function feetLineOffset(feetRow: number, originY: number, frameHeight: number, scale: number): number {
    return scale * (feetRow - originY * frameHeight)
}

/** Screen offset of the body top from the creature position (Arcade places the body from the origin). */
export function bodyTopOffset(bodyOffsetY: number, originY: number, frameHeight: number, scale: number): number {
    return scale * (bodyOffsetY - originY * frameHeight)
}
