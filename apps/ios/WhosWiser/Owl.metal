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
    // Owl finishes use positive values. The plum pile has a soft grazing
    // sheen, the satin bow follows the key, and the gaze catches a window.
    float facing = clamp(-n.y,0.f,1.f);
    float sky = clamp(.48f + .52f*n.z,0.f,1.f);
    float soft = clamp(.42f + .58f*dot(n,float3(-.44f,-.62f,.65f)),0.f,1.f);
    float fill = max(0.f, dot(n,float3(.73f,-.39f,.56f)));
    float shine = max(0.f,dot(n,float3(-.352f,-.843f,.407f)));
    float3 base = in.tint.rgb * in.tint.a;
    float3 light = base * (float3(.49f,.40f,.56f) + sky*float3(.26f,.26f,.23f)
                + soft*float3(.36f,.34f,.31f) + fill*float3(.11f,.12f,.103f)
                + bounce*float3(.229f,.178f,.14f));
    // Back light follows the upper silhouette and a warm bounce lifts the underside.
    float fringe = (1.0f-facing)*(1.0f-facing);
    light += fringe * mix(float3(.091f,.027f,.064f),float3(.38f,.275f,.414f),sky*sky);
    if (in.gloss > .94f) {
        light = float3(1.f);
    } else if (in.gloss > .76f) {
        float lower = smoothstep(.16f,.88f,-n.z);
        float3 iris = mix(base*.59f, base + float3(.23f,.076f,.135f),lower);
        float3 glass = float3(.09f,.071f,.133f) * smoothstep(.23f,.80f,n.z) +
            float3(.155f,.137f,.21f) * pow(shine,16.f);
        light = iris + glass + rim*float3(.020f,.006f,.02f);
    } else if (in.gloss > .55f) {
        light = base * (.945f + .045f*soft) - fringe * float3(.104f,.124f,.076f);
    } else if (in.gloss > .2f) {
        light += float3(.17f,.17f,.1f)*pow(shine,11.f) +
            float3(.09f,.088f,.05f)*pow(fill,8.f) + .024f*key;
    } else if (in.gloss > .08f) {
        light = base * (.657f + .262f*soft + .097f*sky + .043f*bounce);
        light += float3(.047f,.016f,.06f) + .038f*rim;
    } else {
        light += float3(.107f,.073f,.118f)*pow(shine,6.f) + float3(.022f,.012f,.026f)*sky;
    }
    return float4(light, 1.f);
}
