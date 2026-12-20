"""Compile one rigid mesh, optional wearables and joint transforms for the game clients.

All targets use the same little-endian layout. No textures, images, per-costume
animations or frame decodes. Camera and lighting live in the clients' shaders.
"""
import bpy
import struct
from math import sin, cos, sqrt
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def write_rig(path, scene, bones, accessories=(), *, poses=None, material=None):
    scene.frame_set(1)
    deps = bpy.context.evaluated_depsgraph_get()
    vertices, triangles, ends = [], [], []
    # Each part has one rigid joint. Local bind positions never change, even on a blink.
    for group in [None, *accessories]:
        for ob in scene.objects:
            if ob.type not in ('MESH', 'CURVE'):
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
            shine = material(paint) if material else int(paint.name in ['Catchlight', 'Iris.001', 'Eye'])
            offset = len(vertices)
            for v in mesh.vertices:
                vertices.append((bind @ v.co, joint, (normals @ v.normal).normalized(), shine, rgb,
                                 obj.matrix_world @ v.co, (world_n @ v.normal).normalized()))
            mesh.calc_loop_triangles()
            triangles.extend(tuple(offset+i for i in t.vertices) for t in mesh.loop_triangles)
            obj.to_mesh_clear()
        ends.append(len(triangles)*3)
    # A model with no wearables uses empty ranges after the main mesh.
    if not accessories:
        ends.extend([ends[0], ends[0]])
    assert len(vertices) < 65535 and 0 < len(bones) <= 16
    assert len(ends) == 3 and 0 < ends[0] <= ends[1] <= ends[2]
    frame_count = scene.frame_end if poses is None else len(poses)
    assert frame_count > 0 and frame_count % 36 == 0
    # Subtle contact shading at seams. Accessories must not cast permanent shadows.
    points = [v[5] for v in vertices]
    body = triangles[:ends[0]//3]
    if material:
        # Only bake ambient occlusion from the same rigid part. A cushion
        # jumping into the air must not leave a dark outline on the sofa.
        trees = [BVHTree.FromPolygons(points, [t for t in body if vertices[t[0]][1] == i],
                                      all_triangles=True) for i in range(len(bones))]
    else:
        trees = [BVHTree.FromPolygons(points, body, all_triangles=True)] * len(bones)
    rays = []
    for i in range(32):
        angle, radius = i*2.399963, sqrt((i+.5)/32)
        rays.append(Vector((radius*cos(angle),radius*sin(angle),sqrt(1-radius*radius))))
    with path.open('wb') as out:
        # Header, vertices (12 floats), ushort indices padded to 4, local-to-world joint matrices.
        out.write(struct.pack('<4s7I', b'OWL1',len(vertices),*ends,len(bones),frame_count,36))
        for point, bone, normal, shine, rgb, pos, direction in vertices:
            rotation = direction.to_track_quat('Z','Y')
            start = pos+direction*.012
            hits = 0
            if shine < 0 or (not shine and bone not in [10,11]):
                for ray in rays:
                    distance = trees[bone].ray_cast(start, rotation @ ray, .43)[3]
                    if distance is not None:
                        hits += (1-distance/.43)
            out.write(struct.pack('<12f', *point,bone,*normal,shine,*rgb,1-(.29 if material else .48)*hits/len(rays)))
        for tri in triangles:
            out.write(struct.pack('<3H',*tri))
        out.write(bytes((-out.tell())%4))
        for frame in range(frame_count):
            if poses is None:
                scene.frame_set(frame + 1)
                transforms = [joint.matrix_world for joint in bones]
            else:
                transforms = poses[frame]
            assert len(transforms) == len(bones)
            for matrix in transforms:
                out.write(struct.pack('<16f', *(x for col in matrix.transposed() for x in col)))
    print(path.name, len(vertices),'vertices,',len(triangles),'triangles,',len(bones),'joints')
