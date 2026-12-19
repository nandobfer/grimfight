const metals = {
    yew: ["#572412", "#d4671e", "#ffdb78", "#ac4316", "#482020"],
    marine: ["#042236", "#078297", "#aaffea", "#00b9bb", "#054163"],
    obsidian: ["#100e29", "#645684", "#211631", "#08071c", "#a74135"],
    frost: ["#152268", "#187ecd", "#dcffff", "#40fff0", "#206ebb"],
    amethyst: ["#22094f", "#a327ed", "#ffe2ff", "#ac56ff", "#4224b0"],
    steel: ["#142038", "#6786aa", "#faffff", "#95c5ea", "#263f61", "#bed9fb"],
    silver: ["#240e24", "#a884a0", "#fff7df", "#edf8ff", "#63567c", "#ffcbca"],
    gold: ["#481429", "#cf5e12", "#fffda7", "#ffbd2b", "#853409", "#fff090"],
    leather: ["#130e17", "#834329", "#ba7441", "#492537", "#170f22"],
    ruby: ["#480021", "#ec0039", "#fff6bc", "#ff3361", "#750020"],
}
export type Material = keyof typeof metals
export const materials = Object.entries(metals)
    .map(
        ([id, colors]) =>
            `<linearGradient id="${id}" x2="85%" y2="35%">${colors
                .map((color, i) => `<stop offset="${i / (colors.length - 1)}" stop-color="${color}"/>`)
                .join("")}</linearGradient>`,
    )
    .join("")
