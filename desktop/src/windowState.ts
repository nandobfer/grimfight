import { existsSync, readFileSync } from "node:fs"
import { writeAtomic } from "./atomicFile.ts"

export type Bounds = { x: number; y: number; width: number; height: number }
export type WindowState = { fullscreen: boolean; maximized: boolean; bounds?: Bounds }

export const DEFAULT_SIZE = { width: 1280, height: 800 }
export const MINIMUM_SIZE = { width: 800, height: 600 }
/** Largest layout the game is drawn for: bigger windows enlarge it instead of leaving it tiny in the middle. */
const FULL_LAYOUT = { width: 1920, height: 1080 }
/** Part of the title bar that must stay on a screen for the window to be reachable. */
const REACHABLE = 100

/** Page zoom for a window of this size, in system units (a scaled 4K screen already counts as smaller). */
export const pageZoom = (width: number, height: number) => Math.max(1, Math.min(width / FULL_LAYOUT.width, height / FULL_LAYOUT.height))

/** Saved placement, if it still makes sense on the connected screens. First launch: full screen. */
export function parseWindowState(data: unknown, screens: readonly Bounds[]): WindowState {
    const { fullscreen, maximized, bounds } = (data ?? {}) as Partial<WindowState>
    const valid = bounds && [bounds.x, bounds.y, bounds.width, bounds.height].every(Number.isInteger)
    const reachable =
        valid &&
        screens.some(
            (s) =>
                bounds.x + bounds.width >= s.x + REACHABLE &&
                bounds.x <= s.x + s.width - REACHABLE &&
                bounds.y >= s.y - 10 &&
                bounds.y <= s.y + s.height - REACHABLE,
        )
    return {
        fullscreen: typeof fullscreen === "boolean" ? fullscreen : true,
        maximized: maximized === true,
        bounds: reachable
            ? { x: bounds.x, y: bounds.y, width: Math.max(bounds.width, MINIMUM_SIZE.width), height: Math.max(bounds.height, MINIMUM_SIZE.height) }
            : undefined,
    }
}

export function readWindowState(path: string, screens: readonly Bounds[]): WindowState {
    try {
        return parseWindowState(existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : undefined, screens)
    } catch {
        return parseWindowState(undefined, screens)
    }
}

export const writeWindowState = (path: string, state: WindowState) => writeAtomic(path, JSON.stringify(state))
