// Nominal vapor reach relative to the untrimmed frame, independent of individual wisps.
export const GAS_RADIUS_RATIO = 60 / 128

export function gasScale(radius: number, logicalWidth: number, resolution: number) {
    return radius / (logicalWidth * resolution * GAS_RADIUS_RATIO)
}
