// Rigid pieces share a single indexed vertex buffer. Blender points up along Z.
attribute vec4 point;
attribute vec4 direction;
attribute vec4 pigment;
uniform mat4 joints[16];
varying vec3 normal;
varying vec4 tint;
varying float gloss;

void main() {
    mat4 bone = joints[int(point.w)];
    vec3 p = (bone * vec4(point.xyz, 1.0)).xyz;
    gl_Position = vec4(p.x/2.325, (p.z + .0225*p.y)/2.325, p.y*.22, 1.);
    normal = normalize(mat3(bone) * direction.xyz);
    tint = pigment;
    gloss = direction.w;
}
