export function metal(id: string, colors: string[]) {
    return `<linearGradient id="${id}" x2=".35" y2="1">${colors.map((c, i) => `<stop offset="${i / (colors.length - 1)}" stop-color="${c}"/>`).join("")}</linearGradient>`
}
export const gilding = metal("rim", ["#fffcc0", "#ffc545", "#9d430b", "#ffdf63", "#894018"])
