import { training, type Point } from "./AdventureTypes"

export class AdventureEnemyBehavior {
    state: "patrol" | "pursuit" | "combat" | "search" | "return" = "patrol"
    readonly last = { x: 0, y: 0 }
    private expires = 0
    remember(p: Point, now: number) {
        this.last.x = p.x
        this.last.y = p.y
        this.expires = now + training.memory
        this.state = "search"
    }
    step(now: number, seen: Point | undefined, inRange: boolean, home: boolean, within: boolean) {
        if (this.state === "return") {
            if (home) this.state = "patrol"
            else return
        }
        if (!within) {
            this.state = "return"
            return
        }
        if (seen) {
            this.remember(seen, now)
            this.state = inRange ? "combat" : "pursuit"
        } else if (this.state !== "patrol") this.state = now < this.expires ? "search" : "return"
    }
}
