"""Render the three game pieces. Run with bpy 4.5 (Python 3.11) FFmpeg and cwebp.

    python scripts/modes.py brand
    python scripts/modes.py brand --motion
"""
import argparse
from math import cos, sin, pi, radians, copysign
from pathlib import Path
from tempfile import TemporaryDirectory
import subprocess

import bpy
from mathutils import Vector


def paint(name, code, rough=.42, metal=0, cloth=0):
    def linear(channel):
        v = channel/255
        return v/12.92 if v <= .04045 else ((v+.055)/1.055)**2.4
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    p = mat.node_tree.nodes.get('Principled BSDF').inputs
    p['Base Color'].default_value = mat.diffuse_color = tuple(
        linear(int(code[i:i+2],16)) for i in [0,2,4]) + (1,)
    p['Roughness'].default_value = rough
    p['Metallic'].default_value = metal
    p['Sheen Weight'].default_value = cloth
    p['Specular IOR Level'].default_value = .31
    return mat


def place(name, parent, data=None, pos=(0,0,0), angles=(0,0,0), color=None):
    item = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(item)
    item.parent = parent
    item.location = pos
    item.rotation_euler = tuple(map(radians,angles))
    if color:
        data.materials.append(color)
    return item


def shape(parent, pos, color, verts, faces, angles=(0,0,0), smooth=0, bevel=0):
    data = bpy.data.meshes.new(color.name)
    data.from_pydata(verts,[],faces)
    data.update()
    o = place(color.name, parent, data, pos, angles, color)
    if bevel:
        m = o.modifiers.new("Edge", 'BEVEL')
        m.width, m.segments, m.harden_normals = bevel, 4, True
        o.modifiers.new("Normals", 'WEIGHTED_NORMAL')
    else:
        for poly in data.polygons:
            poly.use_smooth = True
    if smooth:
        m = o.modifiers.new("Round", 'SUBSURF')
        m.levels = m.render_levels = smooth
    return o


def power(x, exponent):
    return copysign(abs(x)**exponent,x)


def rings(parent, pos, color, sections, angles=(0,0,0), exponent=1, n=48, smooth=2):
    # Vertical form described from bottom up, with an optional moving axis.
    vertices = []
    for z, rx, ry, *offset in sections:
        x, y = offset or (0,0)
        for i in range(n):
            angle = 2*pi*i/n
            vertices.append((x+rx*power(cos(angle),exponent),
                             y+ry*power(sin(angle),exponent),z))
    faces = [list(range(n-1,-1,-1))]
    for j in range(len(sections)-1):
        for i in range(n):
            a, b = j*n+i, j*n+(i+1)%n
            faces.append((a,b,b+n,a+n))
    faces.append(list(range(len(vertices)-n,len(vertices))))
    return shape(parent,pos,color,vertices,faces,angles,smooth=smooth)


def cushion(parent, pos, color, size, angles=(0,0,0), exponent=.4):
    x, y, z = size
    profile = []
    for i in range(-19,20):
        a = i*pi/40
        w = power(cos(a),exponent)
        profile.append((z*power(sin(a),exponent), x*w, y*w))
    return rings(parent,pos,color,profile,angles,exponent=exponent,smooth=1)


def disk(parent, pos, color, radius, thickness, slope=1, angles=(0,0,0)):
    r, h = radius, thickness/2
    b, top = min(.05,h*.6,r*.25),r*slope
    return rings(parent,pos,color,[
        (-h,r-b,r-b),(-h,r,r),(-h+b,r,r),(h-b,top,top),
        (h,top,top),(h,top-b,top-b)],angles)


def tube(parent, color, points, width, loop=False):
    data = bpy.data.curves.new(color.name,'CURVE')
    data.dimensions = '3D'
    data.resolution_u = 12
    data.bevel_depth = width
    data.bevel_resolution = 4
    data.use_fill_caps = True
    curve = data.splines.new('BEZIER')
    curve.bezier_points.add(len(points)-1)
    curve.use_cyclic_u = loop
    for p, xyz in zip(curve.bezier_points, points):
        p.co = xyz
        p.handle_left_type = p.handle_right_type = 'AUTO'
    return place(color.name,parent,data,color=color)


def badge(parent, pos, color, points, thick=.05, bevel=.016, angles=(0,0,0)):
    n = len(points)
    verts = [(x,y,z) for y in [-thick/2,thick/2] for x,z in points]
    faces = [list(range(n)), list(range(n*2-1,n-1,-1))]
    for i in range(n):
        j = (i+1)%n
        faces.append((i,i+n,j+n,j))
    return shape(parent,pos,color,verts,faces,angles,bevel=bevel)


def star(parent, pos, color, radius, angles=(0,0,0)):
    pts = []
    for j in range(10):
        a = j*pi/5
        r = radius if j%2==0 else .55*radius
        pts.append((-r*sin(a), r*cos(a)))
    return badge(parent,pos,color,pts,radius*.26,radius*.1,angles)


def sofa():
    sea = paint("Turquoise","00ACB6",cloth=.16)
    tide = paint("Pool","15D5CC",cloth=.17)
    mint = paint("Mint","42E9D3",cloth=.17)
    trim = paint("Piping","008B9F",cloth=.1)
    brass = paint("Brass","FFA830",.33,.25)
    oak = paint("Oak","993D2A")
    melon = paint("Saffron","FFB800",cloth=.12)
    ivory = paint("Lemon","FFF683",cloth=.13)
    root = place("Loveseat",None,angles=(21,-7,-23))
    cushion(root,(0,.59,.22),sea,(1.72,.34,.92),(-8,0,0),.33)
    cushion(root,(0,-.01,-.53),sea,(1.89,.94,.33),exponent=.32)
    for s in (-1,1):
        # Inclined back pads and a fabric covered button on each.
        pad = cushion(root,(s*.748,.23,.49),tide,(.77,.35,.757),(-12,0,0),.42)
        cushion(pad,(0,-.352,.12),sea,(.095,.035,.095),exponent=.96)
        cushion(root,(s*.744,-.41,-.14),mint,(.748,.635,.248),exponent=.42)
        cushion(root,(s*1.715,-.102,.008),tide,(.312,.945,.60),exponent=.48)
        for f in (-1,1):
            leg = place("Foot",root,pos=(s*1.55,f*.66,-.945),angles=(f*15,-s*14,0))
            disk(leg,(0,0,0),oak,.103,.58,1.52)
            disk(leg,(0,0,-.239),brass,.112,.132,1.1)
    pad = cushion(root,(-.955,-.358,.542),melon,(.468,.197,.47),(-12,-19,8),.54)
    seam = [(power(cos(i*pi/12),.54)*.467,0,power(sin(i*pi/12),.54)*.47)
            for i in range(24)]
    tube(pad,brass,seam,.018,True)
    star(pad,(0,-.194,0),ivory,.253)


def duel():
    red = paint("Cherry","FF314D",.32)
    wine = paint("Carmine","BB093D",.36)
    blue = paint("Periwinkle","634AFF",.32)
    iris = paint("Iris","3921B4",.36)
    navy = paint("Midnight","202146")
    butter = paint("Amber","FFAC11",.27,.18)
    milk = paint("White","FFF9F1")
    root = place("Fist bump",None,angles=(1,-5,0))
    for s, body, edging in [(-1,red,wine),(1,blue,iris)]:
        # Tilt both knuckles towards the same contact point.
        glove = place("Glove",root,pos=(s*.937,0,.03),angles=(7,-s*44,-s*6))
        rings(glove,(0,0,0),body,[
            (-.67,.43,.383),(-.58,.48,.41),(-.35,.524,.43),
            (-.13,.661,.52),(.18,.708,.535),(.46,.717,.53),
            (.68,.65,.49),(.86,.526,.42),(.96,.305,.253),
            (.999,.126,.119)],exponent=.76)
        # Separate padded thumb, a shaped gusset and double welts around the cuff.
        cushion(glove,(-s*.363,-.376,-.068),body,(.28,.238,.49),
                (4,s*33,-s*5),.87)
        rings(glove,(0,0,-.483),edging,[(-.07,.42,.394),(-.02,.52,.45),
            (.065,.521,.45),(.085,.496,.43)],exponent=.75)
        rings(glove,(0,0,-.786),edging,[
            (-.329,.396,.346),(-.32,.527,.409),(-.238,.54,.426),
            (.19,.527,.436),(.29,.531,.43),(.318,.484,.39)],exponent=.72)
        rings(glove,(0,0,-.767),body,[(-.253,.51,.411),(-.217,.568,.446),
            (.104,.558,.469),(.19,.556,.459),(.208,.51,.413)],exponent=.72)
        rings(glove,(0,0,-1.05),milk,[(-.091,.506,.414),(-.053,.56,.452),
            (.029,.556,.452),(.054,.514,.411)],exponent=.72)
        cushion(glove,(0,-.454,-.783),navy,(.247,.037,.155),exponent=.36)
        star(glove,(0,-.493,-.783),milk,.116)
    # Three enameled impact marks.
    badge(root,(0,0,1.30),butter,[
        (.121,.395),(-.20,.028),(-.034,.018),(-.131,-.35),
        (.225,.081),(.06,.069)],.12,.025,(0,3,-8))
    for s in (-1,1):
        cushion(root,(s*.439,0,1.191),milk,(.068,.068,.207),(0,40*s,0),.7)


def trophy():
    gold = paint("Polished cup","FFB507",.29,.49)
    sunny = paint("Bright gold","FFD02C",.28,.37)
    ivory = paint("Enamel","FFFAEB",.31)
    navy = paint("Midnight","191D43",.31,.1)
    trim = paint("Blue","403CB1",.29,.23)
    red = paint("Cherry","FF1D4B",.29,.07)
    blue = paint("Sapphire","1851FB",.29,.07)
    root = place("Champion",None,angles=(14,-10,-8))
    disk(root,(0,0,-1.562),navy,.807,.199,.96)
    disk(root,(0,0,-1.415),trim,.739,.105,.94)
    disk(root,(0,0,-1.277),navy,.705,.263,.891)
    disk(root,(0,0,-1.145),sunny,.643,.076)
    stem = [(-1.138,.35),(-1.102,.561),(-1.043,.562),(-.99,.53),
            (-.89,.32),(-.772,.242),(-.62,.206),(-.35,.233),(-.298,.287)]
    rings(root,(0,0,0),gold,[(z,r,r) for z,r in stem])
    disk(root,(0,0,-.539),sunny,.295,.118)
    bowl = [(-.477,.19),(-.367,.352),(-.239,.61),(.041,.838),
            (.384,.959),(1.2,1.037),(1.497,1.101),(1.525,1.092),
            (1.54,1.036),(1.507,.979),(.282,.825),(.049,.664),
            (-.201,.41),(-.236,.073)]
    rings(root,(0,0,0),gold,[(z,r,r) for z,r in bowl],n=72)
    rings(root,(0,0,1.486),sunny,[(.077+.076*sin(i*pi/8),1.054+.093*cos(i*pi/8),
             1.054+.093*cos(i*pi/8)) for i in range(-4,13)],n=72)
    for s, silk in [(-1,red),(1,blue)]:
        tube(root,sunny,[(s*.97,.02,1.283),(s*1.572,.022,1.217),
             (s*1.555,.012,.586),(s*1.25,0,.238),(s*.738,0,.185)],.083)
        bow = place("Pennant",root,pos=(s*1.413,0,.42),angles=(0,-s*13,0))
        cushion(bow,(0,-.092,0),silk,(.16,.128,.145),exponent=.68)
        for k in (-1,1):
            # Each ribbon is a curling strip, built from tilted cross-sections.
            ribbon = place("Streamers",bow,pos=(s*.014,-.079,0),angles=(0,12*k,0))
            rings(ribbon,(0,0,0),silk,[
                (-1.35,.101,.027,s*.242,-.078),(-1.257,.106,.022,s*.171,-.158),
                (-1.045,.079,.065,s*.01,-.225),(-.89,.038,.071,-s*.039,-.115),
                (-.702,.064,.03,-s*.05,.01),(-.456,.117,.027,s*.029,.051),
                (-.197,.124,.027,s*.03,-.004),(0,.109,.024,0,0)],
                exponent=.48,n=24)
    disk(root,(0,-.985,.679),sunny,.574,.192,.93,(82,0,0))
    disk(root,(0,-1.073,.659),navy,.473,.086,.94,(82,0,0))
    star(root,(0,-1.133,.65),ivory,.384,(82-90,0,0))


def compose(scene):
    # Frame the actual evaluated geometry, including the ribbon and trim.
    deps = bpy.context.evaluated_depsgraph_get()
    points = []
    for o in scene.objects:
        if o.type not in ('MESH','CURVE'):
            continue
        model = o.evaluated_get(deps)
        data = model.to_mesh()
        points.extend(model.matrix_world @ v.co for v in data.vertices)
        model.to_mesh_clear()
    left, right = min(v.x for v in points), max(v.x for v in points)
    bottom, top = min(v.z for v in points), max(v.z for v in points)
    cam = bpy.data.cameras.new("Front")
    cam.type = "ORTHO"
    cam.ortho_scale = max(right-left,top-bottom)/.92
    scene.camera = place("Camera",None,cam,((left+right)/2,-16,(bottom+top)/2),(90,0,0))
    for label, pos, watts, span, tint in [
        ("Window",(-3.2,-4.25,5.75),705,4.2,(1,.89,.83)),
        ("Fill",(3.4,-3.85,.85),241,4,(.85,.85,1)),
        ("Rim",(1,2.4,4.8),815,3,(1,.78,1)),
        ("Bounce",(-2,-3,-3),89,3.8,(1,.64,.41)),
        ("Reflection",(-4,.85,.67),115,2.7,(.88,.89,1))]:
        lamp = bpy.data.lights.new(label,'AREA')
        lamp.shape = 'DISK'
        lamp.size, lamp.energy, lamp.color = span, watts, tint
        light = place(label,None,lamp,pos)
        light.rotation_euler = (-Vector(pos)).to_track_quat('-Z','Y').to_euler()


def animate(scene, model, output):
    # Short loops with matching first and last poses. Render in 3D so the
    # ribbons, seams and lighting follow the actual orientation of the prop.
    scene.cycles.samples = 10
    scene.render.use_persistent_data = True
    scene.render.resolution_x = scene.render.resolution_y = 192
    root = scene.objects[{"sofa":"Loveseat","duel":"Fist bump","trophy":"Champion"}[model]]
    rest = {o: (o.location.copy(),o.rotation_euler.copy()) for o in root.children_recursive + [root]}
    with TemporaryDirectory() as work:
        for index in range(36):
            t = index / 35
            envelope = sin(pi*t)**2
            for obj,(pos,rot) in rest.items():
                obj.location, obj.rotation_euler = pos, rot
                obj.scale = (1,1,1)
            if model == "duel":
                # A backswing, a short padded collision and a smaller recoil.
                pull = .33*sin(pi*min(t/.43,1))**2 + .12*sin(pi*min(1,max(0,(t-.43)/.43)))**2
                hit = max(0,1-abs(t-.43)/.09)
                root.scale = (1 - .24*pull,)*3
                for obj in root.children:
                    if obj.name.startswith("Glove"):
                        side = copysign(1, obj.location.x)
                        obj.location.x += side*(pull - .055*hit)
                        obj.location.z -= .34*pull
                        obj.rotation_euler.y += radians(side*52*pull)
                        obj.scale.z = 1-.07*hit
                    else:
                        obj.scale = (max(.01,1-3*pull)+.26*hit,)*3
                        obj.location.z += .14*hit
            elif model == "sofa":
                # The cushion launches as the sofa rebounds, then lands twice.
                lift = max(0,1-((t-.41)/.235)**2) + .28*max(0,1-((t-.75)/.105)**2)
                sink = sum(a*max(0,1-((t-b)/.09)**2) for a,b in [(.09,.12),(.08,.645),(.025,.86)])
                root.scale.z = 1-sink
                root.location.z -= 1.18*sink
                root.rotation_euler.y += radians(3.2*sin(4*pi*t)*envelope)
                pad = scene.objects["Saffron"]
                pad.location.z += .82*lift
                pad.location.x += .19*lift
                pad.rotation_euler.y += radians(30*lift)
                pad.rotation_euler.z += radians(-18*lift)
            else:
                root.scale = (1 - .07*envelope,)*3
                root.rotation_euler.z += 2*pi*t*t*(3-2*t)
                root.rotation_euler.y += radians(12*envelope)
                root.location.z += .14*envelope
                for piece in root.children:
                    if piece.name.startswith("Pennant"):
                        side = copysign(1, piece.location.x)
                        piece.rotation_euler.x -= radians(side*42*envelope)
                        piece.rotation_euler.y -= radians(side*(7+5*sin(6*pi*t))*envelope)
            scene.render.filepath = str(Path(work) / f'{index:02}.png')
            bpy.ops.render.render(write_still=True)
        sheet = Path(work) / "sheet.png"
        subprocess.run(["ffmpeg","-v","error","-i",str(Path(work)/"%02d.png"),
                        "-vf","format=rgba,tile=6x6","-frames:v","1",sheet], check=True)
        subprocess.run(["cwebp","-quiet","-q","85","-m","5",sheet,
                        "-o", output/("motion_"+model+".webp")], check=True)


def render(builder, output, preview, motion):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.world = bpy.data.worlds.new("Studio")
    scene.world.color = (.28,.24,.41)
    scene.render.engine = 'CYCLES'
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.resolution_percentage = 100
    scene.render.resolution_x = scene.render.resolution_y = 360 if preview else 512
    scene.render.threads_mode = 'FIXED'
    scene.render.threads = 6
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.use_denoising = True
    scene.cycles.samples = 8 if preview else 48
    scene.view_settings.view_transform = 'Khronos PBR Neutral'
    builder()
    compose(scene)
    if motion:
        return animate(scene, builder.__name__, output)
    path = output/("play-"+builder.__name__+".png")
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    subprocess.run(["cwebp","-quiet","-q","92","-m","6",path,"-o",path.with_suffix(".webp")],check=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('output', type=Path)
    parser.add_argument('--preview', action='store_true')
    parser.add_argument('--motion', action='store_true', help='Render animated sheets instead of stills')
    parser.add_argument('--only', choices=['sofa','duel','trophy'])
    options = parser.parse_args()
    target = options.output.resolve()
    target.mkdir(parents=True,exist_ok=True)
    for model in (sofa,duel,trophy):
        if not options.only or model.__name__ == options.only:
            render(model,target,options.preview,options.motion)
