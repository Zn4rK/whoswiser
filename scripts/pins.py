"""Build the small subject models and the two social illustrations. Requires bpy 4.5.

python scripts/pins.py brand [--only film]
No images are rendered. Dimensions below use X across, Z up, Y into the screen.
"""

import argparse
import json
from functools import cache
from math import atan2, cos, sin, pi, radians, sqrt
from pathlib import Path

import bpy
from mathutils import Matrix, Vector, Euler
from modes import place, paint, rings, shape, badge, power
from owl_rig import write_rig


violet, iris, plum = "9560FA", "6536CE", "33204F"
coral, berry, red = "FF7662", "CC2952", "FF3C57"
gold, sun, pale = "FFAE22", "FFD346", "FFF092"
ocean, azure, sky = "085BCE", "29A5FF", "76E5FF"
pine, mint, lime = "02958F", "23D6BA", "A6EC62"
milk, cream, lilac = "FFFEF6", "FFE7BC", "DEC7FF"
brown, caramel = "8C3729", "EE9144"
zero = (0, 0, 0)
models = {}


def model(name):
    def register(func):
        models[name] = func
        return func
    return register


@cache
def color(code):
    return paint(code, code)


def finish(mat):
    return -.84 if mat.name == gold else -.34


def turn(angles):
    return Euler(tuple(map(radians, angles))).to_matrix().to_4x4()


def move(pivot=zero, by=zero, angles=zero, size=1):
    if isinstance(size, (int, float)):
        size = (size,)*3
    return (Matrix.Translation(Vector(pivot) + Vector(by)) @ turn(angles) @
            Matrix.Diagonal((*size, 1)) @ Matrix.Translation(-Vector(pivot)))


def pulse(t, center=.44, spread=.42):
    return cos(.5*pi*min(1, abs(t-center)/spread))**2


def sway(t):
    return sin(2*pi*t)*sin(pi*t)


class Pin:
    def __init__(self, rotation=(7, -5, -10), strength=1):
        self.bones, self.motions = [], []
        self.rotation, self.strength = turn(rotation), strength
        self.base = self.part("Body", lambda t: move())

    def part(self, name, motion):
        joint = place(name, None)
        self.bones.append(joint)
        self.motions.append(motion)
        return joint

    def export(self, out):
        scene = bpy.context.scene
        bpy.context.view_layer.update()
        deps = bpy.context.evaluated_depsgraph_get()
        local = [[] for _ in self.bones]
        for i, bone in enumerate(self.bones):
            for obj in bone.children_recursive:
                if obj.type not in ("MESH", "CURVE"):
                    continue
                evaluated = obj.evaluated_get(deps)
                mesh = evaluated.to_mesh()
                local[i].extend(evaluated.matrix_world @ v.co for v in mesh.vertices)
                evaluated.to_mesh_clear()
        # One gentle common impulse. Individual joints perform the subject's gesture.
        poses = []
        for frame in range(35):
            t = frame/35
            w, h = sway(t)*self.strength, pulse(t)*self.strength
            parent = move(by=(0, 0, .11*h), angles=(-4*h, 6*w, 13*w), size=1+.025*h)
            poses.append([parent @ self.rotation @ motion(t) for motion in self.motions])
        poses.append(poses[0])

        def bounds(pose):
            points = [matrix @ p for matrix, group in zip(pose, local) for p in group]
            xs, zs = [p.x for p in points], [p.z + .0225*p.y for p in points]
            return min(xs), max(xs), min(zs), max(zs)

        left, right, bottom, top = bounds(poses[0])
        x, z = (left+right)/2, (bottom+top)/2
        distance = max(max(x-a, b-x, z-c, d-z) for a,b,c,d in map(bounds, poses))
        scale = 2.325 * min(1.86/max(right-left,top-bottom), .975/distance)
        camera = Matrix.Scale(scale, 4) @ Matrix.Translation((-x,0,-z))
        write_rig(out, scene, self.bones, poses=[[camera @ m for m in pose] for pose in poses],
                  material=finish)


def ball(parent, pos, tint, radius, angles=zero, square=1, n=12):
    x, y, z = radius if isinstance(radius, tuple) else (radius,)*3
    sections = []
    steps = max(4, n//4)
    for i in range(-steps+1, steps):
        a = i*pi/(2*steps)
        w = power(cos(a), square)
        sections.append((z*power(sin(a), square), x*w, y*w))
    return rings(parent, pos, color(tint), sections, angles, square, n=n, smooth=0)


def box(parent, pos, tint, size, angles=zero, bevel=.07):
    x,y,z = size
    result = shape(parent, pos, color(tint),
                 [(i*x,j*y,k*z) for k in (-1,1) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]],
                 [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],
                 angles, bevel=min(bevel,x*.8,y*.8,z*.8))
    if bevel:
        result.modifiers["Edge"].segments = 2
    return result


def plaque(parent, pos, tint, points, thickness=.14, bevel=.035, angles=zero):
    # Front faces point towards -Y. Use a single narrow bevel for small details.
    if sum(x*z1-x1*z for (x,z),(x1,z1) in zip(points,points[1:]+points[:1])) < 0:
        points = list(reversed(points))
    result = badge(parent, pos, color(tint), points, thickness, bevel, angles)
    if bevel:
        result.modifiers["Edge"].segments = 2
    return result


def line(parent, points, tint, width, loop=False):
    data = bpy.data.curves.new(tint, 'CURVE')
    data.dimensions = '3D'
    data.bevel_depth, data.bevel_resolution = width, 1
    data.use_fill_caps = True
    curve = data.splines.new('POLY')
    curve.points.add(len(points)-1)
    curve.use_cyclic_u = loop
    for p, xyz in zip(curve.points, points):
        p.co = (*xyz,1)
    return place(tint, parent, data, color=color(tint))


def star(parent, pos, tint, r, count=5):
    pts = [(-sin(i*pi/count)*r*(.5 if i%2 else 1), cos(i*pi/count)*r*(.5 if i%2 else 1))
           for i in range(count*2)]
    plaque(parent, pos, tint, pts, r*.34, r*.10)


def circle(parent, pos, tint, r, depth, angles=(90,0,0), n=16):
    return rings(parent, pos, color(tint),
                 [(-depth*.5,r*.92,r*.92),(-depth*.32,r,r),(depth*.32,r,r),
                  (depth*.5,r*.92,r*.92)], angles, n=n, smooth=0)


def arc(parent, pos, tint, radius, width, start, end, steps=14):
    x,y,z = pos
    line(parent, [(x+radius*cos(a), y, z+radius*sin(a))
                  for a in (radians(start+(end-start)*i/steps) for i in range(steps+1))],
         tint, width, loop=False)


def flash(pin, pos, r=.23):
    joint = pin.part("Spark", lambda t: move(pos, angles=(0, 55*pulse(t), 0),
                                             size=1+.55*pulse(t)-.44*pulse(t,.78,.2)))
    star(joint, pos, sun, r, 4)


def wink(pin, pos, dx, radius, eye=plum):
    x,y,z = pos
    eyes = pin.part("Blink", lambda t: move(pos, size=(1,1,1-.93*pulse(t,.45,.12))))
    for s in (-1,1):
        ball(eyes, (x+s*dx,y,z), eye, (radius,.068,radius*1.14), n=10)
        ball(eyes, (x+s*dx-radius*.25,y-.063,z+radius*.32), milk, radius*.31, n=8)


@model("friends")
def partners():
    pin = Pin((4,-3,-5), .55)
    for s, body, face in [(-1, violet, mint),(1, coral, sun)]:
        x = s*.82
        def wave(t, s=s):
            hop = pulse(t,.41+s*.075,.32)
            return move((s*.82,0,-.8), (0,0,.30*hop), (0,-s*6*hop, -s*14*hop))
        player = pin.part("Player", wave) if s == 1 else pin.base
        if s == -1:
            pin.motions[0] = wave
        ball(player,(x,0,-.84),body,(.83,.56,.63),square=.66,n=20)
        ball(player,(x,-.06,.39),face,(.77,.68,.79),n=20)
        for side in (-1,1):
            ball(player,(x+side*.27,-.702,.44),plum,(.085,.06,.133))
            ball(player,(x+side*.435,-.626,.23),red,(.112,.04,.063))
        arc(player,(x,-.732,.30),plum,.155,.037,206,334,8)
        ball(player,(x-s*.41,-.5,-.4),cream,(.26,.21,.23))
    flash(pin,(0,-.06,1.35),.28)
    return pin


@model("code")
def tickets():
    pin = Pin((5,-10,-10), .55)
    for layer, tint in [(1,sun), (0,violet)]:
        pivot = (-1,0,-.7)
        part = pin.base if not layer else pin.part("Stub", lambda t: move(
            pivot, by=(.08, .35, .29), angles=(0, -8-17*pulse(t),-4)))
        pts = [(-1.68,1.06),(1.68,1.06),(1.68,.24),(1.52,.17),(1.47,0),
               (1.52,-.17),(1.68,-.24),(1.68,-1.06),(-1.68,-1.06),(-1.68,-.24),
               (-1.52,-.17),(-1.47,0),(-1.52,.17),(-1.68,.24)]
        plaque(part,zero,tint,pts,.27,.11)
    for i in range(-2,3):
        box(pin.base,(.78,-.145,.381*i),iris,(.044,.045,.112),bevel=.03)
    for s in (-1,1):
        box(pin.base,(-.39+s*.315,-.17,0),milk,(.108,.066,.70),(0,13,0))
        box(pin.base,(-.39,-.18,s*.263),milk,(.71,.067,.11))
    star(pin.base,(1.13,-.17,.54),pale,.18,4)
    return pin



@model("rymden")
def planet():
    pin = Pin((10, -23, -5))
    ball(pin.base, zero, violet, 1.18, n=24)
    for z, size, tint in [(.5, .15, "B487FF"), (-.6, .08, iris)]:
        rings(pin.base, zero, color(tint), [(h, r, r) for h in (z-size, z, z+size)
                                           for r in [sqrt(1.19**2-h*h)]], n=24, smooth=0)
    ring = pin.part("Orbit", lambda t: move(angles=(17*pulse(t), -9*sway(t), 0)))
    line(ring, [(1.74*cos(i*pi/20), 1.74*sin(i*pi/20), 0) for i in range(40)], gold, .138, True)
    moon = pin.part("Moon", lambda t: move(angles=(17*pulse(t), -9*sway(t), -133*pulse(t))))
    ball(moon, (1.55, -.79, 0), pale, .245)
    flash(pin, (-.92, -.2, 1.22), .32)
    star(pin.base, (.73, 0, -1.32), sky, .2, 4)
    return pin


@model("geografi")
def globe():
    pin = Pin((6, -2, -9), .75)
    arc(pin.base, zero, gold, 1.335, .085, 57, -123, 24)
    for s in (-1, 1):
        ball(pin.base, (.725*s, 0, 1.116*s), gold, .128)
    circle(pin.base, (0, 0, -1.64), gold, .81, .22, zero, 24)
    circle(pin.base, (0, 0, -1.46), gold, .185, .36, zero)
    joint = pin.part("Axis", lambda t: move(angles=(0, 19, 62*pulse(t)-20*sway(t))))
    ball(joint, zero, azure, 1.16, n=24)

    # Raised land masses curve around the globe, following lines of latitude.
    def land(lat, lon, contour):
        points, faces = [], []
        for j, k in enumerate([0, .34, .68, 1]):
            for i, (x, y) in enumerate(contour if j else [(0, 0)]):
                a, b = radians(lat+k*y), radians(lon+k*x)
                r = 1.20 if k < 1 else 1.175
                points.append((r*cos(a)*sin(b), -r*cos(a)*cos(b), r*sin(a)))
                n = len(contour)
                p = (j-1)*n+i+1
                q = (j-1)*n+(i+1)%n+1
                if j == 1:
                    faces.append((0, p, q))
                elif j > 1:
                    faces.append((p-n, p, q, q-n))
        shape(joint, zero, color(lime), points, faces)

    land(-6, -10, [(-32, 7), (-18, -5), (-6, -6), (-3, -27), (10, -36), (20, -23),
                   (16, -12), (31, 5), (18, 8), (9, 23), (-19, 27), (-33, 18)])
    land(40, 22, [(-57, -9), (-28, -6), (-20, -13), (0, -20), (12, -32), (22, -13),
                  (59, -6), (81, 14), (26, 29), (-14, 21), (-33, 31), (-42, 16)])
    land(27, -108, [(-45, 28), (-19, -6), (5, -12), (17, -29), (32, -19), (17, -11),
                    (38, 21), (12, 38), (-19, 25)])
    land(-21, -77, [(-10, 25), (-14, 11), (0, -28), (14, -32), (13, -10), (28, 8), (12, 21)])
    return pin


@model("sport")
def football():
    pin = Pin((9, -15, 2), .58)
    pin.motions[0] = lambda t: move(by=(.17*sway(t), 0, .32*pulse(t)), angles=(0, 94*pulse(t), 18*sway(t)))
    # Truncate the twelve corners of an icosahedron for the ball's leather panels.
    corners = [Vector((0,-1,0)), Vector((0,1,0))]
    for i in range(10):
        a = i*pi/5
        corners.append(Vector((2*sin(a), (-1)**(i+1), 2*cos(a))).normalized())
    panels = {milk: [], plum: []}
    for i, v in enumerate(corners):
        axis = v.orthogonal().normalized()
        cross = v.cross(axis)
        neighbours = [j for j, w in enumerate(corners) if .4 < v.dot(w) < .5]
        neighbours.sort(key=lambda j: atan2(cross.dot(corners[j]), axis.dot(corners[j])))
        panels[plum].append([2*v + corners[j] for j in neighbours])
        for j, k in zip(neighbours, neighbours[1:]+neighbours[:1]):
            if i < min(j, k):
                a, b = corners[j], corners[k]
                panels[milk].append([2*v+a, v+2*a, 2*a+b, a+2*b, 2*b+v, b+2*v])
    for tint, polygons in panels.items():
        vertices, faces = [], []
        for polygon in polygons:
            center = sum(polygon, Vector()).normalized()
            base, n = len(vertices), len(polygon)
            vertices.append(1.51*center)
            for k, r in [(.56, 1.505), (.976, 1.48), (1, 1.43)]:
                vertices.extend(r*center.lerp(p.normalized(), k).normalized() for p in polygon)
            for i in range(n):
                p, q = base+1+i, base+1+(i+1)%n
                faces.extend([(base,p,q), (p,p+n,q+n,q), (p+n,p+2*n,q+2*n,q+n)])
        shape(pin.base, zero, color(tint), vertices, faces)
    return pin



@model("konst-och-design")
def palette():
    pin = Pin((10, -11, -9), .66)
    outline = [(-1.51, .08), (-1.35, .69), (-.94, 1.15), (-.44, 1.38), (.18, 1.41),
               (.84, 1.25), (1.29, .87), (1.48, .38), (1.45, -.08), (1.23, -.39),
               (.89, -.49), (.50, -.36), (.22, -.43), (.03, -.62), (-.03, -1.02),
               (-.29, -1.23), (-.75, -1.21), (-1.22, -.88), (-1.45, -.42)]
    plaque(pin.base, zero, "FFD394", outline, .34, .13)
    for x, z, tint in [(-.91, -.44, red), (-.88, .41, mint), (-.21, .89, azure),
                       (.61, .76, violet), (.99, .15, sun)]:
        ball(pin.base, (x, -.18, z), tint, (.295, .142, .287))
    brush = pin.part("Paintbrush", lambda t: move((.42, 0, -.84),
                     by=(-.21*pulse(t), 0, .28*pulse(t)), angles=(0, 29*sway(t), 0)))
    stem = place("Handle", brush, pos=(.47, -.425, -.82), angles=(0, 61, 0))
    ball(stem, (0, 0, .52), violet, (.138, .138, .98), square=.76)
    circle(stem, (0, 0, -.33), gold, .193, .48, zero)
    rings(stem, zero, color(red), [(-1.47,.02,.02,-.16,0), (-1.18,.164,.16,-.08,0),
                                   (-1.03,.256,.256), (-.81,.285,.28), (-.55,.14,.14)],
          n=12, smooth=0)
    return pin


@model("mixed")
def die():
    pin = Pin((24, -6, -34), .65)
    pin.motions[0] = lambda t: move(by=(0, 0, .34*pulse(t)),
                                    angles=(12*sway(t), 0, 83*pulse(t)))
    box(pin.base, zero, iris, (1, 1, 1), bevel=.21)
    for angles, tint, numbers in [
        (zero, violet, [(-1, -1), (1, 1)]),
        ((0, 0, 90), iris, [(-1, -1), (0, 0), (1, 1)]),
        ((-90, 0, 0), red, [(0, 0)]),
        ((0, 0, -90), violet, [(-1, -1), (1, -1), (-1, 1), (1, 1)]),
    ]:
        face = place("Face", pin.base, angles=angles)
        box(face, (0, -.94, 0), tint, (.916, .085, .916), bevel=.08)
        for x, z in numbers:
            circle(face, (x*.43, -1.026, z*.43), milk, .24 if len(numbers)==1 else .185, .052, n=12)
    return pin


@model("unknown")
def surprise():
    pin = Pin((7, 7, -13))
    circle(pin.base, zero, iris, 1.47, .58, n=32)
    circle(pin.base, (0, -.26, 0), violet, 1.334, .18, n=32)
    glyph = pin.part("Question", lambda t: move(angles=(0, -20*pulse(t), 0),
                                               by=(0, -.33*pulse(t), 0)))
    arc(glyph, (0, -.38, .44), milk, .496, .163, -65, 171, 22)
    line(glyph, [(.21, -.38, -.008), (0, -.38, -.15), (0, -.38, -.37)], milk, .162)
    for x, z, r in [(-.489, .52, .163), (0, -.37, .16), (0, -.89, .216)]:
        ball(glyph, (x, -.38, z), milk, r)
    flash(pin, (1.1, -.33, 1.04), .41)
    return pin


@model("djur")
def fox():
    pin = Pin((4,-4,-7), .68)
    # The cheeks taper to a soft chin, with the highest point just below each ear.
    rings(pin.base,zero,color("FF933F"),[
        (-1.20,.20,.16),(-1.07,.69,.50),(-.83,1.14,.73),(-.50,1.53,.81),
        (-.17,1.29,.89),(.27,1.24,.89),(.62,1.01,.70),(.86,.61,.49),
        (.96,.21,.23)],exponent=.87,n=20,smooth=0)
    for s in (-1,1):
        # A quick twitch travels from one ear to the other.
        ear = pin.part("Pointed ear", lambda t, s=s: move((s*.88,0,.52),
            angles=(0,s*(19*pulse(t,.44+s*.10,.21)-6*pulse(t,.64+s*.10,.17)),0)))
        plaque(ear,zero,"FF933F",[(s*.22,.78),(s*1.41,1.58),(s*1.29,-.06)],
               .78,.122)
        plaque(ear,(0,-.394,0),"F25546",[(s*.65,.75),(s*1.20,1.17),(s*1.13,.37)],
               .065,.028)
        ball(pin.base,(s*.58,-.645,-.542),cream,(.82,.31,.422),
             angles=(0,-s*20,0),square=.82,n=14)
        ball(pin.base,(s*.808,-.944,-.329),coral,(.175,.04,.083),
             angles=(0,-s*8,0),n=10)
    wink(pin,(0,-.845,.14),.572,.181)
    plaque(pin.base,(0,-1.004,-.51),plum,
           [(-.31,.10),(-.22,.19),(.22,.19),(.31,.10),(.19,-.12),(0,-.214),(-.19,-.12)],
           .25,.069)
    ball(pin.base,(-.092,-1.13,-.452),lilac,(.071,.024,.035),n=8)
    return pin


@model("barn-och-unga")
def teddy():
    pin = Pin((5,-3,-5), .83)
    ball(pin.base,(0,0,-.16),caramel,(1.365,.954,1.247),square=.89,n=20)
    for s in (-1,1):
        ear = pin.part("Round ear", lambda t,s=s: move((s*.72,0,.43),
            angles=(0,s*12*sway(t),0),size=1+.13*pulse(t,.42-s*.096,.29)))
        ball(ear,(s*.983,.08,.834),caramel,(.594,.35,.625),n=14)
        ball(ear,(s*.983,-.18,.834),"AE4B37",(.36,.149,.38),n=12)
        ball(pin.base,(s*.888,-.765,-.281),"FF7752",(.17,.048,.083),n=10)
    wink(pin,(0,-.887,.042),.603,.184)
    # The embroidered smile follows the plush snout as it nuzzles forwards.
    def nuzzle(t):
        h = pulse(t,.5,.34)
        return move((0,-.91,-.57), by=(0,-.102*h,.074*h), size=1+.086*h)
    snout = pin.part("Snout", nuzzle)
    ball(snout,(0,-.884,-.561),cream,(.695,.32,.535),square=.88,n=16)
    ball(snout,(0,-1.179,-.37),plum,(.268,.13,.171),square=.76)
    ball(snout,(-.078,-1.299,-.324),lilac,(.082,.023,.039),n=8)
    line(snout,[(0,-1.219,-.446),(0,-1.218,-.661)],plum,.042)
    for s in (-1,1):
        arc(snout,(s*.149,-1.194,-.61),plum,.156,.041,190,350,7)
    return pin


@model("tv-serier")
def retro_tv():
    pin = Pin((6,-2,-10), .68)
    # A two-tone Bakelite cabinet, rounded glass and short splayed feet.
    ball(pin.base,(0,0,-.22),pine,(1.58,.658,1.11),square=.34,n=16)
    ball(pin.base,(0,-.076,-.104),mint,(1.58,.665,1.04),square=.34,n=16)
    for s in (-1,1):
        box(pin.base,(s*1.003,0,-1.399),plum,(.119,.235,.256),
            angles=(0,-s*16,0),bevel=.082)
        rod = pin.part("Aerial", lambda t,s=s: move((0,0,.919),
            angles=(0,12*sway(t)+s*15*pulse(t,.44,.32),0)))
        end = (s*.791,0,1.621)
        line(rod,[(0,0,.878),end],plum,.069)
        ball(rod,end,sun,.109,n=8)
    ball(pin.base,(0,0,.913),plum,(.259,.208,.136),n=10)
    ball(pin.base,(-.386,-.707,-.121),plum,(.955,.182,.797),square=.45,n=16)
    ball(pin.base,(-.386,-.802,-.121),iris,(.863,.147,.708),square=.52,n=16)
    shine = pin.part("Channel change", lambda t: move(by=(.267*sway(t),0,0)))
    for x,z,w,h in [(-.723,.054,.072,.236),(-.346,-.108,.088,.465)]:
        box(shine,(x,-.951,z),lilac,(w,.035,h),angles=(0,43,0),bevel=.026)
    dial = pin.part("Tuner",lambda t: move((1,-.82,.253),angles=(0,98*pulse(t),0)))
    circle(pin.base,(1,-.715,.253),plum,.313,.166)
    circle(dial,(1,-.835,.253),sun,.23,.157)
    box(dial,(1,-.916,.333),cream,(.036,.025,.092),bevel=.019)
    circle(pin.base,(1,-.733,-.423),plum,.182,.137)
    return pin


@model("spel")
def gamepad():
    pin = Pin((6,-6,-10), .81)
    edge = [(.15,.915),(.485,1.10),(.895,1.11),(1.18,.976),(1.374,.695),
            (1.517,.061),(1.613,-.702),(1.552,-.982),(1.332,-1.161),
            (1.064,-1.154),(.834,-.988),(.448,-.457)]
    outline = edge + [(-x,z) for x,z in reversed(edge)]
    plaque(pin.base,(0,.081,-.107),iris,outline,.71,.12)
    plaque(pin.base,(0,-.187,.036),violet,outline,.55,.124)
    thumb = pin.part("D pad", lambda t: move((-.729,-.49,.182),
        angles=(10*sway(t),0,-18*pulse(t,.33,.31))))
    for w,h,d in [(.401,.115,-.495),(.115,.401,-.501)]:
        box(thumb,(-.729,d,.182),plum,(w,.123,h),bevel=.087)
    for x,z,tint,time in [(.502,.088,sun,.37),(1.029,.541,red,.64)]:
        cap = pin.part("Button",lambda t,x=x,z=z,time=time: move((x,-.521,z),
            by=(0,.133*pulse(t,time,.185),0),size=1+.09*pulse(t,time+.143,.135)))
        circle(pin.base,(x,-.463,z),plum,.263,.102)
        circle(cap,(x,-.558,z),tint,.187,.246)
        ball(cap,(x-.056,-.685,z+.063),cream,(.056,.017,.041),n=8)
    arc(pin.base,(-.772,-.469,.472),lilac,.36,.055,96,164,6)
    return pin


@model("musik")
def headphones():
    pin = Pin((5,-5,-11), .93)
    # A padded arc, with flexible yokes descending into the two ear cups.
    band = [(r*cos(i*pi/14),r*sin(i*pi/14))
            for r,indices in [(1.485,range(15)),(.959,range(14,-1,-1))] for i in indices]
    plaque(pin.base,(0,0,-.025),violet,band,.538,.121)
    arc(pin.base,(0,-.271,-.025),lilac,1.297,.055,100,147,8)
    for s in (-1,1):
        box(pin.base,(s*1.223,0,-.083),iris,(.221,.224,.272),bevel=.078)
        def beat(t,s=s):
            h = pulse(t,.335+s*.039,.209) + .64*pulse(t,.691+s*.03,.177)
            return move((s*1.226,0,-.13), by=(s*.113*h,0,.098*h),
                        angles=(0,-s*10*h,0),size=1+.096*h)
        cup = pin.part("Bass",beat)
        ball(cup,(s*1.216,0,-.565),red,(.472,.485,.699),square=.86,n=16)
        ball(cup,(s*.923,-.038,-.569),plum,(.406,.569,.823),square=.67,n=14)
        ball(cup,(s*.852,-.156,-.573),violet,(.321,.525,.769),square=.64,n=14)
        ball(cup,(s*.832,-.674,-.37),lilac,(.081,.04,.232),square=.68,n=10)
    return pin


@model("film")
def clapper():
    pin = Pin((5,-4,-7),.64)
    box(pin.base,(0,0,-.497),berry,(1.547,.491,.977),bevel=.224)
    box(pin.base,(0,-.102,-.43),red,(1.546,.471,.857),bevel=.219)
    box(pin.base,(0,0,.356),plum,(1.558,.52,.288),bevel=.082)
    def clap(t):
        angle = -11-11*pulse(t,.232,.21)+11*pulse(t,.493,.16)-6*pulse(t,.69,.176)
        return move((-1.44,0,.636),angles=(0,angle,0))
    lid = pin.part("Clapstick",clap)
    box(lid,(0,0,.923),plum,(1.558,.52,.278),bevel=.082)
    for x in (-.973,.038,1.047):
        for part,z,d in [(pin.base,.356,1),(lid,.923,-1)]:
            stripe = [(-.414*d,-.213),(.092*d,-.213),(.414*d,.213),(-.092*d,.213)]
            plaque(part,(x,-.524,z),cream,stripe,.045,.02)
    circle(pin.base,(-1.402,-.548,.628),sun,.117,.127,n=12)
    play = pin.part("Play",lambda t: move((0,-.6,-.543),size=1+.234*pulse(t,.595,.227)))
    plaque(play,(0,-.606,-.543),cream,[(-.372,-.473),(.53,0),(-.372,.473)],.214,.093)
    return pin


@model("fordon-och-resor")
def car():
    pin = Pin((7,-2,-9), .45)
    # Let the suspension move over two bumps while the tyres stay on the road.
    def suspension(t):
        rise = .143*pulse(t,.313,.212)-.064*pulse(t,.55,.123)+.093*pulse(t,.698,.176)
        return move((0,0,-.885),by=(0,0,rise),angles=(3*sway(t),-4.25*sway(t),0))
    pin.motions[0] = suspension
    tyres = pin.part("Wheels",lambda t: move())
    for s in (-1,1):
        box(tyres,(s*1.016,0,-1.024),plum,(.328,.492,.509),bevel=.186)
        box(pin.base,(s*1.379,0,.483),plum,(.257,.118,.123),bevel=.082)
    plaque(pin.base,zero,red,[(-1.26,-.026),(-.799,1.268),(.799,1.268),(1.26,-.026)],
           1.06,.185)
    plaque(pin.base,(0,-.521,0),plum,[(-1,.112),(-.69,1.046),(.69,1.046),(1,.112)],
           .18,.089)
    plaque(pin.base,(0,-.593,0),sky,[(-.863,.199),(-.584,.931),(.584,.931),(.863,.199)],
           .145,.062)
    box(pin.base,(-.325,-.681,.552),milk,(.068,.036,.311),angles=(0,37,0),bevel=.027)
    box(pin.base,(0,-.231,-.64),berry,(1.518,.666,.471),bevel=.212)
    box(pin.base,(0,-.294,-.417),red,(1.506,.709,.58),bevel=.33)
    box(pin.base,(0,-.988,-.526),plum,(.353,.052,.061),bevel=.032)
    box(pin.base,(0,-.992,-.862),cream,(.401,.048,.087),bevel=.032)
    for s in (-1,1):
        center = (s*.945,-1.04,-.359)
        def beam(t,center=center):
            return suspension(t) @ move(center,size=1+.25*pulse(t,.471,.222))
        light = pin.part("Headlight",beam)
        circle(pin.base,(s*.945,-.978,-.359),plum,.346,.12)
        circle(light,center,pale,.251,.168)
        ball(light,(s*.945-.074,-1.131,-.283),milk,(.083,.022,.071),n=8)
    return pin


@model("historia")
def sealed_scroll():
    pin = Pin((9, -5, -17), .68)
    box(pin.base, (-.1, .02, .10), cream, (1.01, .10, 1.11), bevel=.06)
    # The far end of each paper roll extends past the page in opposite directions.
    for left, right, y, z in [(-1.20, 1.42, .20, 1.12), (-1.52, .87, -.16, -.92)]:
        x = (left + right) / 2
        circle(pin.base, (x, y, z), sun, .332, right-left, (0, 90, 0))
        circle(pin.base, (left-.012, y, z), caramel, .242, .045, (0, 90, 0), 12)
        circle(pin.base, (left-.044, y, z), cream, .118, .031, (0, 90, 0), 10)
        box(pin.base, (x-.24, y-.314, z+.10), pale, (.50, .026, .035), bevel=.02)
    for z, width in [(.57, .68), (.19, .48), (-.18, .38)]:
        box(pin.base, (width-.82, -.098, z), brown, (width, .048, .068), bevel=.035)
    pivot = (.75, -.5, -.43)
    seal = pin.part("Wax seal", lambda t: move(
        pivot, by=(0, -.2*pulse(t), .08*pulse(t)), angles=(0, 10*sway(t), 0),
        size=1 + .21*pulse(t) - .07*pulse(t, .77, .19)))
    plaque(seal, (.75, -.51, -.91), berry,
           [(-.30, .30), (.30, .30), (.47, -.66), (.02, -.42), (-.48, -.66)], .14, .04)
    circle(seal, (.75, -.64, -.43), berry, .643, .19, n=20)
    circle(seal, (.75, -.75, -.43), red, .57, .15, n=20)
    star(seal, (.75, -.848, -.43), sun, .394)
    return pin


@model("kungligheter-och-makthavare")
def royal_diadem():
    pin = Pin((8, -5, -8), .76)
    edge = [(-1.16, -.72), (-1.45, .90), (-.72, .35), (0, 1.43),
            (.72, .35), (1.45, .90), (1.16, -.72)]
    plaque(pin.base, zero, gold, edge, .86, .115)
    tips = [(-1.27, .14), (-1.41, .90), (-.72, .35), (0, 1.43), (.72, .35),
            (1.41, .90), (1.27, .14), (.75, -.19), (0, .54), (-.75, -.19)]
    plaque(pin.base, (0, -.421, 0), sun, tips, .098, .036)
    for x, z in [(-1.415, .87), (0, 1.425), (1.415, .87)]:
        ball(pin.base, (x, -.08, z), gold, .248)
        ball(pin.base, (x-.058, -.301, z+.1), pale, .063, n=8)
    box(pin.base, (0, -.04, -.91), gold, (1.32, .62, .336), bevel=.225)
    box(pin.base, (0, -.61, -.883), sun, (1.23, .105, .174), bevel=.08)
    box(pin.base, (-.60, -.708, -.83), pale, (.32, .03, .04), bevel=.02)
    pivot = (0, -.504, .015)
    jewel = pin.part("Ruby", lambda t: move(pivot, (0, -.19*pulse(t), .10*pulse(t)),
                                             (0, 7*sway(t), 23*sway(t)), 1+.17*pulse(t)))
    plaque(jewel, pivot, berry, [(-.51, 0), (0, .655), (.51, 0), (0, -.655)], .18, .06)
    plaque(jewel, (0, -.63, .015), red,
           [(-.398, 0), (0, .523), (.398, 0), (0, -.523)], .155, .07)
    ball(jewel, (-.086, -.725, .171), milk, (.068, .04, .124), (0, 31, 0), n=8)
    flash(pin, (.93, -.755, -.79), .175)
    return pin


@model("vetenskap")
def bubbling_flask():
    pin = Pin((7, -5, -5), .7)
    # A two-colour glass vessel, with a turquoise meniscus around the cone.
    rings(pin.base, zero, color(mint), [
        (-1.51, 1.18, .68), (-1.46, 1.375, .82), (-1.35, 1.465, .88),
        (-1.18, 1.455, .87), (.015, .724, .485)], n=24, smooth=0)
    rings(pin.base, zero, color("B0F6FF"), [
        (-.016, .741, .499), (.34, .518, .406), (.415, .487, .39),
        (1.27, .487, .39)], n=24, smooth=0)
    rings(pin.base, zero, color(sky), [
        (1.15, .658, .50), (1.215, .75, .58), (1.495, .75, .58),
        (1.56, .64, .48), (1.56, .42, .355), (1.41, .42, .355)], n=20, smooth=0)
    circle(pin.base, (0, 0, 1.45), ocean, .404, .065, zero)
    box(pin.base, (-.166, -.564, 1.39), milk, (.19, .052, .045), bevel=.031)
    ball(pin.base, (-.642, -.599, -.75), milk, (.082, .049, .375), (9, 29, 0))
    for i, (x, y, z, tint, r) in enumerate([
        (-1.14, -.03, .72, mint, .267), (1.19, -.04, .61, sun, .219),
        (.29, -.747, -.54, pale, .209), (-.049, -.86, -1.036, milk, .117)]):
        pos = (x, y, z)
        def rise(t, pos=pos, i=i):
            h = pulse(t, .28+.126*i, .263)
            return move(pos, by=(.10*sway(t), 0, (.58 if i < 2 else .33)*h), size=1+.23*h)
        bubble = pin.part("Bubble", rise)
        ball(bubble, pos, tint, r)
        if i < 2:
            ball(bubble, (x-.28*r, y-.874*r, z+.356*r), milk, .225*r, n=8)
    return pin


@model("teknik-och-uppfinningar")
def bright_idea():
    pin = Pin((4, -7, -9), .63)
    rings(pin.base, zero, color(sun), [
        (-.72, .47, .47), (-.55, .50, .50), (-.32, .675, .675),
        (-.04, .905, .905), (.235, 1.015, 1.015), (.54, 1.015, 1.015),
        (.869, .90, .90), (1.15, .672, .672), (1.34, .40, .40),
        (1.40, .085, .085)], n=24, smooth=0)
    ball(pin.base, (0, 0, -1.35), plum, (.288, .285, .22))
    for i in range(2):
        circle(pin.base, (0, 0, -.833-.32*i), violet if i else iris,
               .531-.04*i, .315, (0, 5, 0))
    box(pin.base, (-.04, -.485, -.982), lilac, (.376, .052, .056), (0, 5, 0), .038)
    line(pin.base, [(0, -.50, -.71), (0, -.69, -.31), (0, -.965, .072)], plum, .066)
    line(pin.base, [(-.359, -.941, .421), (0, -.966, .072), (.359, -.941, .421)], plum, .066)
    line(pin.base, [(-.684, -.744, .502), (-.602, -.784, .703),
                    (-.445, -.836, .864), (-.301, -.79, .935)], milk, .078)
    for s in (-1, 1):
        for i, a in enumerate((0, 43)):
            angle = radians(a)
            u, v = s*cos(angle), sin(angle)
            pos = (1.39*u, 0, .358+1.39*v)
            def gleam(t, pos=pos, u=u, v=v, i=i):
                h = pulse(t, .39+.123*i, .295)
                return move(pos, (.165*u*h, 0, .165*v*h), size=1+.55*h)
            ray = pin.part("Light ray", gleam)
            box(ray, pos, gold, (.181, .088, .082), (0, -s*a, 0), .063)
    return pin


@model("sprak-och-ord")
def conversation():
    pin = Pin((5, -4, -7), .59)
    back = pin.part("Reply", lambda t: move((.62, .35, -.36),
        by=(.15*pulse(t, .64, .30), 0, -.15*pulse(t, .64, .30)), angles=(0, -12*sway(t), 0)))
    for joint, s, x, y, z, tint in [(back, 1, .43, .315, -.298, violet),
                                    (pin.base, -1, -.41, -.313, .586, mint)]:
        ball(joint, (x, y, z), tint, (1.254, .423, .868), square=.48, n=18)
        plaque(joint, (x, y, z), tint, [(s*.25, -.706), (s*.89, -1.389),
                                        (s*.934, -.545), (s*.61, -.392)], .541, .087)
    for i in range(3):
        pos = ((i-1)*.551-.41, -.733, .605)
        def type_dot(t, i=i):
            h = pulse(t, .298+.145*i, .224)
            return move(by=(0, 0, .274*h), size=1+.04*h)
        dot = pin.part("Typing", type_dot)
        ball(dot, pos, plum, (.163, .101, .173))
    return pin


@model("litteratur")
def storybook():
    pin = Pin((5, -2, -6), .60)
    # Mirrored arched page blocks share a rounded spine.
    box(pin.base, (0, .185, -.04), iris, (.191, .235, 1.278), bevel=.14)
    page = [(0, 1), (.31, 1.176), (.673, 1.262), (1.054, 1.265),
            (1.362, 1.209), (1.362, -.855), (1.018, -.826),
            (.692, -.85), (.318, -.955), (0, -1.107)]
    for s in (-1, 1):
        cover = [(s*x*1.155, z*1.111-.142) for x,z in page]
        plaque(pin.base, zero, violet, cover, .274, .065)
        plaque(pin.base, (0, -.193, 0), cream, [(s*x, z) for x,z in page], .219, .052)
    line(pin.base, [(0, -.305, -.996), (0, -.305, .975)], caramel, .046)
    for z in (.658, .207, -.244):
        box(pin.base, (-.747, -.320, z), brown, (.365, .045, .066), (0, 9, 0), .033)
    ribbon = pin.part("Bookmark", lambda t: move((.776, -.369, 1.186),
        by=(0, -.134*pulse(t), .14*pulse(t)), angles=(0, 10*sway(t), 0),
        size=(1, 1, 1+.131*pulse(t))))
    plaque(ribbon, (.776, -.347, .438), red, [(-.242, .854), (.242, .854),
           (.242, -.55), (0, -.328), (-.242, -.55)], .113, .037)
    # A thin leaf turns out of the page and settles back against the book.
    leaf = pin.part("Turning leaf", lambda t: move((0, -.427, 0),
        angles=(0, 0, 147*pulse(t, .464, .442))))
    plaque(leaf, (0, -.423, 0), "FFF2C8", [(-x*.966,z*.971) for x,z in page], .057, .018)
    for z in (.658, .207, -.244):
        line(leaf, [(-1.053, -.46, z+.055), (-.741, -.46, z+.028),
                    (-.448, -.46, z-.059)], brown, .058)
    return pin


@model("mytologi-och-legender")
def norse_helmet():
    pin = Pin((8, -3, -9), .72)
    rings(pin.base, zero, color(azure), [
        (-.81, 1.18, .99), (-.435, 1.173, .986), (-.03, 1.12, .978),
        (.384, .995, .867), (.72, .74, .674), (.94, .451, .451),
        (1.048, .09, .09)], n=24, smooth=0)
    # The narrow raised crest follows the helmet's curvature over the top.
    line(pin.base, [(0, -.95, -.578), (0, -.975, -.008), (0, -.87, .39),
                    (0, -.673, .72), (0, -.405, .971), (0, 0, 1.058),
                    (0, .405, .971), (0, .715, .659)], gold, .179)
    rings(pin.base, zero, color(sun), [
        (-1.107, 1.208, 1.041), (-1.051, 1.275, 1.112),
        (-.498, 1.275, 1.112), (-.443, 1.208, 1.041)], n=24, smooth=0)
    for s in (-1, 1):
        def toss(t, s=s):
            h = pulse(t, .44+s*.058, .309)
            return move((s*.899, .028, .128), angles=(0, -s*14*h, 0))
        horn = pin.part("Ivory horn", toss)
        rings(horn, zero, color(cream), [
            (-.109, .286, .406, s*.995, .028), (.126, .399, .507, s*1.199, .028),
            (.39, .404, .487, s*1.397, .028), (.642, .302, .348, s*1.571, .028),
            (.971, .194, .202, s*1.708, .028), (1.25, .088, .098, s*1.744, .028),
            (1.527, .012, .012, s*1.694, .028)], n=16, smooth=0)
        ball(pin.base, (s*.745, -.935, -.763), plum, (.103, .071, .106))
    plaque(pin.base, (0, -1.128, -.703), berry,
           [(-.362, 0), (0, .464), (.362, 0), (0, -.464)], .169, .056)
    plaque(pin.base, (0, -1.222, -.703), red,
           [(-.263, 0), (0, .341), (.263, 0), (0, -.341)], .089, .035)
    ball(pin.base, (-.059, -1.286, -.59), milk, .06, n=8)
    return pin


@model("flaggor-och-huvudstader")
def pennant():
    pin = Pin((4,-3,-5), .55)
    mast = -1.25
    rings(pin.base,(mast,0,0),color(gold),
          [(-1.65,.075,.075),(-1.57,.17,.17),(-1.45,.18,.18),
           (1.20,.145,.145),(1.35,.17,.17)], n=16, smooth=0)
    ball(pin.base,(mast,0,1.32),sun,.30,n=16)
    ball(pin.base,(mast-.08,-.247,1.43),milk,.071,n=8)

    def flutter(t):
        wind = pulse(t,.43,.42)
        return move((mast,0,.49), angles=(0,-6*wind+2*sway(t),-22*sway(t)),
                    size=(1+.046*wind,1,1-.063*wind))
    cloth = pin.part("Flutter", flutter)
    # A continuous padded wave, with a round hem on both long edges.
    section = [(-.04,-.87),(-.108,-.81),(-.12,-.50),(-.12,.50),(-.108,.81),(-.04,.87),
               (.04,.87),(.108,.81),(.12,.50),(.12,-.50),(.108,-.81),(.04,-.87)]
    n = len(section)
    points, faces = [], [list(range(n))]
    for i in range(25):
        u = i/24
        x = mast+2.77*u
        y = .18*sin(2*pi*u)
        z = .416+.165*sin(2*pi*u)
        points.extend((x,y+dy,z+dz) for dy,dz in section)
        if i:
            for j in range(n):
                a, b = (i-1)*n+j, (i-1)*n+(j+1)%n
                faces.append((a,a+n,b+n,b))
    faces.append(list(reversed(range(24*n,25*n))))
    shape(cloth,zero,color(red),points,faces)
    emblem = place("Star",cloth,pos=(.135,-.159,.416),angles=(0,0,-18))
    star(emblem,zero,cream,.627)
    return pin


@model("kropp-och-knopp")
def heartbeat():
    pin = Pin((4,-2,-9), .36)
    # Round the heart in depth as well as in silhouette.
    n = 48
    outline = []
    for i in range(n):
        a = i*2*pi/n
        outline.append((1.60*sin(a)**3, .1*(13*cos(a)-5*cos(2*a)-2*cos(3*a)-cos(4*a))+ .20))
    points, faces = [], [list(reversed(range(n)))]
    profile = [(-.54,.18),(-.52,.62),(-.43,.84),(-.27,.962),(0,1),
               (.27,.962),(.43,.84),(.52,.62),(.54,.18)]
    for j,(y,r) in enumerate(profile):
        points.extend((r*x,y,r*z) for x,z in outline)
        if j:
            for i in range(n):
                a, b = (j-1)*n+i, (j-1)*n+(i+1)%n
                faces.append((a,b,b+n,a+n))
    faces.append(list(range(len(points)-n,len(points))))
    shape(pin.base,zero,color(red),points,faces)
    ball(pin.base,(-.91,-.449,.898),milk,(.108,.054,.225),(0,40,0),n=10)
    ball(pin.base,(-.63,-.419,1.086),milk,.068,n=8)

    def beat(t):
        return pulse(t,.29,.21)+.74*pulse(t,.61,.22)
    pin.motions[0] = lambda t: move(size=1+.114*beat(t))
    trace = pin.part("Pulse", lambda t: move(size=(1+.114*beat(t),1+.114*beat(t),1+.36*beat(t))))
    path = [(-1.26,-.013),(-.55,-.013),(-.29,.49),(.085,-.49),
            (.39,.218),(.56,-.013),(1.26,-.013)]
    line(trace,[(x,-.56+.042*x*x,z) for x,z in path],milk,.109)
    for x,z in path:
        ball(trace,(x,-.56+.042*x*x,z),milk,.111,n=8)
    return pin


@model("natur-och-vader")
def weather():
    pin = Pin((6,-3,-8), .41)
    center = (-.62,.17,.46)
    pin.motions[0] = lambda t: move(center,by=(-.075*pulse(t),0,.19*pulse(t)),
                                   angles=(0,40*pulse(t),0))
    ball(pin.base,center,sun,(.738,.56,.738),n=20)
    for i in range(8):
        a = i*pi/4
        ball(pin.base,(center[0]+1.025*sin(a),.17,center[2]+1.025*cos(a)),
             gold,(.079,.077,.159),(0,i*45,0),square=.72,n=8)
    cloud = pin.part("Cloud", lambda t: move((.31,0,-.92),
                     by=(.24*pulse(t,.39,.33)-.09*pulse(t,.77,.21),0,-.095*pulse(t)),
                     angles=(0,4*sway(t),0)))
    frost = "B9EEFF"
    ball(cloud,(.29,-.21,-.981),sky,(1.368,.636,.485),square=.63,n=16)
    ball(cloud,(-.51,-.359,-.821),frost,(.611,.59,.594),n=16)
    ball(cloud,(.394,-.331,-.468),frost,(.82,.704,.825),n=16)
    ball(cloud,(1.083,-.309,-.866),frost,(.59,.55,.548),n=16)
    ball(cloud,(.155,-.89,-.141),milk,(.095,.071,.202),(0,35,0),n=8)
    return pin


@model("mat-och-dryck")
def hamburger():
    pin = Pin((8,-3,-6), .46)
    bun = "FFAA25"
    rings(pin.base,zero,color(bun),
          [(-1.37,.96,.78),(-1.33,1.26,1.04),(-1.17,1.45,1.16),
           (-.907,1.49,1.20),(-.775,1.42,1.14)],n=24,smooth=0)
    rings(pin.base,zero,color(brown),
          [(-.88,1.31,1.03),(-.816,1.47,1.20),(-.717,1.526,1.236),
           (-.42,1.53,1.23),(-.297,1.45,1.18),(-.232,1.31,1.06)],n=24,smooth=0)
    rings(pin.base,zero,color(sun),
          [(-.32,1.46,1.172),(-.258,1.538,1.23),(-.104,1.52,1.24)],n=24,smooth=0)
    plaque(pin.base,(.18,-1.23,-.216),sun,[(-.748,.06),(.712,.06),(.13,-.419)],.133,.06)

    greens = pin.part("Lettuce",lambda t: move(by=(0,0,.205*pulse(t,.49,.30)),
                                              angles=(0,0,10*sway(t))))
    points, faces = [], []
    n = 48
    for j,(r,z) in enumerate([(.79,-.117),(.99,-.142),(1.061,-.018),(1.057,.154),(.87,.244)]):
        for i in range(n):
            a = i*2*pi/n
            points.append((1.54*r*cos(a),1.24*r*sin(a),z+.089*cos(8*a+.75)))
            if j:
                u, v = (j-1)*n+i, (j-1)*n+(i+1)%n
                faces.append((u,v,v+n,u+n))
    faces.extend([list(reversed(range(n))),list(range(4*n,5*n))])
    shape(greens,zero,color(lime),points,faces)
    crown = pin.part("Bun",lambda t: move((0,0,.26),by=(0,0,.39*pulse(t,.408,.362)),
                                         angles=(0,-7*pulse(t),6*sway(t))))
    rings(crown,zero,color(bun),
          [(.157,1.33,1.07),(.212,1.534,1.224),(.36,1.57,1.26),
           (.76,1.48,1.19),(1.105,1.20,.966),(1.306,.83,.666),
           (1.397,.42,.336),(1.42,.10,.08)],n=24,smooth=0)
    for x,y,z,lean in [(-.784,-.88,.979,33),(-.126,-.766,1.25,-21),
                       (.608,-.883,1.073,-38),(.023,-1.163,.826,12)]:
        ball(crown,(x,y,z),cream,(.16,.077,.082),(0,lean,0),n=10)
    return pin


@model("foretag-och-varumarken")
def storefront():
    pin = Pin((7,-2,-11), .55)
    box(pin.base,(0,0,-.344),cream,(1.363,.566,1.16),bevel=.13)
    box(pin.base,(0,0,-1.443),plum,(1.525,.685,.099))
    box(pin.base,(-.592,-.576,-.545),plum,(.51,.075,.495))
    box(pin.base,(-.592,-.644,-.545),sky,(.423,.05,.402))
    box(pin.base,(-.64,-.697,-.502),milk,(.068,.034,.264),(0,43,0))
    box(pin.base,(.648,-.584,-.802),plum,(.415,.078,.72))
    box(pin.base,(.648,-.668,-.832),violet,(.321,.05,.649))
    ball(pin.base,(.473,-.74,-.86),sun,.09,n=8)
    for i,tint in enumerate((red,milk,red,milk)):
        # Taper the canopy into the roof. Each scallop lifts in sequence.
        l, r = i-2, i-1
        plaque(pin.base,(0,-.461,1.084),tint,
               [(.822*l,-.687),(.822*r,-.687),(.598*r,.687),(.598*l,.687)],
               .172,.027,(-49,0,0))
        pivot = ((i-1.5)*.822,-.978,.679)
        flap = pin.part("Awning",lambda t,i=i,p=pivot: move(
            p,angles=(-46*pulse(t,.296+.098*i,.26),0,0)))
        plaque(flap,pivot,tint,[(-.411,.012),(.411,.012),(.411,-.22),
               (.317,-.402),(0,-.531),(-.317,-.402),(-.411,-.22)],.154,.043)
    return pin


@model("vardag-och-traditioner")
def present():
    pin = Pin((7,-4,-12), .47)
    box(pin.base,(0,0,-.614),red,(1.317,.859,.944),bevel=.199)
    box(pin.base,(0,0,-.609),sun,(.31,.895,.961),bevel=.080)
    lid = pin.part("Lid",lambda t: move((0,0,.48),
                   by=(.109*pulse(t),0,.425*pulse(t,.419,.34)+.079*pulse(t,.81,.149)),
                   angles=(0,-9*pulse(t),-10*sway(t))))
    box(lid,(0,0,.437),"FF5785",(1.505,.994,.369),bevel=.14)
    box(lid,(0,0,.437),sun,(.344,1.031,.382),bevel=.075)
    box(lid,(0,0,.799),sun,(1.462,.235,.047),bevel=.048)
    for s in (-1,1):
        loop = [(0,.834),(.148,1.172),(.337,1.433),(.569,1.568),(.819,1.546),
                (1.004,1.433),(1.059,1.255),(.993,1.114),(.799,.99),(.57,.898),(.24,.809)]
        line(lid,[(s*x,-.066*s*(z-.83),z) for x,z in loop],sun,.151)
    ball(lid,(0,-.063,.923),gold,(.34,.304,.278),square=.71,n=12)
    return pin




if __name__ == "__main__":
    catalog = Path(__file__).resolve().parents[1] / "questions" / "taxonomy.json"
    expected = {c["id"] for c in json.loads(catalog.read_text())["categories"]}
    expected.update(["mixed", "unknown", "friends", "code"])
    if models.keys() != expected:
        raise ValueError(f"Check the subject catalog: {models.keys() ^ expected}")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--only", choices=models)
    options = parser.parse_args()
    for name, builder in models.items():
        if options.only and name != options.only:
            continue
        bpy.ops.wm.read_factory_settings(use_empty=True)
        color.cache_clear()
        target = options.output if name in ("friends", "code") else options.output / "topics"
        target.mkdir(parents=True, exist_ok=True)
        builder().export(target/(name+".bin"))
