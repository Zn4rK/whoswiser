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
    vec3 light = tint.rgb * (vec3(.76,.71,.83) + key*vec3(.37,.37,.31)
                      + bounce*vec3(.14,.11,.08)) * tint.a;
    light += pow(key,6.) * vec3(.055,.05,.058) + rim*vec3(.15,.102,.16)*(.7+.4*n.z);
    gl_FragColor = vec4(mix(light, tint.rgb, .72*gloss), 1.);
}
