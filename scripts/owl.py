# Build the original Who's Wiser? mascot. Requires Blender 4.5 (bpy) and Python 3.11.
# Run: python scripts/owl.py /path/to/output [--preview]
import argparse
import math
from math import cos, sin, pi, radians
from pathlib import Path
import bpy
from mathutils import Vector

args = argparse.ArgumentParser()
args.add_argument('output', type=Path)
args.add_argument('--preview', action='store_true')
args.add_argument('--rig', action='store_true', help='Export the realtime rig, without rendering any frames')
options = args.parse_args()
out = options.output.resolve()
out.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.name = 'Who’s Wiser • Flight'
sc.render.engine = 'CYCLES'
sc.render.film_transparent = True
sc.render.image_settings.file_format = 'PNG'
sc.render.image_settings.color_mode = 'RGBA'
sc.render.resolution_percentage = 100
sc.render.fps = 18
sc.render.threads_mode = 'FIXED'
sc.render.threads = 8
sc.cycles.max_bounces = 3
sc.cycles.diffuse_bounces = 2
sc.cycles.use_denoising = True
sc.cycles.use_adaptive_sampling = True
sc.cycles.adaptive_threshold = .08
sc.render.use_persistent_data = True
sc.view_settings.view_transform = 'Khronos PBR Neutral'
sc.world = bpy.data.worlds.new("pearl")
sc.world.use_nodes = True
sc.world.node_tree.nodes.get('Background').inputs[0].default_value = (.61, .52, .78, 1)
sc.world.node_tree.nodes.get('Background').inputs[1].default_value = .38

def color(c):
    return tuple((v / 12.92 if v <= .04045 else ((v+.055)/1.055)**2.4)
                 for v in (int(c[i:i+2],16)/255 for i in [0,2,4]))+(1,)

def mat(name, code, velvet=0, gloss=.54, light=0):
    a = bpy.data.materials.new(name)
    a.use_nodes = True
    p = a.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = a.diffuse_color = color(code)
    p.inputs['Roughness'].default_value = gloss
    p.inputs['Specular IOR Level'].default_value = .18
    p.inputs['Sheen Weight'].default_value = velvet
    p.inputs['Sheen Roughness'].default_value = .63
    if light:
        p.inputs['Emission Color'].default_value = color(code)
        p.inputs['Emission Strength'].default_value = light
    return a

purple = mat("Plum velvet", "882AD2", .23)
violet = mat("Violet", "9D40E2", .19)
orchid = mat("Iris", "6B1BB0", .14)
brow = mat("Brows", "5E1C90", .1)
cream = mat("Porcelain", "FFF0D7", .12)
blush = mat("Cheeks", "FF739D", .12, light=.12)
heart = mat("Heart", "D285ED", .1)
white = mat("Eye", "FFFDF6", gloss=.36)
ink = mat("Eyelid", "32172D")
dark = mat("Iris", "211425", gloss=.29)
glint = mat("Catchlight", "FFFFFF", gloss=.22, light=.9)
gold = mat("Marigold", "FFCF00", .035)
banana = mat("Honey", "FFDC1D", .07)
orange = mat("Feet", "FF930B", .04)
mouth = mat("Smile", "731229")
tongue = mat("Tongue", "FF6460", light=.08)

def place(o, name, parent, pos, paint=None, angles=(0,0,0)):
    o.name = name
    o.parent = parent
    o.location = pos
    o.rotation_euler = tuple(map(radians,angles))
    if paint:
        o.data.materials.append(paint)
        for f in o.data.polygons:
            f.use_smooth = True
    return o

def group(name, parent=None, pos=(0,0,0)):
    o = bpy.data.objects.new(name, None)
    sc.collection.objects.link(o)
    o.empty_display_type = 'PLAIN_AXES'
    o.empty_display_size = .12
    return place(o,name,parent,pos)

def ball(name, boss, xyz, r, paint, angles=(0,0,0), shape=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20 if options.rig else 36,ring_count=13 if options.rig else 22)
    o = bpy.context.object
    for v in o.data.vertices:
        x,y,z = v.co
        if shape:
            x,y,z = shape(x,y,z)
        v.co = x*r[0],y*r[1],z*r[2]
    return place(o,name,boss,xyz,paint,angles)

def mesh(name, parent, vertices, faces, paint, level=2):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices,[],faces)
    data.update()
    o = bpy.data.objects.new(name,data)
    sc.collection.objects.link(o)
    place(o,name,parent,(0,0,0),paint)
    if level:
        smooth = o.modifiers.new("Soft edges",'SUBSURF')
        smooth.levels = smooth.render_levels = 1 if options.rig else level
    return o

# Cross-sections are listed from left to right with x,depth,z and two radii.
def sweep(name, parent, sections, paint):
    n = 16
    vertices = []
    for x,y,z,ry,rz in sections:
        for i in range(n):
            a = 2*pi*i/n
            vertices.append((x, y+ry*cos(a), z+rz*sin(a)))
    faces = [list(range(n-1,-1,-1))]
    for j in range(len(sections)-1):
        for i in range(n):
            k, m = j*n+i, j*n+(i+1)%n
            faces.append((k,m,m+n,k+n))
    faces.append(list(range(len(vertices)-n,len(vertices))))
    return mesh(name,parent,vertices,faces,paint)

def soften(q,p=.84):
    return math.copysign(abs(q)**p,q)

body = group("Flight")
ball("Body",body,(0,0,-.685),(.975,.77,.94),purple,shape=lambda x,y,z:(x*(1-.09*z),y,z))
ball("Bib",body,(0,-.465,-.782),(.758,.384,.718),cream)
# A little applique, following the rounded tummy. Modelled as three plush pieces.
for s in (-1,1):
    ball("Heart lobes",body,(s*.141,-.838,-.715),(.163,.029,.177),heart,(0,s*21,s*5))
sweep("Heart point",body,[(-.29,-.818,-.75,.004,.015),(-.17,-.845,-.81,.018,.14),
        (0,-.846,-.90,.036,.235),(.17,-.845,-.81,.018,.14),(.29,-.818,-.75,.004,.015)],heart)
ball("Tail centre",body,(0,.699,-1.05),(.121,.168,.407),purple,(-34,0,0))
head=group("Look",body,(0,-.015,.55))
ball("Crown",head,(0,0,0),(1.225,.916,.935),purple,
     shape=lambda x,y,z:(soften(x,.91)*(1-.14*z),y,soften(z,.9)))
wings, feet, eyes, brows, lids, cheeks = [], [], [], [], [], []
for s,side in [(-1,"L"),(1,"R")]:
    for j in range(3):
        length=.61-.128*j
        ball("Ear feather "+side,head,(s*(.87+.066*j),.045,.72-.168*j),
             (.196-j*.014,.151,length), violet if j==0 else purple,
             (0,s*(38+12*j),0),lambda x,y,z:(x*(1-.27*z)+.27*z*z*s,y*(1-.27*z),z))
    ball("Crest",head,(s*.107,-.275,.95),(.083,.106,.213),violet,(0,s*46,0))
    ball("Face disc",head,(s*.495,-.672,.023),(.544,.282,.605),cream,(0,-s*12,s*15))
    eye=group("Blink "+side,head,(s*.486,-.891,.039))
    eyes.append(eye)
    ball("Liner",eye,(0,.002,.025),(.381,.115,.427),ink)
    ball("Eye white",eye,(0,-.019,0),(.38,.141,.415),white)
    globe=group("Gaze "+side,eye,(-s*.035,-.121,-.027))
    ball("Pupil",globe,(0,0,0),(.237,.087,.272),dark)
    ball("Glint",globe,(.075,-.081,.112),(.064,.021,.063),glint)
    ball("Glint small",globe,(-.083,-.077,-.122),(.023,.011,.023),glint)
    lid=group("Wink "+side,head,(s*.486,-1.042,.039))
    lids.append(lid)
    sweep("Smiling eyelid",lid,[(-.303,-.012,-.025,.01,.012),(-.176,-.04,.066,.032,.039),
          (0,-.061,.124,.044,.055),(.176,-.04,.066,.032,.039),(.303,-.012,-.025,.01,.012)],ink)
    browbone=group("Brow "+side,head,(s*.5,-.825,.583))
    brows.append(browbone)
    sweep("Eyebrow",browbone,[(-.247,-.012,-.037,.018,.014),(-.16,-.04,.057,.063,.071),
         (0,-.051,.095,.075,.09),(.16,-.04,.057,.063,.071),(.247,-.012,-.037,.018,.014)],brow)
    cheeks.append(ball("Rouge",head,(s*.772,-.868,-.313),(.173,.095,.124),blush,(0,-s*8,s*26)))
    wing=group("Wing "+side,body,(s*.63,-.007,-.254))
    wings.append(wing)
    ball("Wing base",wing,(s*.532,0,-.09),(.686,.245,.37),purple,(0,s*4,0))
    for j in range(5):
        x=[.85,.94,.906,.8,.666][j]
        z=[.153,-.062,-.267,-.418,-.502][j]
        length=[.59,.537,.454,.373,.296][j]
        ball("Primary "+side,wing,(s*x,-.104+.038*j,z),
             (length,.163,.185-.009*j),[violet,violet,purple,purple,orchid][j],
             (0,s*(-14+j*11),0),lambda x,y,z:(x,y*(1-.21*x*s),z*(1-.23*x*s)))
    # Short rounded tail fan, visible on the turn.
    ball("Tail plume "+side,body,(s*.133,.635,-1.01),
         (.116,.153,.353),violet,(-35,-s*18,0))
    foot=group("Foot "+side,body,(s*.411,-.424,-1.417))
    feet.append(foot)
    ball("Heel",foot,(0,-.035,-.171),(.174,.157,.18),orange)
    for j in (-1,0,1):
        ball("Toe",foot,(.119*j,-.171,-.292+.041*abs(j)),
             (.099,.116,.232-.023*abs(j)),orange,(-10,-j*27,0))
# Bill. Upper ridge and curved lower jaw with a visible smile.
bill=group("Beak",head,(0,-1.018,-.133))
ball("Jaw",bill,(0,0,-.062),(.255,.136,.235),orange,
     shape=lambda x,y,z:(x*(1+.35*z),y,z))
ball("Smile",bill,(0,-.105,-.058),(.217,.074,.194),mouth,
     shape=lambda x,y,z:(x*(1+.44*z),y,z))
ball("Tongue",bill,(0,-.157,-.17),(.112,.034,.065),tongue)
sweep("Upper bill",bill,[(-.265,-.109,.112,.014,.014),(-.17,-.124,.14,.118,.064),
      (0,-.148,.203,.194,.171),(.17,-.124,.14,.118,.064),(.265,-.109,.112,.014,.014)],gold)
bow = group("Bow",body,(0,-.848,-.229))
for s in (-1,1):
    ball("Bow loop",bow,(s*.411,0,0),(.341,.189,.344),gold,shape=lambda x,y,z:(
        soften(x,.77),soften(y,.76)*(1+.19*x*s),soften(z,.76)*(1+.64*x*s)))
    for k in (-1,1):
        ball("Bow fold",bow,(s*.321,-.105,.065*k),(.268,.099,.107),gold,(0,-k*s*16,0))
ball("Bow knot",bow,(0,-.156,0),(.168,.137,.195),banana,
     shape=lambda x,y,z:(soften(x,.72),y,soften(z,.72)))

def look(o):
    o.rotation_euler = (Vector((0,0,0))-o.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(location=(0,-12,.27))
camera = sc.camera = bpy.context.object
camera.data.type = "ORTHO"
camera.data.ortho_scale = 4.65
look(camera)
def softbox(name, xyz, watts, size, tint):
    bpy.ops.object.light_add(type='AREA',location=xyz)
    o = bpy.context.object
    o.name = name
    o.data.shape = 'DISK'
    o.data.size = size
    o.data.energy = watts
    o.data.color = tint
    look(o)
softbox('Key',(-3.2,-4,5.75),620,4.2,(1,.86,.81))
softbox('Fill',(3,-4,.8),255,4,(.84,.85,1))
softbox('Velvet rim',(1,2.4,4.8),795,3,(1,.74,1))
softbox('Bounce',(-2,-3,-3),84,3.8,(1,.64,.41))

# These are children of the skull, including when the owl turns its back.
if options.rig:
    hat = group("Quiz crown",head,(.04,-.15,.79))
    hat.rotation_euler.y = radians(7)
    brass = mat("Polished rims", "FFA216", gloss=.26)
    gem = mat("Ruby", "EE3364", gloss=.16)
    n = 48
    levels = [(.34,0),(.36,.09),(.39,.21),(.43,.285)]
    points = []
    for k,(r,z) in enumerate(levels):
        for j in range(n):
            angle = 2*pi*j/n
            h = z + (.16*(.5+.5*cos(angle*6))**2 if k==3 else 0)
            points.append((r*cos(angle),r*sin(angle),h))
    faces = [(j+n*k,(j+1)%n+n*k,(j+1)%n+n*(k+1),j+n*(k+1))
             for k in range(3) for j in range(n)]
    base = mesh("Crown",hat,points,faces,gold,0)
    base.modifiers.new("Felt lining","SOLIDIFY").thickness=.055
    bevel=base.modifiers.new("Rounded trim","BEVEL")
    bevel.width=.018
    bevel.segments=3
    for j in range(6):
        angle = j*pi/3
        ball("Pearl",hat,(.42*cos(angle),.42*sin(angle),.435),(.055,)*3,banana)
    ball("Band",hat,(0,0,.048),(.39,.39,.09),brass)
    ball("Jewel",hat,(0,-.4,.175),(.091,.057,.096),gem)
if options.rig:
    petals=mat("Coral petals", "FF5485", .12)
    mint=mat("Mint leaf","28BF9D")
    pin=group("Dahlia",head,(-.84,-.63,.65))
    pin.rotation_euler.z=radians(-15)
    for k in (-1,1):
        ball("Leaf",pin,(.27*k,.035,.15),(.127,.07,.29),mint,(0,k*64,0))
    for j in range(7):
        a=j*2*pi/7
        ball("Petal",pin,(.2*sin(a),-.04,.2*cos(a)),(.119,.112,.175),petals,(0,360*j/7,0))
    ball("Flower centre",pin,(0,-.155,0),(.157,.083,.157),banana)

def pose(n):
    spin = 36 < n <= 72
    peek = 72 < n <= 108
    sleep = 108 < n <= 144
    cheer = 144 < n <= 180
    shy = 180 < n <= 216
    worry = n > 216
    t = ((n-1)%36)/35
    u = sin(t*pi)**2
    sway = sin(4*pi*t)*u
    salute = sin(6*pi*t)*u
    turn = (1 - cos(pi * min(1,max(0,(t-.15)/.70))))*.5 if spin else 0
    body.location = (sway*.06,0,.012 + u*(.16 if spin else .13)+sway*.072)
    body.rotation_euler = (radians(1+u*(7 if spin else -7)),radians(-8+16*u + 7*sway),
                            radians(5 - 10*u + 8*sway) + 2*pi*turn)
    head.rotation_euler = (radians(2+9*sway),radians(-4+u*5-17*sway),
                           radians(-3+u*10-8*sway))
    bow.rotation_euler.y = radians(sway*16)
    if peek:
        # Glance at the play button to the left, dip, blink, and return.
        # The first and last frames use the neutral pose shared by all clips.
        beat = sin(4*pi*t - .8)*u
        body.location = (-.075*u, 0, .012+.085*u+.071*beat)
        body.rotation_euler = (radians(1-3*u), radians(-8+4*u), radians(5-11*u))
        head.rotation_euler = (radians(2+8*u+4*sway), radians(-4-9*u+7*sway), radians(-3-15*u))
        bow.rotation_euler.y = radians(8*beat)
    # Sleep holds its last frame until the next interaction. The other clips
    # start and finish in the common standing pose.
    ease = (1 - cos(pi * min(1, t*1.35)))*.5
    duck = ease if sleep else u
    rapid = sin(8*pi*t)*u
    bill.scale=(1,1,1)
    if sleep or shy:
        body.location=(.06*duck,0,.012-.16*duck+.028*sway)
        body.rotation_euler=(radians(1-5*duck),radians(-8+8*duck),radians(5-10*duck))
        head.rotation_euler=(radians(2+20*duck),radians(-4+(21 if sleep else -11)*duck),
                             radians(-3+((5 if sleep else -18)*duck)))
        bill.scale=(1-.24*duck,1,1-.42*duck)
    if cheer:
        body.location=(.12*sway,0,.012+.25*u-.12*rapid)
        body.rotation_euler=(radians(1-8*u),radians(-8+8*u+17*sway),radians(5+11*sway))
        head.rotation_euler=(radians(2-9*u+7*rapid),radians(-4-12*sway),radians(-3+7*sway))
        bill.scale=(1+.09*u,1,1+.11*u)
    if worry:
        body.location=(.055*rapid,0,.012+.045*u+.045*rapid)
        body.rotation_euler=(radians(1-5*u),radians(-8+6*u+6*rapid),radians(5-3*u))
        head.rotation_euler=(radians(2-6*u),radians(-4+6*sway),radians(-3+23*sway))
        bill.scale=(1-.32*u,1,1-.14*u)
    for i,side in enumerate((-1,1)):
        wings[i].rotation_euler = (radians(2-15*sway),
            radians(-side*(13 + (12 if i else -7) + (u*6+28*salute if spin else
                (24*u + 25*salute if i else -u*12-16*salute)))),radians(-side*(12+sway*19)))
        feet[i].rotation_euler = (radians((-8 if i else -105) + u*(-83 if i else 90)+16*sway),
                                  radians(-side*(17+6*sway)), radians(side*10 + (1-i)*18*(1-u)))
        when = .75 if spin or i else .42
        blink = max(0,1-abs(t-when)/(.067 if spin or i else .1))
        if not spin and i==1:
            blink*=.05
        if peek:
            wings[i].rotation_euler = (radians(2-5*beat),
                radians(-side*((25 if i else 6)+13*sway)), radians(-side*(12+4*u)))
            feet[i].rotation_euler.x = radians((-8 if i else -105) + (9 if i else 24)*u-6*sway)
            feet[i].rotation_euler.z = radians(side*10 + (1-i)*18)
            blink = max(0, 1-abs(t-.685)/.073)
        if sleep or shy or cheer or worry:
            rest = 25 if i else 6
            lift = (62+29*rapid)*u if cheer else (-43+10*rapid)*duck if worry else -44*duck
            wings[i].rotation_euler=(radians(2+5*sway),radians(-side*(rest*(1-duck)+lift)),
                                      radians(-side*(12+((43 if worry else 18)*duck))))
            feet[i].rotation_euler.x = radians((-8 if i else -105) + (15 if i else 88)*duck + 20*rapid)
            feet[i].rotation_euler.z = radians(side*10 + (1-i)*18)
            if sleep: blink = min(1,max(0,(t-.23)*5))
            elif cheer: blink = min(1, u*1.55)
            elif shy: blink = min(1, u*1.22)
            else: blink = max(0,1-abs(t-.64)/.066)
        lids[i].rotation_euler.y = pi if sleep or shy else 0
        closed = min(1, blink * 1.48)
        eyes[i].scale = (.001,)*3 if closed>.78 else (1,1,1-closed)
        lids[i].scale = (.001,)*3 if closed<.79 else (1,1,1)
        brows[i].location.z = .631 + u*.037 + side*.044*sway - .068*blink
        brows[i].rotation_euler.y = radians(side*(10+blink*14)-12*sway)
        if worry or shy:
            brows[i].rotation_euler.y -= radians(side*39*u)
        if sleep or shy or cheer or worry:
            cheek = 1+.43*u if shy else 1
            cheeks[i].scale=(cheek,cheek,cheek)
    for o in [body,head,bow,bill,*cheeks,*eyes,*lids,*feet,*wings,*brows]:
        for prop in ['location','rotation_euler','scale']:
            o.keyframe_insert(data_path=prop,frame=n)

sc.frame_start=1
sc.frame_end=252
for f in range(1,sc.frame_end+1):
    pose(f)
sc.timeline_markers.new('Wave',frame=1)
sc.timeline_markers.new('Spin',frame=37)
sc.timeline_markers.new('Peek',frame=73)
sc.timeline_markers.new('Sleep',frame=109)
sc.timeline_markers.new('Cheer',frame=145)
sc.timeline_markers.new('Shy',frame=181)
sc.timeline_markers.new('Worry',frame=217)
sc.frame_set(1)

def render(frame, name, size, samples):
    sc.frame_set(frame)
    sc.render.resolution_x = sc.render.resolution_y = size
    sc.cycles.samples = samples
    sc.render.filepath = str(out / (name+'.png'))
    bpy.ops.render.render(write_still=True)

if options.rig:
    import sys
    sys.path.insert(0,str(Path(__file__).parent))
    from owl_rig import write_rig
    write_rig(out/'owl.bin', sc, [body,head,bow,bill,*wings,*feet,*eyes,*lids,*brows,*cheeks], [hat,pin])
elif options.preview:
    render(1,'pose',500,8)
    for f in [144,158,166,200,234]:
        render(f,'pose'+str(f),304,5)
else:
    sc.render.resolution_x = sc.render.resolution_y = 640
    sc.cycles.samples=24
    bpy.ops.wm.save_as_mainfile(filepath=str(out/'Owl.blend'),compress=True)
    bpy.ops.object.select_all(action='DESELECT')
    body.select_set(True)
    for o in body.children_recursive:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(out/'Owl.glb'),export_format='GLB',use_selection=True,
        export_apply=True,export_animations=True,export_animation_mode='SCENE',
        export_anim_scene_split_object=False,export_frame_range=True)
    render(1,'still',900,24)
