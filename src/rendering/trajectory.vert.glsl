precision highp float;
precision highp int;

in vec2 position;
uniform sampler2D historyTex, exactTex, metadataTex;
uniform int count, texW, startF, endF, frameTotal, mode, kind;
uniform int colorMode, selected, exactFlag, orderStride, surfaceStride;
uniform vec2 viewport, pan, rotation;
uniform float span, zoom, rate, ageWindow, lineWidth, alpha, persistence;
uniform float zScale, timeNow, perspectiveOn, selectAll, wrapped, gravity, metallic;
uniform vec3 phaseAxes;
uniform vec4 physical; // L1, L2, m1, m2
out vec3 tint;
out float opacity;
out vec2 uv;

const float PI = 3.14159265359;
const int SPACE_TIME = 1, X_TIME = 2, PHASE = 3, PHASE_3D = 4, Y_TIME = 5;
const int TRAIL = 0, ROD = 1, TIP = 2, JOINT = 3, JOINT_TRAIL = 4, SURFACE = 5, HALO = 6, FAN = 7;

vec4 sampleMember(int frame, int member, int part) {
    if (frame == endF && exactFlag == 1) {
        return texelFetch(exactTex, ivec2(member * 2 + part, 0), 0);
    }
    int index = (clamp(frame, 0, frameTotal - 1) * count + member) * 2 + part;
    return texelFetch(historyTex, ivec2(index % texW, index / texW), 0);
}

vec3 palette(float value) {
    vec3 cyan = vec3(.22, .80, 1.), blue = vec3(.38, .47, 1.);
    vec3 violet = vec3(.76, .42, .99), pink = vec3(1., .40, .67), amber = vec3(1., .67, .33);
    float v = clamp(value, 0., 1.) * 4.;
    if (v < 1.) return mix(cyan, blue, v);
    if (v < 2.) return mix(blue, violet, v - 1.);
    if (v < 3.) return mix(violet, pink, v - 2.);
    return mix(pink, amber, v - 3.);
}

vec3 world(int frame, int member, bool joint) {
    vec4 xy = sampleMember(frame, member, 0);
    vec2 point = joint ? xy.xy : xy.zw;
    float t = frame == endF ? timeNow : float(frame) / rate;
    if (mode == PHASE || mode == PHASE_3D) {
        vec4 state = sampleMember(frame, member, 1);
        if (wrapped > .5) state.xy = atan(sin(state.xy), cos(state.xy));
        state.zw /= sqrt(gravity / ((physical.x + physical.y) * .5));
        return span * .8 / PI * vec3(state[int(phaseAxes.x)], state[int(phaseAxes.y)],
                                      mode == PHASE_3D ? state[int(phaseAxes.z)] : 0.);
    }
    if (mode == SPACE_TIME) return vec3(point, (t - timeNow * .5) * zScale);
    if (mode == X_TIME || mode == Y_TIME) {
        float horizontal = (t / max(timeNow, 1. / rate) - .5) * span * 2.;
        return vec3(horizontal, mode == X_TIME ? point.x : point.y, 0.);
    }
    return vec3(point, 0.);
}

vec2 project(vec3 v) {
    if (mode == SPACE_TIME || mode == PHASE_3D) {
        vec2 c = cos(rotation), s = sin(rotation);
        v = vec3(c.x * v.x + s.x * v.z, v.y, -s.x * v.x + c.x * v.z);
        v = vec3(v.x, c.y * v.y - s.y * v.z, s.y * v.y + c.y * v.z);
        if (mode == SPACE_TIME) v /= max(1., timeNow * zScale / (span * 2.7));
        if (perspectiveOn > .5) v.xy *= 3. * span / max(span, 3. * span - v.z);
    }
    return v.xy * (min(viewport.x, viewport.y) * .438 / span) * zoom + pan;
}

float colorValue(int frame, int member) {
    vec4 meta = texelFetch(metadataTex, ivec2(member, 0), 0);
    if (colorMode == 0) return meta.x;
    if (colorMode == 1) return float(member) / max(1., float(count - 1));
    float reach = physical.x + physical.y;
    if (colorMode == 2) {
        return distance(sampleMember(frame, member, 0).zw, sampleMember(frame, selected, 0).zw) / (2. * reach);
    }
    if (colorMode == 5) return fract(meta.y * .61803399);
    if (colorMode == 7) return float(frame) / max(1., float(endF));
    vec4 s = sampleMember(frame, member, 1);
    vec2 tangential = physical.xy * s.zw;
    if (colorMode == 3) {
        vec2 velocity = tangential.x * vec2(cos(s.x), sin(s.x)) + tangential.y * vec2(cos(s.y), sin(s.y));
        return length(velocity) / sqrt(4. * gravity * reach);
    }
    float totalMass = physical.z + physical.w;
    float kinetic = .5 * totalMass * tangential.x * tangential.x
                  + .5 * physical.w * tangential.y * tangential.y
                  + physical.w * tangential.x * tangential.y * cos(s.x - s.y);
    vec2 potentialScale = gravity * physical.xy * vec2(totalMass, physical.w);
    float energy = kinetic - dot(potentialScale, cos(s.xy));
    return .5 + .5 * energy / (potentialScale.x + potentialScale.y);
}

bool crossesAngularCut(int frame, int member) {
    vec2 a = sampleMember(frame, member, 1).xy, b = sampleMember(frame + 1, member, 1).xy;
    vec2 jump = abs(atan(sin(a), cos(a)) - atan(sin(b), cos(b)));
    for (int j = 0; j < 3; j++) {
        if (j == 2 && mode == PHASE) break;
        int axis = int(phaseAxes[j]);
        if (axis < 2 && jump[axis] > PI) return true;
    }
    return false;
}

void main() {
    int id = gl_InstanceID;
    int group = selectAll > .5 ? (count + orderStride - 1) / orderStride : 1;
    int member = selectAll > .5 ? min((id % group) * orderStride, count - 1) : selected;
    int frame = startF + id / group;
    bool trail = kind == TRAIL || kind == JOINT_TRAIL || kind == HALO;
    vec2 a, b;
    if (trail) {
        a = project(world(frame, member, kind == JOINT_TRAIL));
        b = project(world(frame + 1, member, kind == JOINT_TRAIL));
    } else if (kind == SURFACE || kind == FAN) {
        int k = id % max(1, count - 1);
        member = int(texelFetch(metadataTex, ivec2(k, 0), 0).z);
        int neighbor = int(texelFetch(metadataTex, ivec2(k + 1, 0), 0).z);
        frame = kind == FAN ? endF : startF + id / max(1, count - 1) * surfaceStride;
        int sampleTime = kind == SURFACE && position.x > .5 ? min(endF, frame + surfaceStride) : frame;
        a = project(world(sampleTime, member, false));
        b = project(world(sampleTime, neighbor, false));
    } else {
        frame = endF;
        member = selectAll > .5 ? id % count : selected;
        vec2 joint = project(world(frame, member, true)), tip = project(world(frame, member, false));
        if (kind == ROD) {
            a = id < count ? project(vec3(0.)) : joint;
            b = id < count ? joint : tip;
        } else {
            a = kind == TIP ? tip : joint;
            b = a;
        }
    }

    tint = colorMode == 6 ? vec3(.75, .70, 1.) : palette(colorValue(frame, member));
    float fade = persistence > .5 ? 1. : clamp(1. - (timeNow - float(frame) / rate) / ageWindow, 0., 1.);
    opacity = alpha * (trail || kind == SURFACE ? pow(fade, .72) : 1.);
    if (trail && wrapped > .5 && (mode == PHASE || mode == PHASE_3D) && crossesAngularCut(frame, member)) opacity = 0.;

    vec2 screen;
    uv = position;
    if (kind == SURFACE) {
        screen = mix(a, b, position.y * .5 + .5);
    } else if (kind == TIP || kind == JOINT) {
        uv.x = position.x * 2. - 1.;
        screen = a + uv * lineWidth;
    } else {
        vec2 delta = b - a;
        vec2 normal = vec2(-delta.y, delta.x) / max(.000001, length(delta));
        screen = mix(a, b, position.x) + normal * position.y * lineWidth * .5;
        if (length(delta) < .000001) opacity = 0.;
    }
    if (kind == ROD) tint = metallic > .5
        ? mix(vec3(.32, .40, .48), vec3(.9, .95, 1.), .5 + .5 * position.y)
        : mix(tint, vec3(.65, .72, .84), .55);
    if (kind == JOINT) tint = vec3(.78, .83, .94);
    gl_Position = vec4(screen * 2. / viewport, 0., 1.);
}

