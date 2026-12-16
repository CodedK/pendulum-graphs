precision highp float;
precision highp int;

in vec3 tint;
in float opacity;
in vec2 uv;
uniform int kind;
out vec4 fragColor;

void main() {
    vec3 color = tint;
    float coverage = opacity;
    if (kind == 2 || kind == 3) {
        float r = length(uv);
        if (r > 1.) discard;
        coverage *= exp(-4. * r * r);
        color = mix(color, vec3(1., .93, .89), exp(-12. * r * r));
    } else if (kind != 5) {
        float edge = abs(uv.y);
        coverage *= kind == 6 ? exp(-4. * edge * edge) : 1. - smoothstep(.38, 1., edge);
    }
    fragColor = vec4(color, coverage);
}

