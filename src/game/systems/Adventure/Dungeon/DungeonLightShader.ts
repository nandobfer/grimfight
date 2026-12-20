// Extend Phaser 3.90's fragment source so tint, lighting math and normal rotation
// stay in lockstep with LightPipeline. Atlas coordinates are top-down world units.
export function dungeonShader(native: string) {
    const sum = "finalColor += (attenuation * diffuse) * light.intensity;"
    if (!native.includes(sum)) throw Error("Light2D incompatível com o shader da Aventura")
    return native
        .replace("float intensity;", "float intensity; highp vec4 region;")
        .replace(
            "uniform Light uLights",
            `uniform sampler2D uShadow;
 uniform Light uLights`,
        )
        .replace(
            sum,
            `highp vec4 r = light.region;
 highp vec2 delta = (gl_FragCoord.xy - light.position.xy) * vec2(1.,-1.) / uCamera.w;
 highp vec2 uv = r.xy + delta * r.zw;
 float mask = texture2D(uShadow,uv).r;
 finalColor += attenuation * diffuse * light.intensity * mask;`,
        )
        .replace(
            "vec4 colorOutput =",
            `float peak = max(finalColor.r,max(finalColor.g,finalColor.b));
 finalColor /= 1. + .53 * max(0.,peak - .7);
 vec4 colorOutput =`,
        )
}
