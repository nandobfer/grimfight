/**
 * Single frame pacing policy for every Phaser game in the app (GRI-23).
 *
 * Rendering follows the display through requestAnimationFrame: there is no
 * frame limiter. Phaser's `fps.limit` skips callbacks whose accumulated delta
 * is below the limit, so a limit equal to (or near) the refresh rate drops
 * alternate frames. `target` is NOT a cap: Phaser only uses it to seed the
 * smoothing history and to clamp the delta for a few frames after focus
 * returns, which keeps the simulation from jumping forward.
 *
 * Any future graphics preset must take its loop settings from here.
 *
 * Phaser-free so the contract can be unit tested in Node.
 */

export interface FramePacingConfig {
    /** Reference rate for delta smoothing and the post-focus clamp; never a cap. */
    target: number
    /** Averages the delta over recent frames to absorb jitter. */
    smoothStep: boolean
    /** 0 = no limiter (requestAnimationFrame cadence). */
    limit: number
    /** Keep requestAnimationFrame; setTimeout cannot sync with the display. */
    forceSetTimeOut: boolean
}

export const gameFramePacing: Readonly<FramePacingConfig> = Object.freeze({
    target: 60,
    smoothStep: true,
    limit: 0,
    forceSetTimeOut: false,
})

/** Fresh copy for a Phaser `GameConfig.fps` (Phaser mutates nothing, but configs must not share objects). */
export function gameFpsConfig(): FramePacingConfig {
    return { ...gameFramePacing }
}

/** Common display refresh rates the measured cadence snaps to. */
export const COMMON_REFRESH_RATES: readonly number[] = Object.freeze([60, 75, 90, 100, 120, 144, 165, 180, 240])

/** Physics rate used until a stable display rate is known. */
export const DEFAULT_PHYSICS_HZ = 60

/** Relative distance to a common rate accepted as a match (otherwise the rounded measured rate is used). */
export const REFRESH_RATE_SNAP_TOLERANCE = 0.06

/** Frames kept to estimate the refresh rate (median of the window). */
export const REFRESH_RATE_WINDOW = 90

/** Frames ignored after a reset (pause, hidden tab, return to the tab). */
export const REFRESH_RATE_WARMUP_FRAMES = 30

/** Consecutive full windows that must agree on a new rate before it replaces the current one. */
export const REFRESH_RATE_CONFIRMATIONS = 2

/** Shortest and longest frame intervals (ms) considered a real display frame. */
export const MIN_FRAME_INTERVAL_MS = 1000 / 360
export const MAX_FRAME_INTERVAL_MS = 1000 / 30

/** Lowest and highest physics rates the controller may apply. */
export const MIN_PHYSICS_HZ = 30
export const MAX_PHYSICS_HZ = 240

/** A frame counts as dropped when it takes longer than this multiple of the frame budget. */
export const DROPPED_FRAME_BUDGET_RATIO = 1.5

/** Frame budget in milliseconds for a refresh rate. */
export function frameBudgetMs(hz: number): number {
    return 1000 / hz
}

/** Frame interval (ms) above which a frame counts as dropped for a refresh rate. */
export function droppedFrameThresholdMs(hz: number): number {
    return frameBudgetMs(hz) * DROPPED_FRAME_BUDGET_RATIO
}
