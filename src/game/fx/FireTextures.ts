/**
 * Historical CraftPix export manifest. Only the legacy FireEffect texture is still loaded.
 * The flight and impact clips now come from the FX rig via EffectVisualRegistry.
 *
 * Phaser-free: used by the Preloader, the FX classes, the offline generator
 * (`pnpm atlas:fire`) and the tests. The original frames live in `assets-src/`
 * and are never loaded by the game.
 */

/** Atlas resolution relative to the on-screen size, so rotation and sub-pixel positions keep detail. */
export const FIRE_ATLAS_OVERSAMPLE = 2

export interface FireFrameSize {
    width: number
    height: number
}

export interface FireSequence {
    /** Texture key of the atlas. */
    key: string
    /** Animation key (kept from the per-image implementation). */
    animationKey: string
    /** Atlas files, relative to `public/assets` (the Preloader path). */
    texturePath: string
    atlasPath: string
    /** Original frames, relative to the repository root. */
    sourceDir: string
    sourceFile: (index: number) => string
    /** Frames used by the animation, starting at index 0. */
    frameCount: number
    frameRate: number
    repeat: number
    /** Size of each original frame. */
    sourceSize: FireFrameSize
    /** Scale the original frames were displayed with in game. */
    displayScale: number
    /** Downscale applied to the original frames when generating the atlas. */
    textureScale: number
}

const pad2 = (index: number) => index.toString().padStart(2, "0")

function sequence(config: Omit<FireSequence, "textureScale" | "texturePath" | "atlasPath"> & { file: string }): FireSequence {
    const { file, ...rest } = config
    return {
        ...rest,
        texturePath: `particles/fire/${file}.png`,
        atlasPath: `particles/fire/${file}.json`,
        textureScale: config.displayScale * FIRE_ATLAS_OVERSAMPLE,
    }
}

export const FIRE_SEQUENCES = {
    fireball: sequence({
        key: "fx-fireball",
        animationKey: "fireball",
        file: "fireball",
        sourceDir: "assets-src/particles/fx1/flame10/png",
        sourceFile: (index) => `${pad2(index)}.png`,
        frameCount: 41,
        frameRate: 30,
        repeat: -1,
        sourceSize: { width: 1666, height: 1070 },
        displayScale: 0.075,
    }),
    fireHit: sequence({
        key: "fx-firehit",
        animationKey: "fire-hit",
        file: "firehit",
        sourceDir: "assets-src/particles/fx1/flame8/png",
        sourceFile: (index) => `png_${pad2(index)}.png`,
        frameCount: 23,
        frameRate: 45,
        repeat: 0,
        sourceSize: { width: 930, height: 934 },
        displayScale: 0.15,
    }),
    torch: sequence({
        key: "fx-torch",
        animationKey: "fire-burning",
        file: "torch",
        sourceDir: "assets-src/particles/fx1/flame4/png",
        sourceFile: (index) => `${pad2(index)}.png`,
        frameCount: 53,
        frameRate: 30,
        repeat: -1,
        sourceSize: { width: 339, height: 404 },
        displayScale: 0.15,
    }),
} as const satisfies Record<string, FireSequence>

export type FireSequenceName = keyof typeof FIRE_SEQUENCES

export const FIRE_SEQUENCE_LIST: readonly FireSequence[] = Object.values(FIRE_SEQUENCES)

/** Frame name inside the atlas, e.g. `fireball_07`. */
export function fireFrameName(sequence: FireSequence, index: number): string {
    return `${sequence.animationKey}_${pad2(index)}`
}

export function fireFrameNames(sequence: FireSequence): string[] {
    return Array.from({ length: sequence.frameCount }, (_, index) => fireFrameName(sequence, index))
}

export function fireFirstFrame(sequence: FireSequence): string {
    return fireFrameName(sequence, 0)
}

/** Untrimmed frame size inside the atlas (every frame of a sequence shares it). */
export function fireGeneratedSize(sequence: FireSequence): FireFrameSize {
    return {
        width: Math.max(1, Math.round(sequence.sourceSize.width * sequence.textureScale)),
        height: Math.max(1, Math.round(sequence.sourceSize.height * sequence.textureScale)),
    }
}

/**
 * Sprite scale that reproduces, with the downscaled atlas, the apparent size the
 * original frames had at `displayScale`. Computed per axis from the generated size,
 * so rounding never changes the aspect ratio on screen.
 */
export function fireSpriteScale(sequence: FireSequence, displayScale: number = sequence.displayScale): { x: number; y: number } {
    const generated = fireGeneratedSize(sequence)
    return {
        x: (displayScale * sequence.sourceSize.width) / generated.width,
        y: (displayScale * sequence.sourceSize.height) / generated.height,
    }
}
