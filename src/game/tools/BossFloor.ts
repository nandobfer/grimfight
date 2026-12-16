/** Every multiple of this interval is a boss floor. */
export const ENCOUNTER_BOSS_FLOOR_INTERVAL = 10

export function isBossFloor(floor: number): boolean {
    return floor % ENCOUNTER_BOSS_FLOOR_INTERVAL === 0
}
