precision mediump float;
varying vec3 normal;
varying vec4 tint;
varying float gloss;

void main() {
    vec3 n = normalize(normal);
    float key = max(0., dot(n, vec3(-.44, -.62, .65)));
    float bounce = max(0., dot(n, vec3(.73, -.33, -.59)));
    float rim = pow(1.-clamp(-n.y,0.,1.), 3.);
    vec3 light = tint.rgb * (vec3(.76,.71,.83) + key*vec3(.37,.37,.31)
                      + bounce*vec3(.14,.11,.08)) * tint.a;
    light += pow(key,6.) * vec3(.055,.05,.058) + rim*vec3(.15,.102,.16)*(.7+.4*n.z);
    gl_FragColor = vec4(mix(light, tint.rgb, .72*gloss), 1.);
}
