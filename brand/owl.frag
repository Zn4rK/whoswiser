precision mediump float;
varying vec3 normal;
varying vec4 tint;
varying float gloss;

void main() {
    vec3 n = normalize(normal);
    float key = max(0., dot(n, vec3(-.44, -.62, .65)));
    float bounce = max(0., dot(n, vec3(.73, -.33, -.59)));
    float rim = pow(1.-clamp(-n.y,0.,1.), 3.);
    // Game pieces encode their finish as negative gloss: fabric, leather or polished brass.
    if (gloss < 0.) {
        float finish = -gloss;
        float metal = smoothstep(.7, .95, finish);
        float sky = clamp(.5 + .5*n.z, 0., 1.);
        float fill = max(0., dot(n, vec3(.79,-.47,.38)));
        vec3 base = tint.rgb * tint.a * (vec3(.63,.61,.61) + .22*sky
            + key*vec3(.39,.38,.32) + fill*vec3(.17,.18,.19) + .11*bounce);
        float cloth = 1. - smoothstep(.12, .32, finish);
        base += cloth * vec3(.047,.018,.009) + .034*key;
        base = mix(base, vec3(1.,.80,.77), .042);
        // Long window highlights travel across the cup as the surface turns.
        float stripe = max(0.,1. - abs(n.x + .46 + .15*n.z));
        float windowLight = pow(stripe, 10.) * max(0.,-n.y) * smoothstep(-.85,.22,n.z);
        vec3 brass = tint.rgb * tint.a * (vec3(.71,.51,.51) + .23*sky +
            vec3(.14,.21,.16)*key + .19*fill);
        brass += vec3(.19,.29,.29)*windowLight + vec3(.12,.17,.13)*pow(fill,5.) + vec3(.005,.015,.082);
        float shine = max(0.,dot(n,vec3(-.352,-.843,.407)));
        float glint = max(0.,dot(n,vec3(.634,-.747,.199)));
        vec3 light = mix(base, brass, metal)
            + (.10 + .30*finish) * (pow(shine,22.) + .49*pow(glint,26.)) * vec3(1.,.98,.91)
            + rim * vec3(.13,.14,.21) * (1. + .48*n.z);
        gl_FragColor = vec4(light, 1.);
        return;
    }
    // Owl finishes use positive values. The plum pile has a soft grazing
    // sheen, the satin bow follows the key, and the gaze catches a window.
    float facing = clamp(-n.y,0.,1.);
    float sky = clamp(.48 + .52*n.z,0.,1.);
    float soft = clamp(.42 + .58*dot(n,vec3(-.44,-.62,.65)),0.,1.);
    float fill = max(0., dot(n,vec3(.73,-.39,.56)));
    float shine = max(0.,dot(n,vec3(-.352,-.843,.407)));
    vec3 base = tint.rgb * tint.a;
    vec3 light = base * (vec3(.49,.40,.56) + sky*vec3(.26,.26,.23)
                + soft*vec3(.36,.34,.31) + fill*vec3(.11,.12,.103)
                + bounce*vec3(.229,.178,.14));
    // Back light follows the upper silhouette and a warm bounce lifts the underside.
    float fringe = (1.0-facing)*(1.0-facing);
    light += fringe * mix(vec3(.091,.027,.064),vec3(.38,.275,.414),sky*sky);
    if (gloss > .94) {
        light = vec3(1.);
    } else if (gloss > .76) {
        float lower = smoothstep(.16,.88,-n.z);
        vec3 iris = mix(base*.59, base + vec3(.23,.076,.135),lower);
        vec3 glass = vec3(.09,.071,.133) * smoothstep(.23,.80,n.z) +
            vec3(.155,.137,.21) * pow(shine,16.);
        light = iris + glass + rim*vec3(.020,.006,.02);
    } else if (gloss > .55) {
        light = base * (.945 + .045*soft) - fringe * vec3(.104,.124,.076);
    } else if (gloss > .2) {
        light += vec3(.17,.17,.1)*pow(shine,11.) +
            vec3(.09,.088,.05)*pow(fill,8.) + .024*key;
    } else if (gloss > .08) {
        light = base * (.657 + .262*soft + .097*sky + .043*bounce);
        light += vec3(.047,.016,.06) + .038*rim;
    } else {
        light += vec3(.107,.073,.118)*pow(shine,6.) + vec3(.022,.012,.026)*sky;
    }
    gl_FragColor = vec4(light, 1.);
}
