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

purple = mat("Plum velvet", "822CC8", .23)
violet = mat("Violet", "943DD7", .19)
orchid = mat("Iris", "6B1BB9", .14)
brow = mat("Brows", "64229C", .1)
cream = mat("Porcelain", "FFF0DE", .12)
blush = mat("Cheeks", "FF77A0", .12, light=.12)
heart = mat("Heart", "C076DE", .1)
white = mat("Eye", "FFFDFB", gloss=.36)
ink = mat("Eyelid", "32172D")
dark = mat("Pupil", "271526", gloss=.29)
glint = mat("Catchlight", "FFFFFF", gloss=.22, light=.9)
gold = mat("Marigold", "FFBE02", .035)
banana = mat("Honey", "FFD323", .07)
orange = mat("Feet", "FF8D06", .04)
mouth = mat("Smile", "7C1A2B")
tongue = mat("Tongue", "FF6268", light=.08)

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
    segments,rings = (40,28)
    if options.rig:
        # Reserve the tessellation budget for smooth silhouettes at small sizes.
        if name == "Bib":
            segments,rings = 44,30
        elif name in ("Crown","Body","Bow loop"):
            segments,rings = 32,22
        elif max(r) < .235:
            segments,rings = 14,10
        elif name.startswith(("Covert", "Flight feather", "Ear tuft", "Tail plume")):
            segments,rings = 18,12
        else:
            segments,rings = 20,14
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings)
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
def sweep(name, parent, sections, paint, shape=None):
    n = 12 if options.rig and name in ("Eyebrow", "Smiling eyelid") else 16
    vertices = []
    for x,y,z,ry,rz in sections:
        for i in range(n):
            a = 2*pi*i/n
            point = (x, y+ry*cos(a), z+rz*sin(a))
            vertices.append(shape(*point) if shape else point)
    faces = [list(range(n-1,-1,-1))]
    for j in range(len(sections)-1):
        for i in range(n):
            k, m = j*n+i, j*n+(i+1)%n
            faces.append((k,m,m+n,k+n))
    faces.append(list(range(len(vertices)-n,len(vertices))))
    return mesh(name,parent,vertices,faces,paint)

def soften(q,p=.84):
    return math.copysign(abs(q)**p,q)

# A narrow end followed by a broad cushion, with the barb curved away
# from the other feathers. Use one continuous surface, even at the root.
def feather(name, boss, side, at, size, angle, paint, curl=0, taper=0):
    def plume(x, y, z):
        return x, y*(1-taper*side*x), z*(1-taper*side*x) + curl*x*x*x*side
    return ball(name, boss, at, size, paint, (0,-side*angle,0), plume)

body = group("Flight")
ball("Body",body,(0,0,-.685),(1.035,.82,.962),purple,
     shape=lambda x,y,z:(x*(1-.09*z),y,z))
ball("Bib",body,(0,-.48,-.855),(.799,.444,.744),cream)

# A single, gently raised heart follows the breast, including its lower tip.
# Catmull-Clark smooths the two lobes into the point without any overlapping seams.
def applique():
    rim = [(0,.086),(.045,.171),(.12,.225),(.211,.23),(.295,.19),
           (.344,.11),(.34,0),(.27,-.11),(.11,-.242),(0,-.334)]
    outline = rim + [(-x,z) for x,z in rim[-2:0:-1]]
    pts, faces = [], []
    n = len(outline)
    for k,(radius, depth) in enumerate(((.25,.018),(.7,.018),(.94,.014),(1,.009),(1.01,-.015))):
        for j,(x,z) in enumerate(outline):
            x,z = x*radius, z*radius-.855
            y = -.48-.444*math.sqrt(1-(x/.799)**2-((z+.855)/.744)**2)
            pts.append((x,y-depth,z))
            if k:
                a,b=(k-1)*n+j, (k-1)*n+(j+1)%n
                faces.append((a,b,b+n,a+n))
    faces.append(list(reversed(range(n))))
    mesh("Heart",body,pts,faces,heart)
applique()
ball("Tail centre",body,(0,.641,-1.2),(.215,.15,.476),orchid,(-34,0,0))
# Overlapping coverts give the shoulders a finished silhouette on the turn.
for j in range(5):
    x = (j-2)*.24
    z = -.583+.126*abs(j-2)
    y = .783*math.sqrt(1-(x/1.035)**2-((z+.685)/.962)**2)
    ball("Mantle",body,(x,y,z),(.136,.07,.217),violet,(0,-x*17,-x*51))
head=group("Look",body,(0,-.018,.572))
ball("Crown",head,(0,0,0),(1.283,.947,.976),purple,
     shape=lambda x,y,z:(soften(x,.94)*(1-.13*z),y,soften(z,.92)))

# One heart-shaped facial ruff wraps around the skull. The bridge underneath
# the bill is continuous, so no seam opens up in profile or when the eyes close.
cheekline = [
    (0,   -.914, -.233, .183, .411),
    (.085,-.911, -.221, .185, .438),
    (.175,-.9,   -.108, .198, .546),
    (.28, -.869, -.022, .223, .628),
    (.48, -.821,  .032, .247, .652),
    (.68, -.763,  .048, .244, .611),
    (.875,-.677,  .048, .218, .513),
    (1.04,-.576,  .031, .172, .36),
    (1.102,-.54,  .022, .105, .208),
    (1.126,-.51,  .022, .015, .034),
]
sweep("Heart-shaped mask",head,[(-x,*p) for x,*p in cheekline[:0:-1]]+cheekline,cream)
wings, feet, eyes, brows, lids, gazes = [], [], [], [], [], []
for s,side in [(-1,"L"),(1,"R")]:
    # The longer tip sweeps upward. The shorter two fold underneath it.
    for j in range(3):
        feather("Ear tuft "+side, head,s,(s*(.923+.057*j),.025,.654-.176*j),
                (.511-.082*j,.214-.026*j,.237-.013*j), 28-9*j,
                [violet,purple,orchid][j],.53-.11*j,.18)
    ball("Crest "+side,head,(s*.14,-.342,.941+.021*s),
         (.102,.132,.231+.02*s),violet,(0,s*48,0),
         lambda x,y,z:(x*(1+.28*z),y,z))
    eye=group("Blink "+side,head,(s*.482,-.993,.012))
    eye.rotation_euler.z = radians(s*16)
    eyes.append(eye)
    ball("Liner",eye,(0,.006,.024),(.402,.15,.435),ink)
    ball("Eye white",eye,(0,-.016,0),(.394,.165,.421),white)
    globe=group("Gaze "+side,eye)
    gazes.append(globe)
    ball("Pupil",globe,(0,0,0),(.259,.095,.298),dark)
    ball("Glint",globe,(.076,-.084,.126),(.07,.025,.07),glint)
    ball("Glint small",globe,(-.087,-.082,-.125),(.022,.015,.022),glint)
    lid=group("Wink "+side,head,(s*.481,-1.073,.015))
    lid.rotation_euler.z = radians(s*16)
    lids.append(lid)
    sweep("Smiling eyelid",lid,[(-.303,.032,-.025,.01,.012),(-.176,-.04,.066,.032,.039),
          (0,-.061,.124,.044,.055),(.176,-.04,.066,.032,.039),(.303,.032,-.025,.01,.012)],ink)
    browbone=group("Brow "+side,head,(s*.505,-.676,.637))
    browbone.rotation_euler.z = radians(s*20)
    brows.append(browbone)
    browline=[(-.269,.014,-.056,.023,.032),(-.215,-.04,.024,.173,.1),
              (-.06,-.063,.09,.203,.108),(.103,-.042,.088,.164,.08),
              (.221,-.018,.027,.119,.043),(.268,-.004,-.027,.007,.01)]
    sweep("Eyebrow",browbone,browline if s>0 else [(-x,*p) for x,*p in browline[::-1]],brow)
    ball("Rouge",head,(s*.815,-.928,-.365),(.2,.098,.142),blush,(0,-s*6,s*26))

    # From the leading edge down to the trailing edge: a curved fan of
    # unequal feathers with a second layer of soft coverts over the roots.
    wing=group("Wing "+side,body,(s*.677,.058,-.227))
    wings.append(wing)
    ball("Wing base",wing,(s*.544,0,-.082),(.677,.238,.405),purple,(0,s*6,0))
    for j,(x,z,length,height,angle) in enumerate([
        (.838,.178,.624,.21,14),(.919,-.05,.582,.237,2),
        (.88,-.28,.504,.209,-12),(.748,-.46,.421,.176,-24),
        (.56,-.52,.332,.154,-37)]):
        feather("Flight feather "+side,wing,s,(s*x,-.094+.053*j,z),
                (length,.172,height),angle,[violet,violet,purple,purple,orchid][j],.24-.035*j,.09)
    for j in range(2):
        feather("Covert "+side,wing,s,(s*(.62-.168*j),-.178,-.146-.203*j),
                (.433-.061*j,.139,.166),-14-19*j,purple,.22,.025)
    ball("Tail plume "+side,body,(s*.202,.663,-1.154),
         (.157,.159,.383),violet,(-35,-s*22,0))
    foot=group("Foot "+side,body,(s*.385,-.452,-1.42))
    feet.append(foot)
    # Loft a single silhouette through the heel and three rounded toes.
    # The two shallow valleys continue across the sole on a forward kick.
    toes = [(0,-.016,-.223,.192,.301),(.041,-.015,-.217,.192,.294),
            (.079,-.014,-.194,.164,.25),(.097,.002,-.107,.143,.15),
            (.121,-.016,-.183,.152,.206),(.156,-.02,-.232,.159,.217),
            (.206,-.02,-.269,.126,.159),(.245,-.02,-.304,.083,.086),
            (.253,-.02,-.312,.023,.024)]
    sweep("Foot",foot,[(-x,*p) for x,*p in toes[:0:-1]]+toes,orange,
          shape=lambda x,y,z:(x*(1-.82*z),y+.24*z,z))

# The lower mandible cups the inside of the mouth. The golden upper bill
# has a curved ridge and a lower edge that rises towards both corners.
bill=group("Beak",head,(0,-1.076,-.131))
def jaw(x,y,z):
    return x*(1+.49*z),y,z
ball("Jaw",bill,(0,-.019,-.088),(.259,.184,.317),orange,shape=jaw)
ball("Smile",bill,(0,-.112,-.079),(.211,.111,.251),mouth,shape=jaw)
ball("Tongue",bill,(0,-.19,-.204),(.118,.05,.101),tongue)
sweep("Upper bill",head,[(-.288,-.116,.122,.014,.014),(-.245,-.133,.096,.081,.048),
      (-.126,-.164,.141,.174,.127),(0,-.175,.166,.235,.174),
      (.126,-.164,.141,.174,.127),(.245,-.133,.096,.081,.048),(.288,-.116,.122,.014,.014)],gold,
      shape=lambda x,y,z:(x,y-1.076,z-.131))

# Fold the ribbon itself where the knot pulls it in. The two valleys read
# at icon size, without stacked primitives intersecting as the bow swings.
bow = group("Bow",body,(0,-.922,-.252))
for s in (-1,1):
    def loop(x,y,z):
        along = s*x
        crease = math.exp(-((abs(z)-.32)/.21)**2)
        return soften(x,.77),soften(y,.81)*(1+.18*along)+.275*crease*(1-along),soften(z,.78)*(1+.62*along)
    ball("Bow loop",bow,(s*.403,0,0),(.359,.212,.31),gold,(0,s*4,s*6),loop)
ball("Bow knot",bow,(0,-.146,0),(.171,.152,.19),banana,
     shape=lambda x,y,z:(soften(x,.75),y,soften(z,.76)))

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

def ease_in_out(t, start, end):
    return .5 - .5*cos(pi * min(1., max(0., (t-start)/(end-start))))

def beat_at(t, start, peak, end):
    if t < peak:
        return ease_in_out(t, start, peak)
    return 1 - ease_in_out(t, peak, end)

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
    body.scale = (1,1,1)
    body.location = (sway*.06,0,.012 + u*.105+sway*.072)
    body.rotation_euler = (radians(1-7*u),radians(-8+12*u + 6*sway),
                            radians(5 - 10*u + 8*sway))
    head.rotation_euler = (radians(2+9*sway),radians(-6+u*4-12*sway),
                           radians(-3+u*10-8*sway))
    bow.location.z = -.252
    bow.rotation_euler.y = radians(sway*16)
    if peek:
        # Glance at the play button to the left, dip, blink, and return.
        # The first and last frames use the neutral pose shared by all clips.
        beat = sin(4*pi*t - .8)*u
        body.location = (-.075*u, 0, .012+.085*u+.071*beat)
        body.rotation_euler = (radians(1-3*u), radians(-8+4*u), radians(5-11*u))
        head.rotation_euler = (radians(2+5*u+4*sway), radians(-6-7*u+6*sway), radians(-3-15*u))
        bow.rotation_euler.y = radians(8*beat)
    # Sleep holds its last frame until the next interaction. The other clips
    # start and finish in the common standing pose.
    ease = (1 - cos(pi * min(1, t*1.35)))*.5
    duck = ease if sleep else u
    rapid = sin(8*pi*t)*u
    bill.scale=(1,1,1)
    if spin:
        # Wind up in the opposite direction. Turn in the air, brake with
        # both wings, then bounce back onto one foot. A slight retreat at
        # the apex keeps the tips of the crown inside the square camera.
        load = beat_at(t, 0, .14, .26)
        flight = max(0., 1-((t-.415)/.266)**2)
        turn = ease_in_out(t, .14, .685)
        landing = beat_at(t, .58, .69, .81)
        bounce = beat_at(t, .695, .825, 1)
        tuck = beat_at(t, .245, .433, .598)
        launch = beat_at(t, .115, .265, .397)
        brake = beat_at(t, .439, .595, .717)
        settle = beat_at(t, .65, .76, .9)
        squash = .123*load + .143*landing
        body.scale = (1+.025*load-.07*flight, 1-.07*flight, 1-squash-.094*flight)
        body.location = (-.11*load+.11*launch-.075*brake,0,
                         .012-.237*load+.502*flight-.216*landing+.118*bounce)
        yaw = 360*turn - 32*beat_at(t,0,.14,.42) + 23*beat_at(t,.418,.662,.83) - 6*bounce
        body.rotation_euler = (radians(1+11*load-14*launch+7*landing),
                               radians(-8+19*load+23*launch-15*tuck-9*brake+15*landing-5*bounce),
                               radians(5+yaw))
        # The gaze leads the shoulders into the turn. Bow and toes follow
        # through a little later, even after the body touches down.
        head.rotation_euler = (radians(2+2*load-8*launch+3*landing-3*bounce),
                               radians(-6+10*load+6*launch+13*tuck-7*brake+11*settle),
                               radians(-3+12*load+20*launch-14*tuck+21*brake-17*landing))
        bow.location.z -= .082*(load+landing)
        bow.rotation_euler.y = radians(16*load-30*launch+29*brake-18*settle+6*bounce)
        bill.scale=(1,1,1-.6*load+.11*brake-.27*landing)
        plant = ease_in_out(t,0,.165) - ease_in_out(t,.688,.824)
    if sleep or shy:
        body.location=(.06*duck,0,.012-.105*duck+.028*sway)
        body.rotation_euler=(radians(1-5*duck),radians(-8+8*duck),radians(5-10*duck))
        head.rotation_euler=(radians(2+13*duck),radians(-6+(21 if sleep else -11)*duck),
                             radians(-3+((5 if sleep else -18)*duck)))
        bill.scale=(1-.076*duck,1,1-(.864 if sleep else .48)*duck)
    if cheer:
        body.location=(.12*sway,0,.012+.21*u-.09*rapid)
        body.rotation_euler=(radians(1-8*u),radians(-8+8*u+17*sway),radians(5+11*sway))
        head.rotation_euler=(radians(2-9*u+7*rapid),radians(-6-11*sway),radians(-3+7*sway))
        bill.scale=(1+.09*u,1,1+.11*u)
    if worry:
        body.location=(.055*rapid,0,.012+.045*u+.045*rapid)
        body.rotation_euler=(radians(1-5*u),radians(-8+6*u+6*rapid),radians(5-3*u))
        head.rotation_euler=(radians(2-6*u),radians(-6+6*sway),radians(-3+23*sway))
        bill.scale=(1-.11*u,1,1-.76*u)
    # Only the jaw moves. Close it against the fixed ridge, including on the sleepy pose.
    bill.location.z = -.131 + .16*(1-bill.scale.z)
    if peek:
        bill.scale=(1-.08*u, 1, 1-.28*u)
        bill.location.z += .05*u
    for i,side in enumerate((-1,1)):
        # Open the silhouette on applause: keep the tips clear of the ears.
        fan = u if cheer else 0
        wings[i].location = (side*(.677+.151*fan),.058,-.227+.208*fan)
        wings[i].rotation_euler = (radians(2-15*sway),
            radians(-side*(14 + (23 if i else -17) +
                (18*u + 19*salute if i else -u*9-11*salute))),radians(-side*(12+sway*19)))
        feet[i].rotation_euler = (radians((-7 if i else -152) + u*(-95 if i else 125)+16*sway),
                                  radians(-side*(17+6*sway)), radians(side*10 + (1-i)*18*(1-u)))
        blink = .05*max(0,1-abs(t-.75)/.067) if i else max(0,1-abs(t-.42)/.1)
        if spin:
            fan = launch+brake
            rest = 37 if i else -3
            reach = (1-load)*(1-tuck)*(1-fan)*(1-landing)*(1-bounce)
            lift = rest*reach - 44*load + 44*launch - 48*tuck + 34*brake - 27*landing
            wings[i].location = (side*(.677+.122*fan),.058,-.227+.165*fan)
            wings[i].rotation_euler = (radians(2+12*load-17*fan),
                radians(-side*(lift+(48 if i else 18)*bounce)),
                radians(-side*(12+26*load+40*tuck+12*landing)-13*launch))
            feet[i].rotation_euler.x = radians(-7+11*plant-135*flight if i else -152+130*plant+28*flight)
            feet[i].rotation_euler.z = radians(side*(10+25*flight)+(1-i)*18)
            blink = beat_at(t,.073,.14,.196)
            if not i:
                blink += beat_at(t,.687,.786,.881)
        if peek:
            wings[i].rotation_euler = (radians(2-5*beat),
                radians(-side*((37 if i else -3)+13*sway)), radians(-side*(12+4*u)))
            feet[i].rotation_euler.x = radians((-7 if i else -152) + (9 if i else 24)*u-6*sway)
            feet[i].rotation_euler.z = radians(side*10 + (1-i)*18)
            blink = max(0, 1-abs(t-.685)/.073)
        if sleep or shy or cheer or worry:
            rest = 37 if i else -3
            lift = (38+14*rapid)*u if cheer else (-43+10*rapid)*duck if worry else -44*duck
            wings[i].rotation_euler=(radians(2+5*sway),radians(-side*(rest*(1-duck)+lift)),
                                      radians(-side*(12+((43 if worry else 18)*duck))))
            feet[i].rotation_euler.x = radians((-7 if i else -152) + (11 if i else 137)*duck + 20*rapid)
            feet[i].rotation_euler.z = radians(side*10 + (1-i)*18)
            if sleep: blink = min(1,max(0,(t-.23)*5))
            elif cheer: blink = min(1, u*1.55)
            elif shy: blink = min(1, u*1.22)
            else: blink = max(0,1-abs(t-.64)/.066)
        lids[i].rotation_euler.y = pi if sleep or shy else 0
        closed = min(1, blink * 1.48)
        # Eye and lid use the same cutoff, so there is always a readable
        # expression even when the GPU samples between two keyframes.
        shut = closed >= .75
        # Slide the eye behind the mask as it closes. Keeping its width
        # through the handoff avoids shrinking a pupil into a lone black dot.
        eyes[i].scale = (1,.15,.001) if shut else (1,1,1-closed)
        eyes[i].location.y = -.791 if shut else -.993
        lids[i].scale = (1,1,1) if shut else (.001,)*3
        shift = -.082*u if peek else (.044*sway if spin or worry else -.026*sway)
        gaze = -.046*u if peek else .032*u if worry else -.033*u if shy else .009*sway
        gazes[i].location = (-side*.059+shift,-.153,-.029+gaze)
        brows[i].location.z = .656 + u*.022 + side*.046*sway - .029*blink
        brows[i].rotation_euler.y = radians(side*(-9+blink*10)-8*sway)
        if worry or shy:
            brows[i].rotation_euler.y += radians(side*37*u)
        # A kick carries the ankle forward as the toes turn up. Without
        # this arc they would fold into the breast halfway through a wave.
        kick = min(1.,max(0.,-feet[i].rotation_euler.x / radians(152)))
        feet[i].location = (side*(.386+.16*kick),-.39-.405*kick+.071*sin(pi*kick),
                            -1.368-.23*kick+.079*sin(pi*kick))
    for o in [body,head,bow,bill,*gazes,*eyes,*lids,*feet,*wings,*brows]:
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
    def finish(paint):
        if paint == glint: return 1.
        if paint == cream: return .12
        if paint == dark: return .85
        if paint == white: return .65
        if paint in (gold,banana,orange,brass,gem): return .36
        return 0.
    def dye(part, point, rgb):
        # Local washes stay attached when a wing swings. Keep broad gradients
        # around joints, never a frozen imprint of a neighbouring moving part.
        x,y,z = point
        if part.parent == body:
            neck = max(0,min(1,(z+.827)/.54))
            return (rgb[0]*(1-.155*neck),rgb[1]*(1-.23*neck),rgb[2]*(1-.125*neck))
        if part.parent == head and part.data.materials[0] == cream:
            # Warm lower cheeks, with a little light under the brows.
            low = max(0,min(1,.4-z))
            return (rgb[0],rgb[1]-.038*low,rgb[2]-.022*low)
        if part.parent == bow:
            fold = max(0,1-abs(x)/.64) if part.data.materials[0] == gold else 0
            return rgb[0],rgb[1]*(1-.155*fold),rgb[2]
        if part.parent in wings:
            root = max(0,1-abs(x)/1.17)
            return tuple(c*(1-.246*root) for c in rgb)
        return rgb
    write_rig(out/'owl.bin', sc,
              [body,head,bow,bill,*wings,*feet,*eyes,*lids,*brows,*gazes],
              [hat,pin], material=finish, pigment=dye)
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
