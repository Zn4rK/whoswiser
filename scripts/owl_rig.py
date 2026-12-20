"""Compile an owl into a single indexed mesh, two optional accessories and joint poses.

All targets use the same little-endian layout. No textures, images, per-costume
animations or frame decodes. Camera and lighting live in the clients' shaders.
"""
import bpy
import struct
from math import sin, cos, sqrt
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def write_rig(path, scene, bones, accessories):
    scene.frame_set(1)
    deps = bpy.context.evaluated_depsgraph_get()
    vertices, triangles, ends = [], [], []
    # Each part has one rigid joint. Local bind positions never change, even on a blink.
    for group in [None, *accessories]:
        for ob in scene.objects:
            if ob.type != 'MESH':
                continue
            root = ob
            owner = None
            while root not in bones:
                if root in accessories:
                    owner = root
                root = root.parent
            if owner != group:
                continue
            joint = bones.index(root)
            obj = ob.evaluated_get(deps)
            mesh = obj.to_mesh()
            bind = root.matrix_world.inverted() @ obj.matrix_world
            normals = bind.to_3x3().inverted().transposed()
            world_n = obj.matrix_world.to_3x3().inverted().transposed()
            paint = ob.data.materials[0]
            rgb = [min(1.0, max(0, c)**(1/2.2)) for c in paint.diffuse_color[:3]]
            shine = 1 if paint.name in ['Catchlight', 'Iris.001', 'Eye'] else 0
            offset = len(vertices)
            for v in mesh.vertices:
                vertices.append((bind @ v.co, joint, (normals @ v.normal).normalized(), shine, rgb,
                                 obj.matrix_world @ v.co, (world_n @ v.normal).normalized()))
            mesh.calc_loop_triangles()
            triangles.extend(tuple(offset+i for i in t.vertices) for t in mesh.loop_triangles)
            obj.to_mesh_clear()
        ends.append(len(triangles)*3)
    assert len(vertices)<65535 and len(bones)==16 and scene.frame_end==252 and ends[0]<ends[1]<ends[2]
    # Subtle contact shading at seams. Accessories must not cast permanent shadows.
    tree = BVHTree.FromPolygons([v[5] for v in vertices],triangles[:ends[0]//3],all_triangles=True)
    rays = []
    for i in range(32):
        angle, radius = i*2.399963, sqrt((i+.5)/32)
        rays.append(Vector((radius*cos(angle),radius*sin(angle),sqrt(1-radius*radius))))
    with path.open('wb') as out:
        # Header, vertices (12 floats), ushort indices padded to 4, local-to-world joint matrices.
        out.write(struct.pack('<4s7I', b'OWL1',len(vertices),*ends,len(bones),scene.frame_end,36))
        for point, bone, normal, shine, rgb, pos, direction in vertices:
            rotation = direction.to_track_quat('Z','Y')
            start = pos+direction*.012
            hits = 0
            if not shine and bone not in [10,11]:
                for ray in rays:
                    distance = tree.ray_cast(start, rotation @ ray, .43)[3]
                    if distance is not None:
                        hits += (1-distance/.43)
            out.write(struct.pack('<12f', *point,bone,*normal,shine,*rgb,1-.48*hits/len(rays)))
        for tri in triangles:
            out.write(struct.pack('<3H',*tri))
        out.write(bytes((-out.tell())%4))
        for frame in range(1,scene.frame_end+1):
            scene.frame_set(frame)
            for joint in bones:
                out.write(struct.pack('<16f', *(x for col in joint.matrix_world.transposed() for x in col)))
    print('Realtime owl:', len(vertices),'vertices,',len(triangles),'triangles,',len(bones),'joints')
