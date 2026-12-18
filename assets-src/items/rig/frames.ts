import type { Category } from "./types.ts"

const finish = { component: "steel", completed: "silver", artifact: "gold" }
export function frame(category: Category) {
    const paint = `url(#${finish[category]})`
    const corners =
        category === "component"
            ? ""
            : [0, 90, 180, 270]
                  .map(
                      (angle) =>
                          `<path transform="rotate(${angle} 50 50)" fill="${paint}" d="${category === "artifact" ? "M1 1H33L13 6 9 12 6 13 1 33Z M11 11L17 8 14 15 8 17Z" : "M1 1H18L6 6 1 18Z"}"/>`,
                  )
                  .join("")
    return `<rect x="1.5" y="1.5" width="97" height="97" fill="none" stroke="${paint}" stroke-width="3"/>${corners}`
}
