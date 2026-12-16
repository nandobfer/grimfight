/**
 * Facing rules of a creature (Phaser-free): which of the four sprite directions an angle
 * maps to, the opposite direction and the pose a unit falls into when it dies.
 */

export type Direction = "left" | "up" | "down" | "right"

/** Sprite direction for an angle in radians (screen coordinates, y grows downward). */
export function facingFromAngle(radians: number): Direction {
    const degrees = (radians * 180) / Math.PI

    if (degrees >= -45 && degrees < 45) return "right"
    if (degrees >= 45 && degrees < 135) return "down"
    if (degrees >= 135 || degrees < -135) return "left"
    return "up"
}

export function oppositeDirection(facing: Direction): Direction {
    switch (facing) {
        case "down":
            return "up"
        case "up":
            return "down"
        case "left":
            return "right"
        case "right":
            return "left"
    }
}

/** A dead unit lies on its side: facing left or right, rotated a quarter turn. */
export function deathPose(facing: Direction): { facing: Direction; rotation: number } {
    if (facing === "left" || facing === "up") return { facing: "left", rotation: 1.571 }
    return { facing: "right", rotation: -1.571 }
}
