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
    // Game pieces encode their finish as negative gloss: fabric, leather or polished brass.
    if (in.gloss < 0.f) {
        float finish = -in.gloss;
        float metal = smoothstep(.7f, .95f, finish);
        float sky = clamp(.5f + .5f*n.z, 0.f, 1.f);
        float fill = max(0.f, dot(n, float3(.79f,-.47f,.38f)));
        float3 base = in.tint.rgb * in.tint.a * (float3(.63f,.61f,.61f) + .22f*sky
            + key*float3(.39f,.38f,.32f) + fill*float3(.17f,.18f,.19f) + .11f*bounce);
        float cloth = 1.f - smoothstep(.12f, .32f, finish);
        base += cloth * float3(.047f,.018f,.009f) + .034f*key;
        base = mix(base, float3(1.f,.80f,.77f), .042f);
        // Long window highlights travel across the cup as the surface turns.
        float stripe = max(0.f,1.f - abs(n.x + .46f + .15f*n.z));
        float windowLight = pow(stripe, 10.f) * max(0.f,-n.y) * smoothstep(-.85f,.22f,n.z);
        float3 brass = in.tint.rgb * in.tint.a * (float3(.71f,.51f,.51f) + .23f*sky +
            float3(.14f,.21f,.16f)*key + .19f*fill);
        brass += float3(.19f,.29f,.29f)*windowLight + float3(.12f,.17f,.13f)*pow(fill,5.f) + float3(.005f,.015f,.082f);
        float shine = max(0.f,dot(n,float3(-.352f,-.843f,.407f)));
        float glint = max(0.f,dot(n,float3(.634f,-.747f,.199f)));
        float3 light = mix(base, brass, metal)
            + (.10f + .30f*finish) * (pow(shine,22.f) + .49f*pow(glint,26.f)) * float3(1.f,.98f,.91f)
            + rim * float3(.13f,.14f,.21f) * (1.f + .48f*n.z);
        return float4(light, 1.f);
    }
    float3 color = in.tint.rgb * (float3(.76,.71,.83) + key*float3(.37,.37,.31)
                        + bounce*float3(.14,.11,.08)) * in.tint.a;
    color += pow(key,6.f)*float3(.055,.05,.058) + rim*float3(.15,.102,.16)*(.7+.4*n.z);
    return float4(mix(color,in.tint.rgb,.72f*in.gloss),1);
}
