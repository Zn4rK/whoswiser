#include <metal_stdlib>
using namespace metal;

// Metal counterpart of brand/owl.vert and owl.frag. One joint per rigid part.
struct Vertex { float4 point, direction, pigment; };
struct Surface { float4 pos [[position]]; float3 normal; float4 tint; float gloss; };

vertex Surface owlVertex(uint id [[vertex_id]], const device Vertex* mesh [[buffer(0)]],
                         constant float4x4* joints [[buffer(1)]]) {
    Vertex v = mesh[id];
    float4x4 bone = joints[uint(v.point.w)];
    float3 p = (bone * float4(v.point.xyz,1)).xyz;
    float3 n = normalize((bone * float4(v.direction.xyz,0)).xyz);
    return { float4(p.x/2.325, (p.z+.0225*p.y)/2.325, .5+p.y*.11, 1), n, v.pigment, v.direction.w };
}

fragment float4 owlFragment(Surface in [[stage_in]]) {
    float3 n = normalize(in.normal);
    float key = max(0.f,dot(n,float3(-.44,-.62,.65)));
    float bounce = max(0.f,dot(n,float3(.73,-.33,-.59)));
    float rim = pow(1.f-saturate(-n.y),3.f);
    float3 color = in.tint.rgb * (float3(.76,.71,.83) + key*float3(.37,.37,.31)
                        + bounce*float3(.14,.11,.08)) * in.tint.a;
    color += pow(key,6.f)*float3(.055,.05,.058) + rim*float3(.15,.102,.16)*(.7+.4*n.z);
    return float4(mix(color,in.tint.rgb,.72f*in.gloss),1);
}
