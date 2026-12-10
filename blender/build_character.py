"""오늘 뭐 입지 - Blender 캐릭터 생성 스크립트.

실행:  blender -b --python build_character.py -- <출력.glb> [미리보기폴더]
몸·얼굴·머리·대표 옷과 뼈대, 동작(Idle, Wave, Happy, Walk, Shiver, Hot, Umbrella, Cough, Headache)을 만들어 GLB 로 내보낸다.
좌표: Blender Z 위, 캐릭터 정면 -Y, 캐릭터의 왼쪽(.L) = +X. 키 약 1.46.
"""
import bpy, bmesh, math, sys, os
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = argv[0] if argv else os.path.join(os.path.dirname(__file__), '..', 'character.glb')
PREV = argv[1] if len(argv) > 1 else None

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
COL = scene.collection

def link(ob):
    COL.objects.link(ob)
    return ob

def lin(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]

# ---------------------------------------------------------------- rig
BONES = [('root', (0, 0, 0), (0, 0, .1), None),
         ('hips', (0, 0, .58), (0, 0, .72), 'root'),
         ('spine', (0, 0, .72), (0, 0, .86), 'hips'),
         ('chest', (0, 0, .86), (0, 0, 1.0), 'spine'),
         ('neck', (0, 0, 1.0), (0, 0, 1.06), 'chest'),
         ('head', (0, 0, 1.06), (0, 0, 1.42), 'neck')]
for s, sx in (('L', 1), ('R', -1)):
    BONES += [(f'upperarm.{s}', (sx * .17, 0, .965), (sx * .24, 0, .775), 'chest'),  # 팔을 몸통에서 살짝 떼어 겨드랑이가 붙지 않게
              (f'lowerarm.{s}', (sx * .24, 0, .775), (sx * .278, 0, .595), f'upperarm.{s}'),
              (f'hand.{s}', (sx * .278, 0, .595), (sx * .288, 0, .525), f'lowerarm.{s}'),
              (f'thigh.{s}', (sx * .09, 0, .58), (sx * .09, 0, .31), 'hips'),
              (f'shin.{s}', (sx * .09, 0, .31), (sx * .09, 0, .075), f'thigh.{s}'),
              (f'foot.{s}', (sx * .09, 0, .075), (sx * .09, -.1, .035), f'shin.{s}')]
SEG = {n: (Vector(h), Vector(t)) for n, h, t, p in BONES}
RAD = {'hips': .15, 'spine': .145, 'chest': .15, 'neck': .05, 'head': .2, 'upperarm': .055,
       'lowerarm': .046, 'hand': .05, 'thigh': .085, 'shin': .062, 'foot': .05}

ad = bpy.data.armatures.new('Rig')
rig = link(bpy.data.objects.new('Rig', ad))
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
for n, h, t, p in BONES:
    eb = ad.edit_bones.new(n)
    eb.head, eb.tail = h, t
    if p:
        eb.parent = ad.edit_bones[p]
bpy.ops.object.mode_set(mode='OBJECT')

def base(n):
    return n.split('.')[0]

def seg_info(p, name):
    a, b = SEG[name]
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / ab.length_squared))
    return (p - (a + ab * t)).length, t

def classify(p, allow_head=False, no_arm=False):
    best = None
    for n in SEG:
        if n == 'root' or (n == 'head' and not allow_head) or (no_arm and base(n) in ARMS):
            continue
        if n.endswith('.L') and p.x < -.015 or n.endswith('.R') and p.x > .015:
            continue
        d, t = seg_info(p, n)
        s = d - RAD[base(n)]
        if best is None or s < best[0]:
            best = (s, n, t)
    return best[1], best[2]

ARMS = ('upperarm', 'lowerarm', 'hand')
LEGS = ('thigh', 'shin', 'foot')

def auto_weights(p, hem=False, allow_head=False, no=()):
    out = []
    for n in SEG:
        if n == 'root' or (n == 'head' and not allow_head) or base(n) in no:
            continue
        if hem and p.z < .66 and base(n) in ARMS:
            continue
        if n.endswith('.L') and p.x < -.015 or n.endswith('.R') and p.x > .015:
            continue
        d, t = seg_info(p, n)
        s = max(d - RAD[base(n)], 0)
        out.append((1 / (s + .012) ** 4, n))
    out.sort(reverse=True)
    out = out[:3]
    tot = sum(w for w, n in out)
    ws = {n: w / tot for w, n in out}
    if hem and p.z < .6:
        k = .4 * max(0, min(1, (.6 - p.z) / .3))
        sides = ['thigh.L', 'thigh.R'] if abs(p.x) < .03 else (['thigh.L'] if p.x > 0 else ['thigh.R'])
        ws = {'hips': 1 - k}
        for sd in sides:
            ws[sd] = ws.get(sd, 0) + k / len(sides)
    return ws

# ---------------------------------------------------------------- mesh helpers
def ell(bm, c, r, rot=None, seg=24, rings=16):
    m = Matrix.Translation(c)
    if rot:
        m = m @ rot
    m = m @ Matrix.Diagonal((r[0], r[1], r[2], 1))
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=1, matrix=m)

def cap(bm, a, b, r1, r2, seg=24):
    a, b = Vector(a), Vector(b)
    d = b - a
    m = Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r1, radius2=r2, depth=d.length, matrix=m)
    k = dict(seg=seg, rings=max(5, seg * 2 // 3))  # 가는 선은 양 끝 공도 성글게 (파일 크기)
    ell(bm, a, (r1, r1, r1), **k)
    ell(bm, b, (r2, r2, r2), **k)

def frustum(bm, z0, z1, top, bot, yc=0.0, seg=48):
    """z0 위(top 반지름 x,y) -> z1 아래(bot 반지름 x,y), 속이 찬 타원 원뿔대"""
    verts_t, verts_b = [], []
    for i in range(seg):
        a = 2 * math.pi * i / seg
        verts_t.append(bm.verts.new((top[0] * math.cos(a), yc + top[1] * math.sin(a), z0)))
        verts_b.append(bm.verts.new((bot[0] * math.cos(a), yc + bot[1] * math.sin(a), z1)))
    for i in range(seg):
        j = (i + 1) % seg
        bm.faces.new((verts_t[i], verts_t[j], verts_b[j], verts_b[i]))
    bm.faces.new(list(reversed(verts_t)))
    bm.faces.new(verts_b)

def torus(bm, c, R, r, arc=(0, 2 * math.pi), seg=40, sseg=12, mat=None):
    full = abs(arc[1] - arc[0] - 2 * math.pi) < 1e-6
    n = seg if full else seg + 1
    m = Matrix.Translation(c) @ (mat or Matrix())
    rows = []
    for i in range(n):
        a = arc[0] + (arc[1] - arc[0]) * i / seg
        row = []
        for j in range(sseg):
            b = 2 * math.pi * j / sseg
            p = Vector(((R + r * math.cos(b)) * math.cos(a), (R + r * math.cos(b)) * math.sin(a), r * math.sin(b)))
            row.append(bm.verts.new(m @ p))
        rows.append(row)
    for i in range(n if full else n - 1):
        r0, r1 = rows[i], rows[(i + 1) % n]
        for j in range(sseg):
            k = (j + 1) % sseg
            bm.faces.new((r0[j], r1[j], r1[k], r0[k]))
    if not full:
        for row, rev in ((rows[0], True), (rows[-1], False)):
            bm.faces.new(list(reversed(row)) if rev else row)
            ell(bm, sum((v.co for v in row), Vector()) / len(row), (r, r, r), seg=12, rings=8)

def mat(name, color, rough=.8):
    m = bpy.data.materials.new(name)
    try:
        m.use_nodes = True
    except Exception:
        pass
    b = m.node_tree.nodes.get('Principled BSDF')
    if b:
        b.inputs['Base Color'].default_value = (*lin(color), 1)
        b.inputs['Roughness'].default_value = rough
    m.diffuse_color = (*lin(color), 1)
    m.roughness = rough
    return m

def mkobj(name, bm, color, rough=.8):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = link(bpy.data.objects.new(name, me))
    me.materials.append(mat('M_' + name, color, rough))
    return ob

def apply_mods(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    old = ob.data
    ob.modifiers.clear()
    ob.data = me
    bpy.data.meshes.remove(old)

def remesh(ob, voxel=.006, smooth=8, factor=.5):
    m = ob.modifiers.new('rm', 'REMESH')
    m.mode = 'VOXEL'
    m.voxel_size = voxel
    if smooth:
        s = ob.modifiers.new('sm', 'SMOOTH')
        s.factor = factor
        s.iterations = smooth
    apply_mods(ob)

def decimate(ob, target):
    n = len(ob.data.polygons)
    if n > target:
        d = ob.modifiers.new('dc', 'DECIMATE')
        d.ratio = target / n
        apply_mods(ob)

def smooth_shade(ob):
    try:
        ob.data.shade_smooth()
    except Exception:
        for p in ob.data.polygons:
            p.use_smooth = True

def displace(ob, fn):
    me = ob.data
    for v in me.vertices:
        d = fn(v.co)
        if d:
            v.co = v.co + v.normal * d
    me.update()

def solid_bm(bm, thick, offset=-1.0):
    me = bpy.data.meshes.new('tmp')
    bm.to_mesh(me)
    bm.free()
    ob = link(bpy.data.objects.new('tmp', me))
    s = ob.modifiers.new('so', 'SOLIDIFY')
    s.thickness = thick
    s.offset = offset
    s.use_rim = True
    apply_mods(ob)
    out = bmesh.new()
    out.from_mesh(ob.data)
    m = ob.data
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(m)
    return out

def skin(ob, hem=False, allow_head=False, no=()):
    for n in SEG:
        if n != 'root':
            ob.vertex_groups.new(name=n)
    me = ob.data
    W = []
    for v in me.vertices:
        nn = no
        # 몸통 옆구리(바깥을 향한 면)는 팔뼈를 따르지 않게: 팔을 들어도 옆구리 피부가 끌려 올라가 늘어나지 않음
        if abs(v.co.x) < .158 and .5 < v.co.z < .9 and (v.normal.x * (1 if v.co.x > 0 else -1) > -.2 or abs(v.co.x) < .12):
            nn = tuple(no) + ARMS
        W.append(auto_weights(v.co, hem, allow_head, nn))
    # 겨드랑이 둘레는 몸통·팔 가중치를 이웃끼리 고르게 섞음 (몇 mm 사이에서 확 바뀌면 팔을 들 때 실처럼 늘어남)
    nb = [[] for _ in me.vertices]
    for e in me.edges:
        a_, b_ = e.vertices
        nb[a_].append(b_); nb[b_].append(a_)
    zone = [i for i, v in enumerate(me.vertices) if .11 < abs(v.co.x) < .22 and .74 < v.co.z < .99]
    UP = ('chest', 'spine', 'neck', 'upperarm.L', 'upperarm.R')
    for i in zone:  # 겨드랑이엔 엉덩이·다리 뼈가 섞이지 않게
        w = {n: x for n, x in W[i].items() if n in UP} or {'chest': 1.0}
        t = sum(w.values()); W[i] = {n: x / t for n, x in w.items()}
    for _ in range(25):
        new = {}
        for i in zone:
            acc = dict(W[i])
            for j in nb[i]:
                for n, w in W[j].items():
                    if n in UP:
                        acc[n] = acc.get(n, 0) + w
            tot = sum(acc.values())
            new[i] = {n: w / tot for n, w in acc.items()}
        for i, w in new.items():
            W[i] = w
    for i, ws in enumerate(W):
        top = sorted(ws.items(), key=lambda kv: -kv[1])[:4]
        tot = sum(w for _, w in top)
        for n, w in top:
            ob.vertex_groups[n].add([i], w / tot, 'REPLACE')
    ob.parent = rig
    mo = ob.modifiers.new('Armature', 'ARMATURE')
    mo.object = rig

def bone_parent(ob, bone='head'):
    b = rig.data.bones[bone]
    ob.parent = rig
    ob.parent_type = 'BONE'
    ob.parent_bone = bone
    ob.matrix_parent_inverse = (rig.matrix_world @ b.matrix_local @ Matrix.Translation((0, b.length, 0))).inverted()

# ---------------------------------------------------------------- body
SKIN = '#ffe0c7'
bm = bmesh.new()
# 몸통: 어깨~엉덩이 폭이 같은 모서리 둥근 상자 (가슴·허리·골반 굴곡 없음, 참고 그림처럼)
def rbox(bm, c, half, r, seg=4):
    tmp = bmesh.new()
    bmesh.ops.create_cube(tmp, size=1.0)
    for v in tmp.verts:
        v.co = Vector((c[0] + v.co.x * 2 * half[0], c[1] + v.co.y * 2 * half[1], c[2] + v.co.z * 2 * half[2]))
    bmesh.ops.bevel(tmp, geom=list(tmp.verts) + list(tmp.edges), offset=r, segments=seg, profile=.5, affect='EDGES')
    me = bpy.data.meshes.new('tmp'); tmp.to_mesh(me); tmp.free(); bm.from_mesh(me); bpy.data.meshes.remove(me)
rbox(bm, (0, 0, .76), (.152, .108, .205), .075)
cap(bm, (0, 0, .95), (0, 0, 1.08), .052, .05)
bm_t = bm.copy()  # 팔 없는 몸 (소매 달린 옷의 몸판 원본: 팔 구멍 자국이 생기지 않게)
for sx in (1, -1):
    for b_ in (bm, bm_t):
        # 다리: 허벅지가 불룩하지 않은 곧은 기둥 (바깥선이 몸통 옆선과 이어짐)
        cap(b_, (sx * .09, 0, .62), (sx * .09, 0, .31), .064, .06)
        cap(b_, (sx * .09, 0, .31), (sx * .09, 0, .085), .06, .052)
        ell(b_, (sx * .09, -.035, .045), (.052, .095, .045))
    cap(bm, (sx * .17, 0, .965), (sx * .24, 0, .775), .056, .048)
    cap(bm, (sx * .24, 0, .775), (sx * .278, 0, .595), .048, .042)
    ell(bm, (sx * .285, -.005, .55), (.042, .036, .055))
    ell(bm, (sx * .267, -.03, .575), (.017, .017, .026))
body = mkobj('Body', bm, SKIN)
remesh(body, .006, 10, .6)
SRC = body.data.copy()  # 고해상도 몸 (옷 껍데기 원본)
INFO = [classify(v.co) for v in SRC.vertices]
tmp_ = mkobj('tmp_torso', bm_t, SKIN)
remesh(tmp_, .006, 10, .6)
SRC_T = tmp_.data.copy()
bpy.data.objects.remove(tmp_)
INFO_T = [classify(v.co, no_arm=True) for v in SRC_T.vertices]
decimate(body, 6500)
smooth_shade(body)
skin(body)
# 옷은 가장 가까운 몸 정점의 뼈 가중치를 따라가게 (몸과 똑같이 움직여서 뚫고 나오지 않게)
BW = [auto_weights(v.co) for v in body.data.vertices]
BKD = KDTree(len(body.data.vertices))
for i, v in enumerate(body.data.vertices):
    BKD.insert(v.co, i)
BKD.balance()

def torso_w(co):
    """겉옷 몸판·장식 전용: 높이로만 정하는 매끈한 가중치. 엉덩이 아래 자락은 다리를 살짝 따라간다."""
    f = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(max(0.0, min(1.0, (x - a) / (b - a))))
    sp, ch = f(.66, .78, co.z), f(.8, .92, co.z)
    k = .75 * max(0.0, min(1.0, (.6 - co.z) / .34))
    lf = f(-.1, .1, co.x)
    ws = {'hips': (1 - sp) * (1 - k), 'spine': sp * (1 - ch), 'chest': ch, 'thigh.L': k * lf, 'thigh.R': k * (1 - lf)}
    return {n: w for n, w in ws.items() if w > 1e-4}

def pants_w(co):
    """바지 전용: 허리는 몸판과 같고, 가랑이 아래는 같은 쪽 다리만 따라간다."""
    f = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(max(0.0, min(1.0, (x - a) / (b - a))))
    sp, hp, kn = f(.66, .78, co.z), f(.47, .63, co.z), f(.25, .37, co.z)
    wd = .004 + .07 * f(.43, .57, co.z)
    lf = f(-wd, wd, co.x)
    ws = {'spine': sp, 'hips': (1 - sp) * hp}
    for sd, k in (('L', lf), ('R', 1 - lf)):
        ws['thigh.' + sd] = (1 - hp) * kn * k
        ws['shin.' + sd] = (1 - hp) * (1 - kn) * k
    return {n: w for n, w in ws.items() if w > 1e-4}

def garment_weights(co, hem=False, no=()):
    if no == 'TORSO':
        return torso_w(co)
    if no == 'PANTS':
        return pants_w(co)
    if no == 'SHOE':  # 신발: 발목 아래는 발, 위는 바지와 같은 가중치
        sd = 'L' if co.x > 0 else 'R'
        k = max(0.0, min(1.0, (co.z - .05) / .07))
        k = k * k * (3 - 2 * k)
        ws = {n: w * k for n, w in pants_w(co).items()}
        ws['foot.' + sd] = 1 - k
        return {n: w for n, w in ws.items() if w > 1e-4}
    if (hem and co.z < .6) or base(classify(co)[0]) in ARMS:  # 소매·치맛단은 뼈 거리 기준 (팔을 들어도 소매가 따라감)
        return auto_weights(co, hem, False, no)
    acc = {}
    for _, i, d in BKD.find_n(co, 4):
        w = 1 / (d + .004) ** 2
        for n, x in BW[i].items():
            if base(n) in no or (hem and co.z < .66 and base(n) in ARMS):
                continue
            acc[n] = acc.get(n, 0) + w * x
    if not acc:
        return auto_weights(co, hem, False, no)
    top = sorted(acc.items(), key=lambda kv: -kv[1])[:4]
    tot = sum(x for _, x in top)
    return {n: x / tot for n, x in top}

def skin_g(ob, hem=False, no=()):
    for n in SEG:
        if n != 'root':
            ob.vertex_groups.new(name=n)
    for v in ob.data.vertices:
        for n, w in garment_weights(v.co, hem, no).items():
            ob.vertex_groups[n].add([v.index], w, 'REPLACE')
    ob.parent = rig
    mo = ob.modifiers.new('Armature', 'ARMATURE')
    mo.object = rig

def sstep(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)

def mix(a, b, t):
    return a + (b - a) * t

def grid_faces(bm, rows, closed):
    n = len(rows[0])
    for a, b in zip(rows, rows[1:]):
        for i in range(n if closed else n - 1):
            j = (i + 1) % n
            bm.faces.new((a[i], b[i], b[j], a[j]))

# ---------------------------------------------------------------- head (rigid, head bone)
HC = Vector((0, 0, 1.245))
bm = bmesh.new()
ell(bm, HC, (.205, .197, .193), seg=40, rings=28)
for sx in (1, -1):
    ell(bm, (sx * .198, .01, 1.235), (.035, .025, .045))
head = mkobj('Head', bm, SKIN)
smooth_shade(head)
bone_parent(head)

def face_obj(name, color, build, rough=.5):
    bm = bmesh.new()
    build(bm)
    ob = mkobj(name, bm, color, rough)
    smooth_shade(ob)
    bone_parent(ob)
    return ob

RX90 = Matrix.Rotation(math.radians(90), 4, 'X')
face_obj('Eye_Lash', '#2b2220', lambda bm: [cap(bm, (sx * .088, -.181, 1.262), (sx * (.088 + .016 * k), -.176, 1.276 - .006 * k), .0042, .003, seg=8) for sx in (1, -1) for k in (1, 1.6)], .4)
face_obj('Eyes', '#2b2220', lambda bm: [ell(bm, (sx * .07, -.177, 1.237), (.026, .014, .034)) for sx in (1, -1)], .3)
face_obj('Eye_Shine', '#ffffff', lambda bm: [ell(bm, (sx * .07 + .009, -.19, 1.25), (.008, .005, .009), seg=12, rings=8) for sx in (1, -1)], .2)
face_obj('Eyes_Happy', '#2b2220', lambda bm: [torus(bm, (sx * .07, -.186, 1.228), .02, .0055, (0, math.pi), 16, 8, RX90) for sx in (1, -1)], .4)
face_obj('Mouth_Smile', '#a0463c', lambda bm: torus(bm, (0, -.19, 1.205), .022, .006, (math.pi, 2 * math.pi), 16, 8, RX90), .4)
face_obj('Mouth_O', '#8a2f2f', lambda bm: torus(bm, (0, -.19, 1.182), .011, .0045, (0, 2 * math.pi), 16, 8, RX90), .4)

def mouth_open(bm):
    ell(bm, (0, -.184, 1.2), (.028, .012, .028))
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z > 1.2 + 1e-5], context='VERTS')
face_obj('Mouth_Open', '#8a2f2f', mouth_open, .4)
face_obj('Cheeks', '#ff9aa2', lambda bm: [ell(bm, (sx * .118, -.152, 1.2), (.03, .012, .019), Matrix.Rotation(sx * .62, 4, 'Z')) for sx in (1, -1)], .9)

# 콜록(추위)·두통(미세먼지) 표정
def fline(bm, pts, r_=.0055):
    """얼굴 겉면 앞에 붙는 선. pts: (x, z)"""
    q = [(x, -.197 * math.sqrt(max(0, 1 - (x / .205) ** 2 - ((z - 1.245) / .193) ** 2)) - .003, z) for x, z in pts]
    for a, b in zip(q, q[1:]):
        cap(bm, a, b, r_, r_, seg=10)
face_obj('Eyes_Squint', '#2b2220', lambda bm: [fline(bm, [(sx * .094, 1.256), (sx * .05, 1.236), (sx * .094, 1.216)], .006) for sx in (1, -1)], .4)  # > <
face_obj('Eyes_Pain', '#2b2220', lambda bm: [fline(bm, [(sx * (.07 + .027 * u), 1.232 - .009 * u - .01 * (1 - u * u)) for u in (-1, -.6, -.2, .2, .6, 1)], .0058) for sx in (1, -1)], .4)  # 질끈 감은 눈
face_obj('Brow_Sad', '#3b2a20', lambda bm: [fline(bm, [(sx * .04, 1.281), (sx * .066, 1.272), (sx * .094, 1.258)], .0052) for sx in (1, -1)], .6)  # 안쪽이 올라간 눈썹
face_obj('Mouth_Wavy', '#8a2f2f', lambda bm: fline(bm, [(.034 * u, 1.181 + .0065 * math.sin(u * 7.5)) for u in (i / 8 - 1 for i in range(17))], .0045), .4)  # 구불구불한 입
face_obj('Mouth_Cough', '#8a2f2f', lambda bm: ell(bm, (0, -.181, 1.178), (.021, .012, .024)), .4)

def wire(bm, pts, r_, seg=6):
    """가는 선 하나 (공을 잇지 않고 관으로 이어 점 수를 줄임)"""
    rows, m = [], len(pts) - 1
    for i, c in enumerate(pts):
        t = (pts[min(m, i + 1)] - pts[max(0, i - 1)]).normalized()
        X = t.orthogonal() if i == 0 else (X - t * X.dot(t)); X.normalize(); Y = t.cross(X)
        rows.append([bm.verts.new(c + (X * math.cos(a) + Y * math.sin(a)) * r_) for a in (2 * math.pi * j / seg for j in range(seg))])
    grid_faces(bm, rows, True)
    bm.faces.new(rows[0]); bm.faces.new(rows[-1])
# 집에서 고르는 표정 (무표정·슬픔·울음·화남·덜덜·충격)
DARK = '#2b2220'
def fblob(bm, x, z, rx, rz, d=.012, out=0.0):
    y = -.197 * math.sqrt(max(0, 1 - (x / .205) ** 2 - ((z - 1.245) / .193) ** 2))
    ell(bm, (x, y + .004 - out, z), (rx, d, rz))
arc = lambda cx, cz, w, h, n=10: [(cx + w * (2 * i / n - 1), cz + h * (1 - (2 * i / n - 1) ** 2)) for i in range(n + 1)]
face_obj('Mouth_Flat', '#a0463c', lambda bm: fline(bm, [(.026 * u, 1.186) for u in (-1, -.5, 0, .5, 1)], .0052), .4)
face_obj('Mouth_Sad', '#a0463c', lambda bm: fline(bm, arc(0, 1.168, .027, .016), .0056), .4)
def mouth_cry(bm):  # 아래가 넓은 반달 (엉엉)
    ell(bm, (0, -.181, 1.158), (.036, .013, .036))
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < 1.158 - 1e-5], context='VERTS')
    fline(bm, [(-.034, 1.159), (-.012, 1.164), (.012, 1.157), (.034, 1.159)], .005)
face_obj('Mouth_Cry', '#8a2f2f', mouth_cry, .4)
face_obj('Mouth_Angry', '#8a2f2f', lambda bm: fline(bm, [(-.034, 1.166), (-.02, 1.18), (0, 1.184), (.02, 1.18), (.034, 1.166)], .0066), .4)
face_obj('Mouth_Shock', '#8a2f2f', lambda bm: fblob(bm, 0, 1.164, .023, .034), .4)
def teeth(bm, grow=0.0, out=0.0):
    rows = []
    for i in range(17):
        x = (-.038 - grow) + (.076 + 2 * grow) * i / 16
        h = (.0155 + grow) * max(.0, 1 - abs(2 * i / 16 - 1) ** 5) ** .5 + .0005
        rows.append([bm.verts.new((x, -.197 * math.sqrt(1 - (x / .205) ** 2 - ((z - 1.245) / .193) ** 2) - d - out, z)) for z, d in ((1.18 - h, .0), (1.18 - h * .8, .004), (1.18 + h * .8, .004), (1.18 + h, .0), (1.18 + h * .5, -.012), (1.18 - h * .5, -.012))])
    grid_faces(bm, rows, True)
    bm.faces.new(rows[0]); bm.faces.new(rows[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
face_obj('Mouth_TeethRim', '#8a2f2f', lambda bm: teeth(bm, .005), .4)
face_obj('Mouth_Teeth', '#ffffff', lambda bm: teeth(bm, 0, .0025), .4)
def teeth_line(bm):  # 딱딱 부딪히는 이 (지그재그)
    q = [(-.035 + .07 * i / 10, 1.18 + (.0035 if i % 2 else -.0035)) for i in range(11)]
    q = [(x, -.197 * math.sqrt(1 - (x / .205) ** 2 - ((z - 1.245) / .193) ** 2) - .0068, z) for x, z in q]
    for a, b in zip(q, q[1:]):
        cap(bm, a, b, .0018, .0018, seg=8)
face_obj('Mouth_TeethLine', '#8a2f2f', teeth_line, .4)
face_obj('Brow_Angry', '#3b2a20', lambda bm: [fline(bm, [(sx * .03, 1.264), (sx * .062, 1.279), (sx * .1, 1.293)], .0068) for sx in (1, -1)], .6)
face_obj('Brow_Up', '#3b2a20', lambda bm: [fline(bm, arc(sx * .07, 1.294, .028, .01, 6), .005) for sx in (1, -1)], .6)
face_obj('Eyes_Shock', '#ffffff', lambda bm: [fblob(bm, sx * .07, 1.235, .035, .039, .011) for sx in (1, -1)], .3)
face_obj('Rim_Shock', DARK, lambda bm: [wire(bm, [Vector((x, -.197 * math.sqrt(1 - (x / .205) ** 2 - ((z - 1.245) / .193) ** 2) - .003, z)) for x, z in ((sx * .07 + .036 * math.sin(a), 1.235 + .04 * math.cos(a)) for a in (2 * math.pi * i / 36 for i in range(37)))], .0034, 8) for sx in (1, -1)], .4)
face_obj('Pupil_Shock', DARK, lambda bm: [fblob(bm, sx * .069, 1.235, .011, .013, .006, .013) for sx in (1, -1)], .3)
face_obj('Tears', '#7cc8ff', lambda bm: [fline(bm, [(sx * (.074 + .0035 * k + .0006 * k * k), 1.214 - .0105 * k) for k in range(9)], .0105) for sx in (1, -1)], .2)
def tear_drop(bm):
    for sx in (1, -1):
        cap(bm, (sx * .142, -.116, 1.108), (sx * .142, -.12, 1.133), .0125, .002, seg=16)
face_obj('Tear_Drop', '#7cc8ff', tear_drop, .2)
# 남성 얼굴: 턱이 조금 각진 머리 + 작은 눈 + 짙은 눈썹 + 코 (참고 그림)
bm = bmesh.new()
ell(bm, HC, (.205, .197, .193), seg=40, rings=28)
for v in bm.verts:
    t = max(0.0, min(1.0, (HC.z - v.co.z) / .193))
    v.co.x *= 1 + .06 * math.sin(math.pi * t)
for sx in (1, -1):
    ell(bm, (sx * .207, .01, 1.235), (.036, .028, .05))
ob = mkobj('Head_M', bm, SKIN); smooth_shade(ob); bone_parent(ob)
face_obj('Eyes_M', DARK, lambda bm: [fblob(bm, sx * .066, 1.235, .0185, .025, .012, .0) for sx in (1, -1)], .3)
face_obj('Shine_M', '#ffffff', lambda bm: [fblob(bm, sx * .066 + .006, 1.244, .0055, .0065, .004, .0125) for sx in (1, -1)], .2)
def brow_m(bm):
    for sx in (1, -1):
        q = [(sx * .034, 1.277, .0072), (sx * .052, 1.285, .0092), (sx * .075, 1.287, .0092), (sx * .1, 1.276, .006)]
        f = lambda x, z: (x, -.197 * math.sqrt(max(0, 1 - (x / .205) ** 2 - ((z - 1.245) / .193) ** 2)) - .002, z)
        for a, b in zip(q, q[1:]):
            cap(bm, f(*a[:2]), f(*b[:2]), a[2], b[2], seg=12)
face_obj('Brow_M', '#3b2a20', brow_m, .6)
face_obj('Nose_M', SKIN, lambda bm: ell(bm, (0, -.199, 1.2205), (.0145, .0155, .013)), .8)

# 사진 포즈: 윙크(왼눈 감음), 브이 손가락, 하트
face_obj('Eyes_Wink', '#2b2220', lambda bm: (ell(bm, (-.07, -.177, 1.237), (.026, .014, .034)), torus(bm, (.07, -.186, 1.228), .02, .0055, (0, math.pi), 16, 8, RX90)), .3)
face_obj('Shine_Wink', '#ffffff', lambda bm: ell(bm, (-.061, -.19, 1.25), (.008, .005, .009), seg=12, rings=8), .2)
def pose_obj(name, color, build, bone):
    bm = bmesh.new()
    build(bm)
    ob = mkobj(name, bm, color, .9)
    smooth_shade(ob)
    bone_parent(ob, bone)
pose_obj('Pose_V', SKIN, lambda bm: [cap(bm, (.286, sx * .011, .545), (.287, sx * .042, .45), .019, .0175, seg=14) for sx in (1, -1)], 'hand.L')
def heart(bm, c=(0, -.315, .985), k=.0052, n=56):
    """도톰한 하트"""
    c = Vector(c)
    P_ = [Vector((16 * math.sin(t) ** 3, 0, 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t))) * k for t in (2 * math.pi * i / n for i in range(n))]
    rows = []
    for j in range(1, 12):
        a = math.pi * j / 12
        rows.append([bm.verts.new(c + q * math.sin(a) ** .6 + Vector((0, -.026 * math.cos(a), 0))) for q in P_])
    grid_faces(bm, rows, True)
    for row, y in ((rows[0], -.027), (rows[-1], .027)):
        v = bm.verts.new(c + Vector((0, y, 0)))
        for i in range(n):
            bm.faces.new((v, row[i], row[(i + 1) % n]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])

# ---------------------------------------------------------------- hair (rigid)
HAIR = '#3b2a20'

def head_cap(bm, r, front, back, scale=(1, .98, .96)):
    """머리 중심 기준 구 껍데기. 앞쪽 경계 높이 front, 뒤쪽 back (중심 기준 z)."""
    ell(bm, HC, (r * scale[0], r * scale[1], r * scale[2]), seg=48, rings=32)
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=HC + Vector((0, 0, (front + back) / 2)),
                           plane_no=Vector((0, -(back - front) / (2 * r), 1)).normalized(), clear_inner=True)

# 머리카락은 복셀 변환 없이 격자 곡면으로 직접 만든다 (경계가 계단처럼 깨지지 않게).
# az: 정면 0, 캐릭터 왼쪽(+X) +90도, 뒤 180도. 높이는 모두 HC 기준.
HEAD_R, CAP_R = (.205, .197, .193), (.237, .233, .228)
D = math.radians

def sph_pt(r, az, th):
    return Vector((r[0] * math.sin(th) * math.sin(az), -r[1] * math.sin(th) * math.cos(az), r[2] * math.cos(th)))

def edge_rows(th0, th1, n, m, w=.17):
    """th0→th1 를 나누되, 끝 w 라디안은 둥글게 말리는 가장자리로 촘촘히. (각도, 두께 비율) 목록"""
    out = [(mix(th0, th1 - w, i / n), 1.0) for i in range(n)]
    for i in range(m + 1):
        a = math.pi / 2 * i / m
        out.append((th1 - w + w * math.sin(a), math.cos(a) * 1.06 - .06))
    return out

def cap_hair(bm):
    """정수리~옆~뒤. 이마선에서 옆머리로 부드러운 곡선으로 내려온다."""
    N, cols = 112, []
    for i in range(N):
        az = 2 * math.pi * i / N
        a = abs((az + math.pi) % (2 * math.pi) - math.pi)
        h = mix(.095, -.14, sstep(D(28), D(74), a))
        cols.append([HC + sph_pt(HEAD_R, az, th).lerp(sph_pt(CAP_R, az, th), k) for th, k in edge_rows(.09, math.acos(h / HEAD_R[2]), 20, 8)])
    rows = [[bm.verts.new(c[r]) for c in cols] for r in range(len(cols[0]))]
    grid_faces(bm, rows, True)
    top = bm.verts.new(HC + Vector((0, 0, CAP_R[2])))
    for i in range(N):
        bm.faces.new((top, rows[0][i], rows[0][(i + 1) % N]))

def bangs(bm, kind='full'):
    """앞머리: 정수리 겉면에서 그대로 이어져 내려오고, 끝은 이마에 붙는다. 양옆은 길어져 옆머리와 만난다.
    full 일자, half 한쪽으로 넘긴 반쪽 앞머리, none 앞머리 없이 가르마에서 양옆으로 넘긴 머리"""
    PART = {'full': 0, 'half': D(27), 'none': D(8)}[kind]
    N, W, STR = 104, D(80), D(27)
    cols = []
    for i in range(N + 1):
        az = -W + 2 * W * i / N
        a = abs(az)
        lock = abs(math.cos(math.pi * az / STR))                  # 가닥 가운데 1, 가닥 사이 0
        h = mix(.064, -.075, sstep(D(27), D(66), a)) - .016 * lock ** .7
        if kind != 'full':
            u = az - PART
            lock = abs(math.cos(math.pi * u / D(34))) if kind == 'none' else abs(math.cos(math.pi * u / D(30)))
            away = abs(u)
            h = mix(.1, -.075, sstep(D(2), D(60), away) * .55 + .45 * sstep(D(30), D(62), a))  # 가르마에서 관자놀이로 넘어가는 선
            if kind == 'half' and u < 0:
                h = mix(.1, min(.05, mix(.064, -.075, sstep(D(27), D(66), a))), sstep(0, D(20), away)) - .012 * lock ** .7 * sstep(0, D(12), away)
        side = 1 - sstep(D(52), W, a)
        col = []
        for th, k in edge_rows(D(22), math.acos(h / HEAD_R[2]), 18, 8, .2):
            down = sstep(D(25), D(78), th)
            lift = mix(-.005, .007, down * side) - .007 * down * side * (1 - lock) ** 2
            if kind != 'full':  # 가르마: 얕은 골
                lift -= .009 * math.exp(-((az - PART) / D(3.2)) ** 2) * sstep(D(20), D(34), th)
            o = sph_pt(CAP_R, az * mix(.9, 1, down), th)
            col.append(HC + sph_pt(HEAD_R, az, th).lerp(o + o.normalized() * lift, k))
        cols.append(col)
    grid_faces(bm, [[bm.verts.new(c[r]) for c in cols] for r in range(len(cols[0]))], False)

def curtain(bm, a0, bot_side, bot_back, r_bot, thick, waves=11, amp=.004, waist=0, curl=0, flip=0, jag=.008, tuck=False):
    """옆·뒤로 늘어지는 머리: 정수리 겉면 바로 안쪽에서 시작해 곧게 내려오는 두께 있는 한 덩어리."""
    NA, NE, NV, ND, top = 80, 8, 20, 8, .07
    # 단면 둘레: (호 위치 -1..1, 두께 방향 -1..1, 끝 둥글림)
    loop = [(mix(-1, 1, i / NA), 1.0, 0.0) for i in range(NA + 1)]
    loop += [(1, math.cos(math.pi * i / NE), math.sin(math.pi * i / NE)) for i in range(1, NE)]
    loop += [(mix(1, -1, i / NA), -1.0, 0.0) for i in range(NA + 1)]
    loop += [(-1, -math.cos(math.pi * i / NE), -math.sin(math.pi * i / NE)) for i in range(1, NE)]
    vs = [(.92 * i / NV, 1.0) for i in range(NV)] + [(.92 + .08 * math.sin(math.pi / 2 * i / ND), max(.04, math.cos(math.pi / 2 * i / ND))) for i in range(ND + 1)]
    rows = []
    for v, tk in vs:
        row = []
        for s, n, e in loop:
            az = math.pi + s * (math.pi - a0)
            back = sstep(D(70), D(150), abs((az + math.pi) % (2 * math.pi) - math.pi) if abs(s) > 1e-6 else math.pi)
            wv = math.cos(waves * (az - math.pi))
            if waist:
                back = sstep(D(104), D(140), abs((az + math.pi) % (2 * math.pi) - math.pi) if abs(s) > 1e-6 else math.pi)
            z = mix(top, mix(bot_side, bot_back, back) - jag * wv, v)
            f = math.sqrt(max(0, 1 - (max(z, 0) / CAP_R[2]) ** 2))   # 위쪽은 정수리 곡면을 따라감
            d = sstep(0, 1, min(1, max(0, -z) / -bot_side))
            T = thick * mix(.5, 1, sstep(top, -.06, z)) / 2
            off = mix(-.0003, -.006, sstep(.0, top, z)) - T + T * tk * n + amp * wv * d * (n > 0)
            rx, ry = mix(CAP_R[0], r_bot[0], d) * f + off, mix(CAP_R[1], r_bot[1], d) * f + off
            if tuck:  # 남자 머리는 귀 뒤 옆이 얇음: 위쪽 턱이 보이지 않게 그 두께에 맞춤
                g = .75 * (1 - sstep(D(112), D(140), abs((az + math.pi) % (2 * math.pi) - math.pi) if abs(s) > 1e-6 else math.pi)) * sstep(-.05, .05, z)
                rx, ry = rx - g * (CAP_R[0] - HEAD_R[0] - .012), ry - g * (CAP_R[1] - HEAD_R[1] - .012)
            if curl or flip:  # 굵은 웨이브 / 끝이 바깥으로 뻗침
                o_ = curl * math.sin(-z * 44 + 1.8 * math.sin(3 * az)) * d + flip * max(0, v - .55) ** 2 * 5
                rx, ry = rx + o_, ry + o_
            if waist:  # 등 쪽은 옷 겉으로, 폭은 팔에 닿지 않게 좁힘
                g = (1 - sstep(-.27, -.12, z)) * back
                rx, ry = mix(rx, .178 + off, g), mix(ry, waist + off, g)
            az += e * T * tk / .22
            row.append(bm.verts.new(HC + Vector((rx * math.sin(az), -ry * math.cos(az), z))))
        rows.append(row)
    grid_faces(bm, rows, True)
    for row in (rows[0], rows[-1]):  # C 자 단면이라 안팎을 짝지어 막음 (통째로 막으면 목 앞에 얇은 줄이 생김)
        last = 2 * NA + NE
        for i in range(NA):
            bm.faces.new((row[i], row[i + 1], row[last - i - 1], row[last - i]))
        bm.faces.new(row[NA:NA + NE + 1])
        bm.faces.new(row[last:] + [row[0]])

def hair_obj(name, build):
    """머리 조각: Hair_Cap(정수리)은 항상, Hair_Bangs(앞머리)는 모자를 쓰면 숨기고, 스타일 조각은 남긴다."""
    bm = bmesh.new()
    build(bm)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    f = max(bm.faces, key=lambda f: (f.calc_center_median() - HC).length)
    if f.normal.dot(f.calc_center_median() - HC) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    ob = mkobj(name, bm, HAIR, .6)
    smooth_shade(ob)
    bone_parent(ob)
    return ob

hair_obj('Hair_Cap', cap_hair)
hair_obj('Hair_Bangs', bangs)
hair_obj('Hair_BangsHalf', lambda bm: bangs(bm, 'half'))
hair_obj('Hair_BangsNone', lambda bm: bangs(bm, 'none'))
hair_obj('Hair_Long', lambda bm: curtain(bm, D(66), -.235, -.315, (.215, .195), .055))
hair_obj('Hair_Bob', lambda bm: curtain(bm, D(66), -.15, -.165, (.235, .225), .06, 9, .003))
def waist_hair(name, ry):
    """허리까지 오는 머리: 옆은 어깨까지, 등 쪽만 길게. ry 는 등에서 띄우는 정도 (겉옷 두께별로 따로)"""
    bm = bmesh.new()
    curtain(bm, D(66), -.235, -.54, (.215, .195), .05, 11, .004, waist=ry)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    ob = mkobj(name, bm, HAIR, .6)
    smooth_shade(ob)
    for n in ('head', 'chest', 'spine'):
        ob.vertex_groups.new(name=n)
    for v in ob.data.vertices:  # 위는 머리, 어깨 아래는 등을 따라 움직여 옷을 뚫지 않음
        k, c = sstep(.9, 1.07, v.co.z), sstep(.72, .9, v.co.z)
        for n, w in (('head', k), ('chest', (1 - k) * c), ('spine', (1 - k) * (1 - c))):
            if w > 1e-4:
                ob.vertex_groups[n].add([v.index], w, 'REPLACE')
    ob.parent = rig
    ob.modifiers.new('Armature', 'ARMATURE').object = rig
waist_hair('Hair_Waist', .222)
waist_hair('Hair_WaistOut', .25)
waist_hair('Hair_WaistPad', .29)

# ---- 묶은 머리·땋은 머리·숏컷 (참고 그림의 여러 스타일). 이름 Tie_* 는 머리끈·리본
def crv(pts, n):
    """점들을 지나는 매끈한 곡선"""
    P_ = [Vector(p) for p in pts]
    P_ = [P_[0] * 2 - P_[1]] + P_ + [P_[-1] * 2 - P_[-2]]
    out, m = [], len(P_) - 3
    for i in range(n + 1):
        u = min(m - 1e-6, m * i / n); k = int(u); t = u - k
        a, b, c, d = P_[k:k + 4]
        out.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out

def tail(bm, pts, rad, n=26, seg=26, flat=1.0, groove=7, amp=.05, spiral=0.0, ref=(0, -1, 0)):
    """곡선을 따라가는 머리 다발. rad: [굵기...], groove 결 개수, spiral 돌돌 말린 바퀴 수"""
    C = crv(pts, n)
    rows = []
    for i, c in enumerate(C):
        t = (C[min(n, i + 1)] - C[max(0, i - 1)]).normalized()
        X = (Vector(ref) - t * t.dot(Vector(ref))).normalized(); Y = t.cross(X)
        u = i / n * (len(rad) - 1); k = min(len(rad) - 2, int(u))
        R = mix(rad[k], rad[k + 1], sstep(0, 1, u - k))
        row = []
        for j in range(seg):
            a = 2 * math.pi * j / seg
            w = math.cos(a - 2 * math.pi * spiral * i / n) if spiral else math.cos(groove * a + 2.2 * i / n)
            q = R * (1 + (.16 if spiral else amp) * w)
            row.append(bm.verts.new(c + X * q * math.cos(a) * flat + Y * q * math.sin(a)))
        rows.append(row)
    grid_faces(bm, rows, True)
    bm.faces.new(rows[0]); bm.faces.new(rows[-1])

def swirl(bm, c, R, ax=(0, 0, 1), sq=.88, turns=2.2, seg=40, rings=26):
    """돌돌 만 똥머리"""
    q = Vector((0, 0, 1)).rotation_difference(Vector(ax).normalized())
    rows = []
    for i in range(1, rings):
        th = math.pi * i / rings
        row = []
        for j in range(seg):
            a = 2 * math.pi * j / seg
            w = ((a / (2 * math.pi) + turns * th / math.pi) % 1.0) - .5
            k = R * (1 - .085 * math.exp(-(w / .13) ** 2) * math.sin(th) ** .7)  # 감아올린 골 하나
            row.append(bm.verts.new(Vector(c) + q @ Vector((k * math.sin(th) * math.cos(a), k * math.sin(th) * math.sin(a), k * sq * math.cos(th)))))
        rows.append(row)
    grid_faces(bm, rows, True)
    bm.faces.new(rows[0]); bm.faces.new(rows[-1])

def head_obj(name, color, build, rough=.8):
    """머리뼈에 붙는 조각 (겹친 덩어리마다 법선을 따로 맞춤)"""
    bm = bmesh.new()
    build(bm)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    ob = mkobj(name, bm, color, rough)
    smooth_shade(ob)
    bone_parent(ob)
    return ob

def tie(bm, c, ax, R, r_=.011):
    q = Vector((0, 0, 1)).rotation_difference(Vector(ax).normalized()).to_matrix().to_4x4()
    m = Matrix.Translation(Vector(c)) @ q
    tmp = bmesh.new(); torus(tmp, (0, 0, 0), R, r_, seg=28, sseg=10)
    for v in tmp.verts:
        v.co = m @ v.co
    me = bpy.data.meshes.new('tmp'); tmp.to_mesh(me); tmp.free(); bm.from_mesh(me); bpy.data.meshes.remove(me)

def bow(bm, c, w, h, d, tilt=0.0):
    """리본: 가운데가 잘록한 두 날개"""
    M_ = Matrix.Rotation(tilt, 3, 'Y')
    for sx in (1, -1):
        rows = []
        for i in range(17):
            t = i / 16
            hh = h * (.2 + .8 * math.sin(math.pi * min(1, t * .8 + .02)) ** .8) * (1 if t < .9 else math.sqrt(max(.02, 1 - ((t - .9) / .1) ** 2)))
            dd = d * (.5 + .7 * math.sin(math.pi * t * .9 + .1)) * (1 if t < .9 else math.sqrt(max(.02, 1 - ((t - .9) / .1) ** 2)))
            rows.append([bm.verts.new(Vector(c) + M_ @ Vector((sx * w * t, dd * math.cos(a) * (1 + .12 * math.cos(6 * a)), hh * math.sin(a) + .12 * w * t))) for a in (2 * math.pi * j / 24 for j in range(24))])
        grid_faces(bm, rows, True)
        bm.faces.new(rows[0]); bm.faces.new(rows[-1])

SX = (1, -1)
TIE = '#e8604c'
hair_obj('Hair_Wave', lambda bm: curtain(bm, D(64), -.232, -.35, (.243, .228), .062, 9, .006, curl=.0125))
hair_obj('Hair_HushTop', lambda bm: curtain(bm, D(62), -.135, -.165, (.236, .226), .052, 11, .007, flip=.017, jag=.02))
hair_obj('Hair_HushLow', lambda bm: curtain(bm, D(68), -.23, -.315, (.212, .198), .05, 9, .007, flip=.02, jag=.016))
hair_obj('Hair_Pixie', lambda bm: curtain(bm, D(60), -.092, -.158, (.214, .203), .05, 13, .006))
head_obj('Hair_Pony', HAIR, lambda bm: tail(bm, [(0, .165, 1.395), (0, .245, 1.452), (0, .325, 1.4), (0, .345, 1.25), (0, .318, 1.08), (0, .305, .97)], [.03, .046, .062, .064, .054, .034, .006]), .6)
head_obj('Tie_Pony', TIE, lambda bm: tie(bm, (0, .205, 1.428), (0, .8, .58), .038))
head_obj('Hair_PonyLow', HAIR, lambda bm: tail(bm, [(0, .17, 1.185), (0, .238, 1.168), (0, .288, 1.1), (0, .292, 1.0), (0, .28, .9)], [.03, .04, .05, .05, .036, .006]), .6)
head_obj('Tie_PonyLow', TIE, lambda bm: tie(bm, (0, .222, 1.174), (0, 1, -.3), .038))
head_obj('Hair_Side', HAIR, lambda bm: tail(bm, [(.14, .05, 1.4), (.212, .06, 1.452), (.292, .055, 1.4), (.318, .04, 1.25), (.305, .025, 1.12), (.298, .015, 1.03)], [.028, .04, .054, .056, .046, .028, .005]), .6)
head_obj('Tie_Side', '#f2b632', lambda bm: tie(bm, (.18, .057, 1.432), (.8, .05, .6), .036))
head_obj('Hair_Twin', HAIR, lambda bm: [tail(bm, [(sx * .15, .06, 1.14), (sx * .215, .06, 1.125), (sx * .285, .045, 1.1), (sx * .335, .03, 1.035)], [.024, .034, .05, .045, .005], 20, 22) for sx in SX], .6)
head_obj('Tie_Twin', '#3f9b6c', lambda bm: [tie(bm, (sx * .212, .06, 1.126), (sx, 0, -.2), .034) for sx in SX])
head_obj('Hair_Buns', HAIR, lambda bm: [swirl(bm, (sx * .195, .035, 1.425), .078, (sx, .1, .75)) for sx in SX], .6)
head_obj('Tie_Buns', TIE, lambda bm: [tie(bm, (sx * .155, .03, 1.39), (sx, .1, .8), .05, .012) for sx in SX])
head_obj('Hair_TopBun', HAIR, lambda bm: swirl(bm, (0, .05, 1.522), .084, (0, .25, 1)), .6)
head_obj('Tie_TopBun', TIE, lambda bm: tie(bm, (0, .036, 1.468), (0, .25, 1), .056, .013))
head_obj('Hair_Bow', HAIR, lambda bm: bow(bm, (0, .05, 1.497), .135, .058, .034), .6)
head_obj('Tie_Bow', TIE, lambda bm: ell(bm, (0, .048, 1.497), (.022, .034, .03)))
head_obj('Hair_Drill', HAIR, lambda bm: [tail(bm, [(sx * .2, y0, 1.21), (sx * .232, y0, 1.15), (sx * .25, y0 - .005, 1.08), (sx * .255, y0 - .008, 1.0)], [.03, .058, .056, .048, .03], 44, 28, spiral=4.5) for sx in SX for y0 in (.0, .085)], .6)
def hairband(bm):
    tmp = bmesh.new()
    torus(tmp, (0, 0, 0), .243, .0105, (0, math.pi), 48, 10, RX90)
    for v in tmp.verts:
        v.co = HC + Matrix.Rotation(.16, 3, 'X') @ Vector((v.co.x, v.co.y * 1.6, v.co.z * .985))
    me = bpy.data.meshes.new('tmp'); tmp.to_mesh(me); tmp.free(); bm.from_mesh(me); bpy.data.meshes.remove(me)
    bow(bm, (.1, -.035, 1.478), .05, .022, .012, .42)
head_obj('Tie_Drill', '#d8394c', hairband)
def braid(bm):
    """한쪽으로 땋아 어깨 앞으로 내린 머리"""
    C = crv([(.165, -.03, 1.145), (.212, -.1, 1.1), (.21, -.175, 1.04), (.188, -.212, .965)], 9)
    for i in range(9):
        t = (C[i + 1] - C[i]).normalized()
        q = Vector((0, 0, 1)).rotation_difference(t).to_matrix()
        for k in SX:
            X = q @ Vector((1, 0, 0))
            R_ = (q @ Matrix.Rotation(k * .6, 3, 'Y')).to_4x4()
            g = 1 - .045 * i
            ell(bm, C[i] + X * k * .015 * g + t * (.006 * k), (.0215 * g, .026 * g, .03 * g), R_, 16, 10)
    tail(bm, [C[9], C[9] + Vector((-.006, -.002, -.03)), C[9] + Vector((-.012, 0, -.065))], [.016, .026, .02, .003], 12, 18)
head_obj('Hair_Braid', HAIR, braid, .6)
head_obj('Tie_Braid', '#f0932b', lambda bm: (tie(bm, (.187, -.212, .958), (-.2, -.1, -1), .02, .009), bow(bm, (.187, -.238, .96), .042, .018, .009)))

# ---- 남성 머리: 귀가 드러나는 짧은 옆머리(Hair_MCap) + 스타일별 앞·윗머리
def m_edge(a, front=.1):
    h = mix(front, -.02, sstep(D(34), D(62), a))      # 이마 → 구레나룻
    h = mix(h, .046, sstep(D(67), D(80), a))          # 귀 위
    return mix(h, -.125, sstep(D(102), D(128), a))    # 귀 뒤 → 목덜미

def cap_m(bm, out=CAP_R, front=.1, grow=None, N=112):
    cols = []
    for i in range(N):
        az = (2 * math.pi * i / N + math.pi) % (2 * math.pi) - math.pi
        h = m_edge(abs(az), front)
        side = sstep(D(50), D(80), abs(az)) * (1 - sstep(D(112), D(140), abs(az)))
        R = [mix(o, i_ + .014, side * .75) if out is CAP_R else o for o, i_ in zip(out, HEAD_R)]  # 옆은 짧게
        col = []
        for th, k in edge_rows(.09, math.acos(h / HEAD_R[2]), 20, 8, .13):
            up = 1 - sstep(D(48), D(75), th)
            o = sph_pt([mix(a_, b_, up) for a_, b_ in zip(R, out)], az, th)
            if grow:
                o = o + o.normalized() * grow(az, th)
            col.append(HC + sph_pt(HEAD_R, az, th).lerp(o, k))
        cols.append(col)
    rows = [[bm.verts.new(c[r_]) for c in cols] for r_ in range(len(cols[0]))]
    grid_faces(bm, rows, True)
    top = bm.verts.new(HC + Vector((0, 0, out[2] + (grow(0, .0) if grow else 0))))
    for i in range(N):
        bm.faces.new((top, rows[0][i], rows[0][(i + 1) % N]))

def fringe(bm, W, hf, lift, N=96, th0=18):
    """남성 앞머리. hf(az)=끝 높이, lift(az, down)=볼륨"""
    cols = []
    for i in range(N + 1):
        az = -W + 2 * W * i / N
        side = 1 - sstep(W * .72, W, abs(az))
        col = []
        for th, k in edge_rows(D(th0), math.acos(hf(az) / HEAD_R[2]), 18, 8, .16):
            down = sstep(D(20), D(62), th)
            o = sph_pt(CAP_R, az * mix(.9, 1, down), th)
            col.append(HC + sph_pt(HEAD_R, az, th).lerp(o + o.normalized() * mix(-.006, lift(az, down), down * side), k))
        cols.append(col)
    grid_faces(bm, [[bm.verts.new(c[r_]) for c in cols] for r_ in range(len(cols[0]))], False)

hair_obj('Hair_MCap', cap_m)
saw = lambda az, st: (az / st) % 1.0   # 한쪽으로 기운 뾰족한 가닥
def basic_h(az):
    t = saw(az + .1, D(21))
    return mix(.093, .012, sstep(D(34), D(60), abs(az))) - .034 * (1 - abs(2 * t - 1)) ** .8 * (1 - .5 * sstep(D(40), D(62), abs(az)))
hair_obj('Hair_MBasic', lambda bm: fringe(bm, D(64), basic_h, lambda az, d: .009 - .006 * (1 - math.sin(math.pi * saw(az + .1, D(21)))) ** 3))
def part_h(az):
    u = abs(az - D(16))
    return mix(.118, .03, sstep(D(1), D(48), u)) - .02 * sstep(D(36), D(60), abs(az))
hair_obj('Hair_MPart', lambda bm: fringe(bm, D(66), part_h, lambda az, d: .002 + .02 * math.exp(-((abs(az - D(16)) - D(22)) / D(14)) ** 2) - .006 * math.exp(-((az - D(16)) / D(6)) ** 2) + .002 * math.cos(az * 22)))
def up_grow(az, th):
    f = math.exp(-(az / D(46)) ** 2)
    return .05 * f * sstep(D(8), D(46), th) * (1 - .35 * sstep(D(56), D(64), th)) + .0032 * math.cos(az * 17) * f * sstep(D(6), D(26), th)
hair_obj('Hair_MUp', lambda bm: cap_m(bm, CAP_R, .118, up_grow))
hair_obj('Hair_MCrop', lambda bm: cap_m(bm, (.2165, .2085, .2045), .096))
def curls(bm):
    cap_m(bm, CAP_R, .078)
    n = 190
    for i in range(n):
        z = 1 - 2 * (i + .5) / n
        a = (i * 2.39996) % (2 * math.pi)
        az = (a + math.pi) % (2 * math.pi) - math.pi
        if z * .23 < max(.055, m_edge(abs(az), .085) + .012):
            continue
        q = math.sqrt(1 - z * z)
        k = .031 + .007 * math.sin(i * 7.3)
        ell(bm, HC + Vector((.232 * q * math.sin(az), -.229 * q * math.cos(az), .224 * z)), (k, k, k), None, 14, 10)
def curls_in(bm):  # 곱슬 사이로 이마·두피가 비치지 않게 안쪽을 촘촘히 채움
    n = 420
    for i in range(n):
        z = 1 - 2 * (i + .5) / n
        az = ((i * 2.39996) % (2 * math.pi) + math.pi) % (2 * math.pi) - math.pi
        if z * .21 < max(.06, m_edge(abs(az), .1) + .012):
            continue
        q = math.sqrt(1 - z * z)
        ell(bm, HC + Vector((.21 * q * math.sin(az), -.207 * q * math.cos(az), .203 * z)), (.026, .026, .026), None, 10, 8)
bm = bmesh.new(); curls(bm); curls_in(bm)
ob = mkobj('Hair_MCurl', bm, HAIR, .6)
remesh(ob, .0065, 3, .5); decimate(ob, 6500); smooth_shade(ob); bone_parent(ob)
def wolf_h(az):
    t = saw(az + .1, D(26))
    return mix(.07, -.03, sstep(D(30), D(62), abs(az))) - .03 * (1 - abs(2 * t - 1)) ** .8
hair_obj('Hair_MWolf', lambda bm: fringe(bm, D(70), wolf_h, lambda az, d: .012 - .007 * (1 - math.sin(math.pi * saw(az + .1, D(26)))) ** 3))
hair_obj('Hair_MWolfBack', lambda bm: curtain(bm, D(104), -.17, -.255, (.2, .192), .045, 13, .006, flip=.022, tuck=True))

pose_obj('Pose_Heart', '#ff6f91', heart, 'chest')

# ---------------------------------------------------------------- clothes
def shell_bm(pred, off, thick=.016, src=None, info=None):
    src, info = src or SRC, info or INFO
    bm = bmesh.new()
    bm.from_mesh(src)
    bm.normal_update()
    bm.verts.ensure_lookup_table()
    keep = [pred(v.co, *info[v.index]) for v in bm.verts]
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not all(keep[v.index] for v in f.verts)], context='FACES_ONLY')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    for v in bm.verts:
        v.co += v.normal * off
    return solid_bm(bm, thick, -1.0)

TORSO = ('hips', 'spine', 'chest')

def torso_bm(pred, off, thick=.016):
    """소매 달린 옷의 몸판: 팔 없는 몸에서 떠서 어깨 옆이 매끈하게 막혀 있다."""
    return shell_bm(pred, off, thick, SRC_T, INFO_T)

def sleeve_bm(sx, off, end, out=0.0, flare=0.0, thick=.008, top=.932, disp=None, puffy=0.0, seg=28):
    """소매: 어깨가 둥글게 닫힌 매끈한 관. 몸판에 꽂혀서 이음새가 깨끗한 곡선이 된다.
    off 팔에서 띄우는 두께, end 끝 위치(0~1 위팔, 1~2 아래팔), out 팔꿈치를 바깥으로, flare 소매 끝 벌어짐, puffy 퍼프 소매"""
    A, B, C = Vector((.158, 0, top)), Vector((.24 + out, 0, .775)), Vector((.278 + out * .4, 0, .595))
    def center(u):
        # 팔꿈치가 꺾이지 않게 앞뒤를 둥글게 이음
        k = .35
        if u < 1 - k:
            return A.lerp(B, u)
        if u > 1 + k:
            return B.lerp(C, u - 1)
        t = (u - 1 + k) / (2 * k)
        return A.lerp(B, 1 - k).lerp(B, t).lerp(B.lerp(C, k).lerp(B, 1 - t), t)
    def rad(u):
        limb = .056 - .008 * u if u < 1 else .048 - .006 * (u - 1)
        e = u / end
        return limb + off + flare * e * e + puffy * math.sin(math.pi * min(1, e * .9 + .1)) ** .8
    n = max(8, round(end * 17))
    rings = []  # (중심, 접선, 반지름)
    d0 = (center(.02) - center(0)).normalized()
    for i in range(1, 9):
        a = math.pi / 2 * i / 8
        rings.append((A - d0 * rad(0) * math.cos(a), d0, rad(0) * math.sin(a)))
    for i in range(1, n + 1):
        u = end * i / n
        rings.append((center(u), (center(u + .02) - center(u - .02)).normalized(), rad(u)))
    c, d, R = rings[-1]
    rings += [(c + d * thick * .4, d, R - thick * .2), (c + d * thick * .4, d, R - thick * .8), (c, d, R - thick), (c - d * .022, d, R - thick), (c - d * .022, d, R * .3)]
    inner = len(rings) - 5
    bm = bmesh.new()
    Y = Vector((0, 1, 0))
    rows = []
    for i, (c, d, R) in enumerate(rings):
        X = Y.cross(d).normalized()
        row = []
        for j in range(seg):
            a = 2 * math.pi * j / seg
            q = X * math.cos(a) + Y * math.sin(a)
            co = c + q * R
            if disp and 4 < i < inner - 1:
                co = co + q * disp(c) * .8
            row.append(bm.verts.new((co.x * sx, co.y, co.z)))
        rows.append(row)
    for a_, b_ in zip(rows, rows[1:]):
        for j in range(seg):
            k = (j + 1) % seg
            bm.faces.new((a_[j], a_[k], b_[k], b_[j]))
    bm.faces.new(rows[0]); bm.faces.new(rows[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.normal_update()
    return bm

SLV = {}  # 옷 이름 → 소매 정점이 시작되는 번호 (그 뒤는 모두 소매)

def sleeve_weights(co):
    # 어깨 쪽은 위팔뼈만 (둥근 어깨가 제자리에서 돌기만 해서 늘어나지 않음), 팔꿈치 둘레만 아래팔과 부드럽게 섞음
    sd = 'L' if co.x > 0 else 'R'
    a, b = SEG['upperarm.' + sd]
    d = (SEG['lowerarm.' + sd][1] - a).normalized()
    k = max(0.0, min(1.0, ((co - b).dot(d) + .07) / .14))
    k = k * k * (3 - 2 * k)
    return {n: w for n, w in (('upperarm.' + sd, 1 - k), ('lowerarm.' + sd, k)) if w > 1e-4}

def melt(ob, w, it=60):
    """w(높이)만큼만 여러 번 고르게 펴서, 조각이 만나는 자리의 턱을 녹인다."""
    me = ob.data
    nb = [[] for _ in me.vertices]
    for e in me.edges:
        a, b = e.vertices
        nb[a].append(b); nb[b].append(a)
    co = [v.co.copy() for v in me.vertices]
    zone = [(i, w(c.z)) for i, c in enumerate(co) if w(c.z) > .01]
    for _ in range(it):
        new = [(i, co[i].lerp(sum((co[j] for j in nb[i]), Vector()) / len(nb[i]), k)) for i, k in zone]
        for i, c in new:
            co[i] = c
    for v, c in zip(me.vertices, co):
        v.co = c
    me.update()

def cloth(name, color, bm, rough=1.0, voxel=.011, smooth=10, target=4200, disp=None, hem=False, rigid=None, no=(), soft=None):
    ob = mkobj(name, bm, color, rough)
    remesh(ob, voxel, smooth, .65)
    if soft:
        melt(ob, soft)
    if disp:
        displace(ob, disp)
        s2 = ob.modifiers.new('s2', 'SMOOTH'); s2.factor = .5; s2.iterations = 3
        apply_mods(ob)
    decimate(ob, target)
    ob.data.validate()
    smooth_shade(ob)
    if rigid:
        bone_parent(ob, rigid)
    else:
        skin_g(ob, hem, no=no)
    return ob

bm = bmesh.new(); cap(bm, (0, 0, .95), (0, 0, 1.075), .067, .064)
cloth('Cloth_Turtle', '#ffe0b2', bm, 1.0, target=1200, no=ARMS + LEGS)
# 롱패딩
def puff(co):
    ph = ((co.z - .2) / .12) % 1
    return .012 * math.sin(math.pi * ph)
def puff_short(co):  # 숏패딩: 더 촘촘하고 빵빵한 누빔
    ph = ((co.z - .2) / .085) % 1
    return .015 * math.sin(math.pi * ph) ** .7
bm = bmesh.new(); torus(bm, (0, .012, 1.0), .092, .036, mat=Matrix.Diagonal((1, .92, 1, 1)))
cloth('Cloth_LongPad_Fur', '#f3ece0', bm, 1.0, target=1500, no=ARMS + LEGS)

# 레인코트 + 모자
def hood_bm():
    """레인코트 모자: 얼굴 둘레가 매끈한 곡선으로 열린 둥근 껍데기"""
    bm = bmesh.new()
    N, IN, OUT, cols = 112, (.236, .232, .227), (.256, .254, .25), []
    for i in range(N):
        az = 2 * math.pi * i / N
        a = abs((az + math.pi) % (2 * math.pi) - math.pi)
        h = mix(.135, -.19, sstep(D(34), D(72), a))
        cols.append([HC + sph_pt(IN, az, th).lerp(sph_pt(OUT, az, th), max(0, k)) for th, k in edge_rows(.09, math.acos(h / .25), 20, 8, .08)])
    rows = [[bm.verts.new(c[r]) for c in cols] for r in range(len(cols[0]))]
    grid_faces(bm, rows, True)
    top = bm.verts.new(HC + Vector((0, 0, OUT[2])))
    for i in range(N):
        bm.faces.new((top, rows[0][i], rows[0][(i + 1) % N]))
    return solid_bm(bm, .006, -1.0)
bm = hood_bm()
bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
ob = mkobj('Cloth_Raincoat_Hood', bm, '#ffd54f', 1.0)
smooth_shade(ob); bone_parent(ob)

# 바지 / 반바지 / 치마
# 레깅스 (다리에 딱 붙는 얇은 층)
cloth('Cloth_Leggings', '#37474f', torso_bm(lambda p, b, t: (base(b) in ('hips', 'spine') and p.z < .66) or base(b) == 'thigh' or (base(b) == 'shin' and t < .9), .009, .007), .7, voxel=.007, no=ARMS)
# 양말 (발목 위까지)
cloth('Cloth_Socks', '#ffffff', shell_bm(lambda p, b, t: (base(b) == 'shin' and t > .78) or base(b) == 'foot', .005, .006), .9, voxel=.006, target=2000, no=ARMS)
# 장갑
cloth('Cloth_Gloves', '#8d6e63', shell_bm(lambda p, b, t: base(b) == 'hand' or (base(b) == 'lowerarm' and t > .9), .01, .01), 1.0, voxel=.006, target=2000, no=LEGS)
# 털모자
bm = bmesh.new()
head_cap(bm, .222, .045, -.07, (1, 1, 1))
bm = solid_bm(bm, .022, 1.0)
torus(bm, HC + Vector((0, 0, .006)), .226, .024, seg=64, mat=Matrix.Rotation(-.25, 4, 'X'))
cloth('Cloth_Beanie', '#ef5350', bm, 1.0, target=3500, rigid='head')
bm = bmesh.new(); ell(bm, (0, .02, HC.z + .262), (.052, .052, .05))
cloth('Cloth_Beanie_Pom', '#ffffff', bm, 1.0, voxel=.004, target=1200, rigid='head')

# 볼캡: 여섯 조각을 이은 둥근 몸통 + 앞으로 길게 뻗어 양옆이 굽은 챙 + 박음선 + 뒤쪽 구멍과 조절 끈 (참고 그림)
CAP_IN, CAP_OUT = (.2465, .2455, .2385), (.2585, .2575, .2505)
def cap_rim(a):
    return mix(.082, -.012, sstep(D(45), D(165), a))
def cap_edge(a):
    d = (math.pi - a) / D(30)
    return cap_rim(a) + (.088 * math.sqrt(1 - d * d) if d < 1 else 0)
def ballcap(bm):
    N, cols = 144, []
    for i in range(N):
        az = 2 * math.pi * i / N
        a = abs((az + math.pi) % (2 * math.pi) - math.pi)
        col = []
        for th, k in edge_rows(.06, math.acos(cap_edge(a) / CAP_OUT[2]), 22, 6, .05):
            o = sph_pt(CAP_OUT, az, th)
            o.y -= .010 * math.exp(-(a / D(48)) ** 2) * sstep(D(15), D(50), th)  # 빳빳하게 선 앞판
            g = .0022 * math.exp(-(((az + D(30)) % D(60) - D(30)) / D(1.6)) ** 2)  # 조각 이음매 골
            col.append(HC + sph_pt(CAP_IN, az, th).lerp(o - o.normalized() * g, max(0, k)))
        cols.append(col)
    rows = [[bm.verts.new(c[r_]) for c in cols] for r_ in range(len(cols[0]))]
    grid_faces(bm, rows, True)
    top = bm.verts.new(HC + Vector((0, 0, CAP_OUT[2])))
    for i in range(N):
        bm.faces.new((top, rows[0][i], rows[0][(i + 1) % N]))
def visor_pt(u, v, up=0.0):
    az = u * D(60)
    h = cap_rim(abs(az)) + .006
    q = sph_pt((.252, .258, .2505), az, math.acos(h / .2505))
    L = .17 * (1 - abs(u) ** 2.8) + .004
    return HC + Vector((q.x * (1 + .05 * v), q.y - L * v, q.z - .016 * v - .03 * v * v - .05 * abs(u) ** 2.2 * (1 - abs(u) ** 7) * v ** .8 + .012 * math.sin(math.pi * v * .6) + up))
def visor(bm):
    rows = []
    for i in range(61):
        u = -1 + 2 * i / 60
        top_ = [visor_pt(u, .97 * j / 14, .0055) for j in range(15)]
        bot_ = [visor_pt(u, .97 * j / 14, -.0055) for j in range(14, -1, -1)]
        rows.append([bm.verts.new(q) for q in top_ + [visor_pt(u, .992, .003), visor_pt(u, 1.0), visor_pt(u, .992, -.003)] + bot_])
    grid_faces(bm, rows, True)
    bm.faces.new(rows[0]); bm.faces.new(rows[-1])
def strap(bm):
    pts, nr = [], []
    for i in range(25):
        az = math.pi + D(-33) + D(66) * i / 24
        a = abs((az + math.pi) % (2 * math.pi) - math.pi)
        q = sph_pt((.253, .252, .2505), az, math.acos((cap_rim(a) + .012) / .2505))
        pts.append(HC + q); nr.append(Vector((q.x, q.y, 0)).normalized())
    sweep(bm, pts, nr, .0125, .0045)
def stitches(bm):
    for k in range(6):
        az = k * D(60)
        a = abs((az + math.pi) % (2 * math.pi) - math.pi)
        e = math.acos((cap_edge(a) + .004) / CAP_OUT[2])
        q = []
        for i in range(17):
            th = mix(.08, e, i / 16)
            o = sph_pt(CAP_OUT, az, th); o.y -= .010 * math.exp(-(a / D(48)) ** 2) * sstep(D(15), D(50), th)
            q.append(HC + o)
        wire(bm, q, .0019)
    for v in (.52, .68, .84):
        q = [visor_pt(u, v, .0062) for u in (-.93 + 1.86 * i / 36 for i in range(37))]
        wire(bm, q, .0017)
# 버킷햇 (깊은 몸통 + 빙 두른 아래로 처진 챙 + 띠)
bm = bmesh.new()
head_cap(bm, .232, .075, .0, (1, 1, 1.02))
bm = solid_bm(bm, .016, 1.0)
def brim(r0, z0, r1, z1, n=64, front_x=0):
    # 가운데가 빈 고리 모양 챙 (안쪽 r0, 바깥 r1)
    b2 = bmesh.new(); a_, c_ = [], []
    for i in range(n):
        t = 2 * math.pi * i / n
        a_.append(b2.verts.new((r0 * math.cos(t), r0 * math.sin(t), z0)))
        c_.append(b2.verts.new((r1 * math.cos(t), r1 * math.sin(t), z1)))
    for i in range(n):
        j = (i + 1) % n
        b2.faces.new((a_[i], a_[j], c_[j], c_[i]))
    return solid_bm(b2, .014, 0.0)
br = brim(.215, HC.z + .1, .298, HC.z + .058)
me_ = bpy.data.meshes.new('tmp'); br.to_mesh(me_); br.free(); bm.from_mesh(me_); bpy.data.meshes.remove(me_)
cloth('Cloth_Bucket', '#ffd54f', bm, .9, voxel=.005, smooth=4, target=3500, rigid='head')
bm = bmesh.new(); torus(bm, (0, 0, HC.z + .115), .228, .014, mat=Matrix.Diagonal((1, 1, 1.4, 1)))
cloth('Cloth_Bucket_Band', '#ffffff', bm, .8, voxel=.004, smooth=2, target=1200, rigid='head')
# 귀도리 (머리 위 띠 + 양쪽 털뭉치)
bm = bmesh.new()
torus(bm, (0, .01, HC.z + .01), .245, .012, (0, math.pi), mat=Matrix.Rotation(math.pi / 2, 4, 'X') @ Matrix.Rotation(0, 4, 'Z'))
for sx in (1, -1):
    ell(bm, (sx * .238, .01, HC.z - .01), (.04, .062, .066))
cloth('Cloth_Earmuff', '#f8bbd0', bm, 1.0, voxel=.004, smooth=3, target=2500, rigid='head')
# 안경·선글라스: 얼굴 앞의 살짝 휜 면 위에 테와 알을 만든다
def specs(name, color, cx, a, b, p=2.0, rim=.005, lens='Lens', cat=0.0, drop=0.0, cz=1.237, arm=None, depth=1.0):
    """cx 알 중심, a·b 반폭·반높이, p 모서리(2 동그라미, 클수록 네모), cat 바깥 위로 올라간 정도, drop 아래 안쪽이 처진 정도(보잉)"""
    f = lambda x, d=0.0: -.2175 + 1.15 * x * x - d
    def rim_pt(sx, t, k=1.0):
        c, s_ = math.cos(t), math.sin(t)
        x = a * math.copysign(abs(c) ** (2 / p), c); z = b * math.copysign(abs(s_) ** (2 / p), s_)
        if cat and z > 0 and x > 0:
            z += cat * (x / a) ** 2
        if drop:
            x *= 1 - .13 * max(0, -z / b) ; z *= 1 + drop * max(0, -s_)
        X = cx + x * k
        return Vector((sx * X, f(X), cz + z * k))
    T = 56
    def frame(bm):
        for sx in SX:
            if rim:
                q = [rim_pt(sx, 2 * math.pi * i / T) for i in range(T)]
                rows = []
                for i in range(T):
                    t = (q[(i + 1) % T] - q[i - 1]).normalized()
                    X = Vector((0, -1, 0)); Y = t.cross(X).normalized()
                    rows.append([bm.verts.new(q[i] + X * rim * depth * math.cos(w) + Y * rim * math.sin(w)) for w in (2 * math.pi * j / 10 for j in range(10))])
                grid_faces(bm, rows + [rows[0]], True)
            # 다리: 알 바깥쪽에서 귀까지
            r_ = arm or max(.0035, rim * .85)
            e = Vector((sx * (cx + a * .97), f(cx + a * .97), cz + b * .42 + cat * .6))
            q = [e, Vector((sx * .178, -.135, cz + .022)), Vector((sx * .217, -.04, cz + .02)), Vector((sx * .222, .02, cz + .008))]
            for a_, b_ in zip(q, q[1:]):
                cap(bm, a_, b_, r_, r_, seg=10)
        r_ = arm or max(.0035, rim * .85)
        zb = cz + b * .3
        q = [Vector((x, f(x) - .003, zb + .006 * (1 - (x / max(.006, cx - a * .95)) ** 2))) for x in (max(.006, cx - a * .95) * (i / 4 - 1) for i in range(9))]
        for a_, b_ in zip(q, q[1:]):
            cap(bm, a_, b_, r_, r_, seg=10)
    head_obj(name, color, frame, .45)
    def glass(bm):
        for sx in SX:
            rows = [[bm.verts.new(rim_pt(sx, 2 * math.pi * i / T, k) + Vector((0, d, 0))) for i in range(T)] for k, d in ((.02, -.0035), (.5, -.003), (.9, -.0018), (1.0, 0), (.9, .0016), (.02, .0016))]
            grid_faces(bm, rows, True)
            bm.faces.new(rows[0]); bm.faces.new(rows[-1])
    head_obj(f'{name}_{lens}', '#1c2330', glass, .15)

specs('Cloth_Sunglass', '#5d4037', .072, .042, .036, 2.2, .0062)                       # 기본
specs('Cloth_SunSquare', '#222222', .073, .049, .035, 5, .0072)                        # 네모
specs('Cloth_SunBig', '#222222', .078, .06, .058, 2.05, .006, cz=1.232)                # 왕 동그라미
specs('Cloth_SunCat', '#ef5350', .073, .048, .032, 2.7, .0072, cat=.02)                # 캣아이
specs('Cloth_SunAviator', '#d9a85a', .075, .053, .042, 2.5, .0032, drop=.28, cz=1.24)  # 보잉
specs('Cloth_GlassSquare', '#37474f', .072, .046, .033, 5, .0038, 'Glass')             # 네모
specs('Cloth_GlassRound', '#8d6e63', .071, .042, .042, 2, .0032, 'Glass')              # 동그란
specs('Cloth_GlassBig', '#222222', .078, .063, .061, 2.1, .0045, 'Glass', cz=1.232)    # 왕눈이
specs('Cloth_GlassRimless', '#9e9e9e', .072, .045, .031, 3.4, .0013, 'Glass', arm=.0028)   # 무테
specs('Cloth_GlassHorn', '#222222', .073, .047, .038, 3.2, .0088, 'Glass')             # 뿔테

# 마스크 (눈 아래 ~ 턱)
bm = bmesh.new()
# 머리(.205,.197,.193)보다 확실히 바깥에 두어 입·볼이 뚫고 나오지 않게 (얇은 판은 다듬기에서 줄어들어 여유를 둠)
def mask_bm(a=.217, b=.211, c=.205, nu=48, nv=20):
    # 얼굴 앞 타원면 위에 매끈한 격자: 위 가장자리는 가운데가 높고(입 위) 눈 밑은 피함
    bm = bmesh.new(); rows = []
    for j in range(nv + 1):
        row = []
        for i in range(nu + 1):
            x = -.19 + .38 * i / nu
            top = -.022 - .3 * abs(x) + .25 * max(0, abs(x) - .12)
            z = -.172 + (top + .172) * j / nv
            q = 1 - (x / a) ** 2 - (z / c) ** 2
            y = -b * math.sqrt(max(q, 0)) if q > 0 else 0
            row.append(bm.verts.new((x, min(y, -.03), HC.z + z)))
        rows.append(row)
    for j in range(nv):
        for i in range(nu):
            bm.faces.new((rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]))
    return bm
bm = mask_bm()
cloth('Cloth_Mask', '#ffffff', solid_bm(bm, .014, 1.0), .9, voxel=.003, smooth=5, target=3000, rigid='head')

# 목도리
bm = bmesh.new()
torus(bm, (0, 0, .99), .098, .042, mat=Matrix.Diagonal((1, .9, 1, 1)))
def scarf_tail(bm, pts):
    for (a, b) in zip(pts, pts[1:]):
        for i in range(9):
            ell(bm, Vector(a).lerp(Vector(b), i / 8), (.036, .017, .02))
scarf_tail(bm, [(.05, -.105, .985), (.058, -.135, .93), (.064, -.14, .8)])
cloth('Cloth_Scarf', '#e53935', bm, 1.0, target=2500, no=ARMS + LEGS)
# 패딩·코트 위에 두르는 목도리 (겉옷 깃 바깥으로 크게)
bm = bmesh.new()
torus(bm, (0, .005, 1.045), .122, .046, mat=Matrix.Diagonal((1, .92, 1, 1)))
scarf_tail(bm, [(.055, -.125, 1.03), (.066, -.172, .95), (.074, -.186, .8)])
cloth('Cloth_Scarf_Out', '#e53935', bm, 1.0, target=2800, no=ARMS + LEGS)

# ---------------------------------------------------------------- 가림 계산 + 몸 나누기
# 몸을 부위별로 나눠, 옷이 완전히 덮는 부위는 페이지에서 숨긴다 (몸이 옷 밖으로 튀어나오지 않게).
# 안쪽 옷이 바깥 옷에 완전히 덮이면 그 옷도 숨긴다 (예: 코트 안의 치마).
LAYER = {'Cloth_PantsIn': 2, 'Cloth_Overalls': 2, 'Cloth_Dress': 1, 'Cloth_Sandals': 2, 'Cloth_Slippers': 2, 'Cloth_Loafers': 2, 'Cloth_Ugg': 3, 'Cloth_Leggings': 1.5, 'Cloth_Socks': 1.5, 'Cloth_Vest': 3.5, 'Cloth_Coat': 5, 'Cloth_ShortPad': 5, 'Cloth_Tee': 1, 'Cloth_Long': 1, 'Cloth_Tank': 1, 'Cloth_Blouse': 1, 'Cloth_Bib': 3, 'Cloth_Turtle': 1, 'Cloth_Pants': 2, 'Cloth_Shorts': 2, 'Cloth_Skirt': 3,
         'Cloth_Sneakers': 2, 'Cloth_Sneakers_Sole': 2, 'Cloth_Boots': 3, 'Cloth_Jacket': 4, 'Cloth_Raincoat': 5,
         'Cloth_LongPad': 5, 'Cloth_LongPad_Fur': 6, 'Cloth_Raincoat_Hood': 6, 'Cloth_Scarf': 6, 'Cloth_Scarf_Out': 7}

def region(p):
    b, t = classify(p)
    bb, sd = base(b), ('_' + b.split('.')[1]) if '.' in b else ''
    if bb == 'neck':
        return 'Body_Neck'
    if bb in TORSO:
        z = p.z
        if z >= 1.02 or z >= .965 and math.hypot(p.x, p.y) < .064:
            return 'Body_Neck'  # 목 기둥: 어깨 윗부분(Collar)을 숨겨도 남음
        return 'Body_' + ('Hip' if z < .655 else 'Waist' if z < .78 else 'Chest' if z < .9 else 'Shoulder' if z < .965 else 'Collar')
    cuts = {'upperarm': [.5], 'lowerarm': [.45, .85], 'hand': [], 'thigh': [.5], 'shin': [.45, .83], 'foot': []}[bb]
    k = sum(t >= c for c in cuts)
    return f'Body_{bb}{"ABC"[k] if cuts else ""}{sd}'

def split_body():
    me = body.data
    names = {}
    for f in me.polygons:
        names.setdefault(region(f.center), []).append(f.index)
    out = []
    for rn, idx in sorted(names.items()):
        ob = body.copy(); ob.data = me.copy(); ob.name = rn; ob.data.name = rn
        COL.objects.link(ob)
        keep = set(idx)
        bm = bmesh.new(); bm.from_mesh(ob.data); bm.faces.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.index not in keep], context='FACES_ONLY')
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
        bm.to_mesh(ob.data); bm.free()
        out.append(ob)
    bpy.data.objects.remove(body)
    return out

def world_mesh(ob, dg):
    ev = ob.evaluated_get(dg)
    me = ev.to_mesh()
    mw = ob.matrix_world
    n3 = mw.to_3x3()
    vs = [mw @ v.co for v in me.vertices]
    ns = [(n3 @ v.normal).normalized() for v in me.vertices]
    ps = [tuple(p.vertices) for p in me.polygons]
    ev.to_mesh_clear()
    return vs, ns, ps

def bbox(vs, pad=0):
    lo = Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs))) - Vector((pad, pad, pad))
    hi = Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs))) + Vector((pad, pad, pad))
    return lo, hi

def inside(v, bb):
    return bb[0].x <= v.x <= bb[1].x and bb[0].y <= v.y <= bb[1].y and bb[0].z <= v.z <= bb[1].z

# 같이 입을 수 없는 옷 (서로 맞출 필요 없음)
EXCL = [{'Cloth_Sneakers', 'Cloth_Sneakers_Sole', 'Cloth_Boots', 'Cloth_Sandals', 'Cloth_Slippers', 'Cloth_Loafers', 'Cloth_Ugg'}, {'Cloth_Pants', 'Cloth_PantsIn', 'Cloth_Skirt', 'Cloth_Shorts', 'Cloth_Overalls', 'Cloth_Dress'}, {'Cloth_Sneakers', 'Cloth_Boots'}, {'Cloth_Sneakers_Sole', 'Cloth_Boots'},
        {'Cloth_Tee', 'Cloth_Long', 'Cloth_Tank', 'Cloth_Blouse', 'Cloth_Dress'}, {'Cloth_Jacket', 'Cloth_Raincoat', 'Cloth_LongPad', 'Cloth_Coat', 'Cloth_ShortPad'}, {'Cloth_Scarf', 'Cloth_Coat'}, {'Cloth_Scarf', 'Cloth_ShortPad'}, {'Cloth_Scarf', 'Cloth_Scarf_Out'},
        {'Cloth_Scarf', 'Cloth_Raincoat'}, {'Cloth_Scarf', 'Cloth_LongPad'}, {'Cloth_Scarf', 'Cloth_Jacket'}, {'Cloth_Scarf_Out', 'Cloth_LongPad_Fur'}]
ONLY_WITH = {'Cloth_Bib': 'Cloth_Overalls', 'Cloth_Turtle': 'Cloth_Long', 'Cloth_LongPad_Fur': 'Cloth_LongPad', 'Cloth_Raincoat_Hood': 'Cloth_Raincoat'}

def compat(a, b):
    if a == b or any(a in e and b in e for e in EXCL):
        return False
    for x, y in ((a, b), (b, a)):
        pa = ONLY_WITH.get(x)
        if pa and y != pa and not compat(pa, y):
            return False
    return True

def bvh_of(obs, no_sleeve=False):
    vs, ps = [], []
    for ob in obs:
        mw, o = ob.matrix_world, len(vs)
        n = SLV.get(ob.name, 1 << 30) if no_sleeve else 1 << 30
        vs += [mw @ v.co for v in ob.data.vertices]
        ps += [tuple(i + o for i in p.vertices) for p in ob.data.polygons if max(p.vertices) < n]
    return BVHTree.FromPolygons(vs, ps)

def inflate(O, inners, body_bvh, margin=.008):
    """바깥 옷 O 를, 같이 입을 수 있는 안쪽 옷과 몸보다 항상 바깥에 오도록 부분적으로 부풀린다."""
    me, mw = O.data, O.matrix_world
    n3, inv = mw.to_3x3(), mw.inverted()
    ib = [bvh_of([i], True) for i in inners]
    sleeved = O.name in SLV
    verts = me.vertices[:SLV.get(O.name, len(me.vertices))]  # 소매는 이미 넉넉한 관이라 부풀리지 않는다
    pts, dirs, raw = [], [], []
    for v in verts:
        p = mw @ v.co
        loc, bn, _, d = body_bvh.find_nearest(p)
        dr = (p - loc).normalized() if d > 1e-4 else (n3 @ v.normal).normalized()
        pos = -d
        if (p - loc).dot(bn) < 0:  # 몸 속에 묻힌 정점은 보이지 않으니 그대로 둔다
            pos, dr = -1.0, bn.normalized()
        for b in ib:
            q, qn, _, qd = b.find_nearest(p, .08)
            if q is not None and qn.dot(dr) > 0:
                pos = max(pos, (q - p).dot(dr))
        bn_, _ = classify(p, no_arm=True)
        a_, b_ = SEG[bn_]
        ab = b_ - a_
        tt = max(0.0, min(1.0, (p - a_).dot(ab) / ab.length_squared))
        rad = p - (a_ + ab * tt)
        if base(bn_) in TORSO:
            rad.z = 0
        if O.name in ('Cloth_Raincoat', 'Cloth_LongPad', 'Cloth_Coat', 'Cloth_Skirt') and p.z < .66:  # 치맛단은 몸 중심에서 바깥으로
            rad = Vector((p.x, p.y, 0))
        if sleeved:  # 몸판은 어디든 몸 중심축에서 바깥으로 (옆구리·밑단이 갈라지지 않게)
            rad = Vector((p.x, p.y, 0))
        if rad.length > 1e-4:  # 뼈에서 바깥으로 곧게 (안·겉면이 같은 방향으로 움직여 갈라지지 않게)
            dr = rad.normalized()
        mg = margin + (.022 if O.name in ('Cloth_Raincoat', 'Cloth_LongPad', 'Cloth_Coat') and p.z < .62 else .008 if O.name == 'Cloth_Jacket' and p.z < .68 else 0)
        pts.append(p); dirs.append(dr); raw.append(max(0.0, pos + mg))
    if max(raw) <= 0:
        return 0
    kd = KDTree(len(pts))
    for i, p in enumerate(pts):
        kd.insert(p, i)
    kd.balance()
    nb = [[j for _, j, _ in kd.find_range(p, .045)] for p in pts]
    mx = [max(raw[j] for _, j, _ in kd.find_range(p, .07)) for p in pts]
    sm = mx
    for _ in range(8):  # 부드럽게 (울퉁불퉁한 주름이 생기지 않게)
        sm = [sum(sm[j] for j in nb[i]) / len(nb[i]) for i in range(len(pts))]
    for v, p, dr, d in zip(verts, pts, dirs, sm):
        if d > 0:
            v.co = inv @ (p + dr * d)
    me.update()
    return max(sm)

# 팔 없는 몸 기준 (늘어뜨린 팔·손 때문에 허리 옆이 파이지 않게)
TORSO_BVH = BVHTree.FromPolygons([v.co.copy() for v in SRC_T.vertices], [tuple(p.vertices) for p in SRC_T.polygons])
OUTERS = ('Cloth_Tee', 'Cloth_Long', 'Cloth_Tank', 'Cloth_Blouse', 'Cloth_Dress', 'Cloth_Pants', 'Cloth_PantsIn', 'Cloth_Shorts', 'Cloth_Skirt', 'Cloth_Overalls',  # 부풀리지 않는 옷: 이미 넉넉하거나 안쪽 옷에 맞춰 만든 것
          'Cloth_Vest', 'Cloth_Bib', 'Cloth_Jacket', 'Cloth_Coat', 'Cloth_Raincoat', 'Cloth_ShortPad', 'Cloth_LongPad')
def inflate_layers(lo, hi):
  for g in sorted([o for o in bpy.data.objects if o.name in LAYER and lo <= LAYER[o.name] < hi and o.name not in OUTERS], key=lambda o: LAYER[o.name]):
      if g.parent_type == 'BONE' or g.name in os.environ.get('NOINF', '').split(','):
          continue
      inners = [h for h in bpy.data.objects if h.name in LAYER and LAYER[h.name] < LAYER[g.name] and compat(h.name, g.name)
                and not (h.name == 'Cloth_Skirt' and g.name in ('Cloth_Raincoat', 'Cloth_LongPad', 'Cloth_Coat'))]  # 긴 겉옷 안 치마는 숨김
      print('INFLATE', g.name, [h.name for h in inners], round(inflate(g, inners, TORSO_BVH), 4))
inflate_layers(0, 4)

# ---------------------------------------------------------------- 겉옷 (매끈한 곡면으로 직접 만듦)
# 몸판 = 높이마다 둥근 네모 단면을 쌓은 곡면. 안에 입는 바지·치마보다 항상 바깥이 되게 단면을 키운다.
# 깃·앞섶·단추·지퍼·허리끈은 같은 곡면 식 위에 얹어서 들뜨거나 겹치지 않는다.
def raw_cloth(name, color, bm, rough=1.0, w='TORSO'):
    """리메시 없이 그대로 쓰는 몸판·장식. 뼈 가중치는 높이로만 정해 (torso_w) 몸판과 장식이 똑같이 움직인다."""
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    ob = mkobj(name, bm, color, rough)
    smooth_shade(ob)
    skin_g(ob, no=w)
    return ob

class Torso:
    SK = .78  # 곡면 위치 s: 0 밑단 ~ SK 어깨선 ~ 1 목둘레
    def __init__(self, keys, inners, zs=.905, neck=(.074, .07, .998), p=2.5, puff=None, margin=.012):
        self.keys, self.hem, self.zs, self.neck, self.p, self.puff = keys, keys[0][0], zs, neck, p, puff
        self.N = 60
        zz = [mix(self.hem, zs, i / self.N) for i in range(self.N + 1)]
        need = [1.0] * len(zz)
        pts = [v.co for v in SRC_T.vertices] + [v.co for n in inners for v in bpy.data.objects[n].data.vertices[:SLV.get(n, 1 << 30)]]
        for q in pts:
            if self.hem - .03 < q.z < zs:
                a, b = self.base(q.z)
                r_ = math.hypot(q.x, q.y)
                f = ((abs(q.x) / a) ** p + (abs(q.y) / b) ** p) ** (1 / p) * (1 + margin / max(.05, r_))
                i = max(0, min(self.N, round((q.z - self.hem) / (zs - self.hem) * self.N)))
                need[i] = max(need[i], f)
        w = 6
        need = [max(need[max(0, i - w):i + w + 1]) for i in range(len(need))]
        for _ in range(45):
            need = [(need[max(0, i - 1)] + need[i] + need[min(self.N, i + 1)]) / 3 for i in range(len(need))]
        self.scale = need
        print('TORSO', self.hem, 'scale', round(min(need), 3), round(max(need), 3))
        L = [0.0]
        for i in range(400):
            L.append(L[-1] + (self.front((i + 1) / 400, 0) - self.front(i / 400, 0)).length)
        self.L = L

    def base(self, z):
        k = self.keys
        if z <= k[0][0]:
            return k[0][1:]
        for i in range(len(k) - 1):
            if z <= k[i + 1][0]:
                h = k[i + 1][0] - k[i][0]
                t = (z - k[i][0]) / h
                out = []
                for c in (1, 2):
                    sl = lambda j: (k[1][c] - k[0][c]) / (k[1][0] - k[0][0]) if j <= 0 else 0 if j >= len(k) - 1 else (k[j + 1][c] - k[j - 1][c]) / (k[j + 1][0] - k[j - 1][0])
                    out.append((2 * t ** 3 - 3 * t * t + 1) * k[i][c] + (t ** 3 - 2 * t * t + t) * h * sl(i) + (-2 * t ** 3 + 3 * t * t) * k[i + 1][c] + (t ** 3 - t * t) * h * sl(i + 1))
                return out
        return k[-1][1:]

    def ring(self, s):
        if s <= self.SK:
            z, ca, sa = mix(self.hem, self.zs, s / self.SK), 1.0, 0.0
        else:
            t = (s - self.SK) / (1 - self.SK) * math.pi / 2
            ca, sa = max(0.0, math.cos(t)) ** .8, math.sin(t) ** .8  # 어깨가 처지지 않게 조금 도톰한 곡선
            z = mix(self.zs, self.neck[2], sa)
        a, b = self.base(min(z, self.zs))
        u = max(0, min(1, (min(z, self.zs) - self.hem) / (self.zs - self.hem))) * self.N
        i = min(self.N - 1, int(u))
        k = mix(self.scale[i], self.scale[i + 1], u - i)
        d = self.puff(Vector((0, 0, z))) * (ca ** .5) if self.puff else 0
        return mix(self.neck[0], a * k, ca) + d, mix(self.neck[1], b * k, ca) + d, z, mix(2.0, self.p, ca)

    def pt(self, s, az):
        a, b, z, p = self.ring(s)
        sn, cs = math.sin(az), math.cos(az)
        r_ = (abs(sn / a) ** p + abs(cs / b) ** p) ** (-1 / p)
        return Vector((r_ * sn, -r_ * cs, z))

    def front(self, s, x):
        a, b, z, p = self.ring(s)
        return Vector((x, -b * max(0.0, 1 - min(1, abs(x / a)) ** p) ** (1 / p), z))

    def nrm(self, s, x):
        e = .004
        du = self.front(min(1, s + e), x) - self.front(max(0, s - e), x)
        dx = self.front(s, x + e) - self.front(s, x - e)
        return dx.cross(du).normalized()

    def s_at(self, z):
        return (z - self.hem) / (self.zs - self.hem) * self.SK

    def s_len(self, s0, e, s1=1.0):
        """s0~s1 사이를 표면 길이로 나눈 e(0~1) 위치 (깃 선이 곧게)"""
        f = lambda s: self.L[int(s * 400)]
        want = mix(f(s0), f(s1), e)
        i = next((i for i, l in enumerate(self.L) if l >= want), 400)
        return i / 400

    def mesh(self, seg=72, dz=.014, thick=.012):
        bm = bmesh.new()
        n = max(12, round((self.zs - self.hem) / dz))
        ss = [self.SK * i / n for i in range(n + 1)] + [self.SK + (1 - self.SK) * i / 10 for i in range(1, 11)]
        az = [2 * math.pi * i / seg for i in range(seg)]
        def ring_in(s, d, dz_):
            return [bm.verts.new(q - Vector((q.x, q.y, 0)).normalized() * d + Vector((0, 0, dz_))) for q in (self.pt(s, a) for a in az)]
        rows = [ring_in(0, .06, .03), ring_in(0, thick, .03), ring_in(0, thick, -.002), ring_in(0, thick * .6, -.006), ring_in(0, thick * .2, -.004)]
        rows += [[bm.verts.new(self.pt(s, a)) for a in az] for s in ss]
        rows += [ring_in(1, .004, .003), ring_in(1, .009, .0), ring_in(1, .012, -.012), ring_in(1, .03, -.014)]
        grid_faces(bm, rows, True)
        bm.faces.new(rows[0]); bm.faces.new(rows[-1])
        return bm

def stand_bm(bm, R=.08, z=1.014, h=.027, d=.011, n=64, seg=14):
    """목을 빙 두르는 세운 칼라"""
    rows = []
    for i in range(n):
        az = 2 * math.pi * i / n
        o = Vector((math.sin(az), -math.cos(az) * .95, 0))
        c = Vector((0, 0, z - .006 * math.cos(az)))
        rows.append([bm.verts.new(c + o * (R + d * math.cos(b) - .12 * h * math.sin(b)) + Vector((0, 0, h * math.copysign(abs(math.sin(b)) ** .8, math.sin(b))))) for b in (2 * math.pi * j / seg for j in range(seg))])
    grid_faces(bm, rows + [rows[0]], True)
    return bm

def sweep(bm, pts, nrms, w, d, seg=12):
    """표면을 따라가는 납작한 끈 (pts 중심, nrms 표면 바깥 방향, w 반폭, d 반두께)"""
    rows = []
    m = len(pts) - 1
    for i, (c, n) in enumerate(zip(pts, nrms)):
        t = (pts[min(m, i + 1)] - pts[max(0, i - 1)]).normalized()
        sd = t.cross(n).normalized()
        k = .55 if i in (0, m) else 1
        f = lambda v: math.copysign(abs(v) ** .6, v)
        rows.append([bm.verts.new(c + sd * w * k * f(math.cos(b)) + n * d * k * f(math.sin(b))) for b in (2 * math.pi * j / seg for j in range(seg))])
    grid_faces(bm, rows, True)
    bm.faces.new(rows[0]); bm.faces.new(rows[-1])

head_obj('Cloth_Cap', '#ff8a65', lambda bm: (ballcap(bm), visor(bm), ell(bm, HC + Vector((0, 0, CAP_OUT[2] + .003)), (.017, .017, .009))), 1.0)
head_obj('Cloth_Cap_Strap', '#c96a4d', strap, 1.0)
head_obj('Cloth_Cap_Stitch', '#b35a3f', stitches, 1.0)

def outer(name, color, T, sleeve, rough=1.0):
    bm = T.mesh()
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    SLV[name] = len(bm.verts)
    for sx in (1, -1) if sleeve else ():
        sb = sleeve_bm(sx, disp=T.puff, **sleeve)
        m = bpy.data.meshes.new('tmp'); sb.to_mesh(m); sb.free()
        bm.from_mesh(m); bpy.data.meshes.remove(m)
    ob = mkobj(name, bm, color, rough)
    smooth_shade(ob)
    for n in SEG:
        if n != 'root':
            ob.vertex_groups.new(name=n)
    for v in ob.data.vertices:
        for n, w in (torso_w(v.co) if v.index < SLV[name] else sleeve_weights(v.co)).items():
            ob.vertex_groups[n].add([v.index], w, 'REPLACE')
    ob.parent = rig
    ob.modifiers.new('Armature', 'ARMATURE').object = rig
    return ob

def patch(bm, T, rows, h, n=14):
    """곡면 위에 얹는 도톰한 조각. rows: [(s, x 왼쪽, x 오른쪽)], h 두께. 가장자리는 둥글게 말려 표면에 붙는다."""
    g = []
    us = [0, .0, .05, .14] + [i / n for i in range(3, n - 2)] + [.86, .95, 1, 1]
    m = len(rows) - 1
    for i, (s, x0, x1) in enumerate(rows):
        row = []
        for j, u in enumerate(us):
            edge = j in (0, len(us) - 1) or i in (0, m)
            soft = .65 if j in (1, len(us) - 2) or i in (1, m - 1) else 1
            x = mix(x0, x1, u)
            row.append(bm.verts.new(T.front(s, x) + T.nrm(s, x) * (-.003 if edge else h * soft)))
        g.append(row)
    grid_faces(bm, g, False)

def vneck(T, zv, wn, e1=1.0, n=26):
    """V 앞섶: 아래 끝 높이 zv, 목둘레에서 반폭 wn → [(s, 반폭, e)]"""
    s0 = T.s_at(zv)
    return [(T.s_len(s0, e1 * i / n), wn * e1 * i / n, e1 * i / n) for i in range(n + 1)]

def inner_bm(T, zv, wn):
    """V 사이로 보이는 안쪽 옷 (페이지에서 입은 상의 색으로 칠함)"""
    bm = bmesh.new()
    patch(bm, T, [(s, -w - .003, w + .003) for s, w, e in vneck(T, zv, wn)], .0022)
    torus(bm, (0, 0, 1.0), .063, .011, seg=48)
    return bm

def scale_y(q, k):
    return Vector((q.x, q.y * k, q.z))

def collar_bm(bm, a0=32, R=.094, z=1.008, long=.03, thick=.012, tilt=.45, drop=.012, n=56, seg=14, ys=1.0):
    """목 뒤로 도는 접힌 깃. 앞쪽 끝은 라펠 위로 이어진다."""
    rows = []
    for i in range(n + 1):
        v = -1 + 2 * i / n
        k = max(.05, (1 - abs(v) ** 14)) ** .5
        az = math.pi + v * (math.pi - D(a0))
        o = Vector((math.sin(az), -math.cos(az), 0))
        fr = max(0, math.cos(az))
        c = o * R + Vector((0, 0, z - drop * fr))
        u = o * math.cos(tilt) - Vector((0, 0, math.sin(tilt)))
        w = o * math.sin(tilt) + Vector((0, 0, math.cos(tilt)))
        rows.append([bm.verts.new(scale_y(c + (u * math.cos(b) * long + w * math.sin(b) * thick) * k, ys)) for b in (2 * math.pi * j / seg for j in range(seg))])
    grid_faces(bm, rows, True)
    bm.faces.new(rows[0]); bm.faces.new(rows[-1])

def lapel_bm(T, zv, wn, width=.05, collar=True):
    bm = bmesh.new()
    for sx in (1, -1):
        rows = []
        for s, w, e in vneck(T, zv, wn, .88, 34):
            lw = width * (e / .6) ** .85 if e < .6 else width * mix(1, .7, sstep(.6, .65, e))  # .6 위에서 쏙 들어간 깃 홈
            rows.append((s, *sorted((sx * (w - .002), sx * (w + max(.006, lw))))))
        patch(bm, T, rows, .0075)
    if collar:
        collar_bm(bm)
    return bm

def band_bm(T, zv, wn, width=.016):
    """가디건: V 둘레를 따라 목 뒤까지 도는 골지 단 + 앞 여밈 단"""
    bm = bmesh.new()
    for sx in (1, -1):
        patch(bm, T, [(s, *sorted((sx * (w - .002), sx * (w + width)))) for s, w, e in vneck(T, zv, wn)], .006, 10)
    s0 = T.s_at(zv)
    patch(bm, T, [(mix(.004, s0 + .012, i / 24), -width, width) for i in range(25)], .006, 10)
    collar_bm(bm, 38, .077, 1.0, .013, .011, .2, .004)
    return bm

def line_bm(bm, T, x, z0, z1, r=.003, n=40, sink=.3):
    """앞 여밈선·지퍼: 표면을 따라 내려가는 가는 줄"""
    rows = []
    for i in range(n + 1):
        s = mix(T.s_at(z0), T.s_at(z1), i / n) if z1 <= T.zs else T.s_len(T.s_at(z0), i / n, .97)
        c, nn = T.front(s, x), T.nrm(s, x)
        sd = Vector((1, 0, 0))
        rows.append([bm.verts.new(c + nn * r * (math.sin(b) + sink) + sd * r * 1.3 * math.cos(b)) for b in (2 * math.pi * j / 8 for j in range(8))])
    grid_faces(bm, rows, True)
    bm.faces.new(rows[0]); bm.faces.new(rows[-1])
    return bm

def zip_bm(T, z0, z1):
    bm = line_bm(bmesh.new(), T, 0, z0, z1, .0055, 60)
    s = T.s_at(min(z1, T.zs - .005) - .02)
    ell(bm, T.front(s, 0) + T.nrm(s, 0) * .009, (.007, .004, .015), seg=12, rings=8)
    return bm

def btn_bm(T, pts, r=.011):
    bm = bmesh.new()
    for x, z in pts:
        s = T.s_at(z)
        n = T.nrm(s, x)
        ell(bm, T.front(s, x) + n * .002, (r, r, r * .45), n.to_track_quat('Z', 'Y').to_matrix().to_4x4(), seg=18, rings=10)
    return bm

def belt_bm(T, z, h=.019, d=.008, n=72):
    """허리끈: 몸판을 빙 두르는 납작한 띠 + 앞 버클"""
    bm = bmesh.new(); rows = []
    for i in range(n):
        az = 2 * math.pi * i / n
        row = []
        for j in range(12):
            b = 2 * math.pi * j / 12
            zz = z + h * math.copysign(abs(math.sin(b)) ** .6, math.sin(b))
            q = T.pt(T.s_at(zz), az)
            row.append(bm.verts.new(q + Vector((q.x, q.y, 0)).normalized() * (d * math.copysign(abs(math.cos(b)) ** .6, math.cos(b)))))
        rows.append(row)
    grid_faces(bm, rows + [rows[0]], True)
    return bm

# ---------------------------------------------------------------- 하의 (몸을 본뜨지 않고 바지 모양으로 만듦)
# 골반은 앞뒤가 평평한 둥근 네모, 다리통은 골반 앞면과 같은 면에서 곧게 내려온다 → 배·엉덩이·허벅지 굴곡이 드러나지 않는다.
def lerp_keys(keys, z):
    """keys: [(z, 값...)] 위에서 아래로"""
    if z >= keys[0][0]:
        return keys[0][1:]
    for a, b in zip(keys, keys[1:]):
        if z >= b[0]:
            t = sstep(0, 1, (a[0] - z) / (a[0] - b[0])) * .5 + .5 * (a[0] - z) / (a[0] - b[0])
            return [mix(x, y, t) for x, y in zip(a[1:], b[1:])]
    return keys[-1][1:]

def sec_pt(cx, a, b, p, z, az, d=0.0):
    sn, cs = math.sin(az), math.cos(az)
    q = (abs(sn / (a + d)) ** p + abs(cs / (b + d)) ** p) ** (-1 / p)
    return Vector((cx + q * sn, -q * cs, z))

PEL = [(.7, .17, .132, 2.9), (.6, .179, .137, 2.8), (.5, .186, .139, 2.7)]
# 바지통: 가랑이(CROTCH)까지는 골반 단면 하나, 그 아래는 같은 단면을 가운데에서 둘로 나눈 모양에서 시작해 밑단의 타원으로 서서히 바뀐다.
# 앞뒤 면이 끊기지 않고 곧게 내려오므로 허벅지·가랑이 굴곡이 생기지 않는다. (z, 중심 x, 반폭 x, 반폭 y, 타원으로 바뀐 정도)
CROTCH = .485
LEG_PANTS = [(CROTCH, .094, .09, .132, 0), (.4, .094, .088, .122, .35), (.26, .094, .086, .102, .85), (.11, .094, .084, .092, 1)]
LEG_IN = [(CROTCH, .094, .09, .132, 0), (.43, .0925, .083, .112, .55), (.36, .0915, .076, .092, .9), (.28, .09, .069, .072, 1), (.11, .09, .064, .064, 1)]
LEG_SHORT = [(CROTCH, .094, .094, .136, 0), (.4, .098, .099, .136, .3)]

def leg_pt(pel, legs, sx, z, az, d=0.0):
    """다리통 겉면의 점. az 는 다리 중심에서 본 방향(0=앞, +=바깥)"""
    cx, a, b, k = lerp_keys(legs, z)
    A, B, P = lerp_keys(pel, z)
    A += max(0, CROTCH - z) * .12 * (1 - k)
    sn, cs = math.sin(az), math.cos(az)
    lo, hi = 0.0, .5
    for _ in range(26):  # 골반 단면까지의 거리
        m = (lo + hi) / 2
        lo, hi = (m, hi) if (abs((cx + m * sn) / A) ** P + abs(m * cs / B) ** P) < 1 else (lo, m)
    u = max(0.0, min(1.0, (CROTCH - z) / .12))
    gap = .011 * u  # 두 다리 사이 틈
    inv = max(0.0, -sn) / (cx - gap)
    n = mix(40, 7, u ** .6)  # 안쪽 모서리 둥글기
    half = lo if inv == 0 else 1 / ((1 / lo) ** n + inv ** n) ** (1 / n)
    ov = (abs(sn / a) ** 2.2 + abs(cs / b) ** 2.2) ** (-1 / 2.2)
    q = mix(half, ov, k) + d
    return Vector((sx * (cx + q * sn), -q * cs, z))

def trousers(name, color, pel, legs, end, M=40, K=14):
    bm = bmesh.new()
    top = pel[0][0]
    n = 2 * M
    def ring(z, d=0.0):
        return [bm.verts.new(sec_pt(0, *lerp_keys(pel, z), z, 2 * math.pi * i / n, d)) for i in range(n)]
    R = [ring(top - .01, -.03), ring(top - .002, -.008), ring(top, -.003)] + [ring(mix(top - .003, CROTCH, i / 20)) for i in range(21)]
    grid_faces(bm, R, True)
    bm.faces.new(R[0])
    last = R[-1]
    seam = [bm.verts.new(last[M].co.lerp(last[0].co, j / K)) for j in range(1, K)]  # 가랑이 선 (뒤 → 앞)
    cx = legs[0][1]
    for sx in (1, -1):
        arc = [last[i if sx > 0 else (n - i) % n] for i in range(M + 1)]
        loop = arc + seam
        az = [math.atan2(sx * v.co.x - cx, -v.co.y) for v in loop]
        rows = [loop]
        m = max(6, round((CROTCH - end) / .012))
        for i in range(1, m + 1):
            z = mix(CROTCH, end, i / m)
            rows.append([bm.verts.new(leg_pt(pel, legs, sx, z, t)) for t in az])
        rows.append([bm.verts.new(leg_pt(pel, legs, sx, end, t, -.008)) for t in az])
        rows.append([bm.verts.new(leg_pt(pel, legs, sx, min(end + .03, CROTCH - .02), t, -.012)) for t in az])
        grid_faces(bm, rows, True)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return raw_cloth(name, color, bm, w='PANTS')

def ring_band(bm, sec, z, h, d, n=72, seg=12):
    """단면 sec(z)=(cx,a,b,p) 을 빙 두르는 납작한 단 (허리단·접은 밑단)"""
    f = lambda v: math.copysign(abs(v) ** .5, v)
    rows = []
    for i in range(n):
        az = 2 * math.pi * i / n
        rows.append([bm.verts.new(sec_pt(*sec(z + h * f(math.sin(b))), z + h * f(math.sin(b)), az, d * f(math.cos(b)))) for b in (2 * math.pi * j / seg for j in range(seg))])
    grid_faces(bm, rows + [rows[0]], True)

def cuff(name, color, pel, legs, end, h=.018, n=64, seg=12, d=.0055):
    """접어 올린 밑단"""
    bm = bmesh.new()
    f = lambda v: math.copysign(abs(v) ** .5, v)
    zc = end + h - .003
    for sx in (1, -1):
        rows = [[bm.verts.new(leg_pt(pel, legs, sx, zc + h * f(math.sin(t)), 2 * math.pi * i / n, d * f(math.cos(t)))) for t in (2 * math.pi * j / seg for j in range(seg))] for i in range(n)]
        grid_faces(bm, rows + [rows[0]], True)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return raw_cloth(name, color, bm, w='PANTS')

def pel_front(x, z, d=0.0, sg=-1):
    """골반 앞(sg=-1)·뒤(1) 겉면의 점과 바깥 방향"""
    g = lambda x, z: (lambda a, b, p: Vector((x, sg * b * max(0, 1 - min(1, abs(x / a)) ** p) ** (1 / p), z)))(*lerp_keys(PEL, z))
    n = (g(x + .003, z) - g(x - .003, z)).cross(g(x, z + .003) - g(x, z - .003)).normalized()
    n = n if n.y * sg > 0 else -n
    return g(x, z) + n * d, n

def pel_line(bm, xz, w=.0018, d=.0018, off=.001, sg=-1):
    q = [pel_front(x, z, off, sg) for x, z in xz]
    sweep(bm, [a for a, _ in q], [b for _, b in q], w, d, 8)

def pel_patch(bm, rows, h, sg=-1, n=10):
    g = []
    m = len(rows) - 1
    for i, (z, x0, x1) in enumerate(rows):
        us = [0, .04] + [j / n for j in range(1, n)] + [.96, 1]
        g.append([bm.verts.new(pel_front(mix(x0, x1, u), z, -.003 if i in (0, m) or j in (0, len(us) - 1) else h, sg)[0]) for j, u in enumerate(us)])
    grid_faces(bm, g, False)

trousers('Cloth_Pants', '#3f5f8f', PEL, LEG_PANTS, .11)
trousers('Cloth_PantsIn', '#3f5f8f', PEL, LEG_IN, .11)  # 부츠·장화 안에 넣어 입은 바지
trousers('Cloth_Shorts', '#7fa7d9', PEL, LEG_SHORT, .4)
cuff('Cloth_Pants_Cuff', '#8fb0dd', PEL, LEG_PANTS, .11)
cuff('Cloth_Shorts_Cuff', '#a8c8ee', PEL, LEG_SHORT, .4, .015)
# 바지 공용 디테일: 허리단, 벨트고리, 앞여밈(지퍼 덮개), 주머니
bm = bmesh.new()
WZ = .674
ring_band(bm, lambda z: (0, *lerp_keys(PEL, z)), WZ, .024, .005)
for x, sg in ((.066, -1), (-.066, -1), (.085, 1), (-.085, 1), (0, 1)):
    pel_line(bm, [(x, mix(WZ - .027, WZ + .024, i / 8)) for i in range(9)], .0065, .003, .007, sg)
pel_patch(bm, [(mix(.652, .56, i / 14), .002, mix(.027, .006, max(0, (i / 14 - .65) / .35) ** 2)) for i in range(15)], .0035)  # 지퍼 덮개
for sx in (1, -1):
    pel_line(bm, [(sx * (.082 + .062 * math.sin(math.pi / 2 * i / 14)), .65 - .05 * (1 - math.cos(math.pi / 2 * i / 14))) for i in range(15)], .0042, .0034)  # 앞주머니 입구
    pel_patch(bm, [(mix(.632, .56, i / 12), *sorted((sx * mix(.036, .04 + .033 * max(0, (i / 12 - .75) / .25), i / 12), sx * mix(.112, .108 - .033 * max(0, (i / 12 - .75) / .25), i / 12)))) for i in range(13)], .0035, 1)  # 뒷주머니
raw_cloth('Cloth_Denim_Waist', '#3f5f8f', bm, w='PANTS')
bm = bmesh.new()
c_, n_ = pel_front(0, .668, .0065)
ell(bm, c_, (.0115, .0045, .0115), seg=20, rings=12)  # 단추
pel_line(bm, [(0, mix(.65, .566, i / 14)) for i in range(15)], .0026, .0022, .0025)  # 지퍼
c_, n_ = pel_front(0, .636, .006)
ell(bm, c_, (.0045, .003, .011), seg=12, rings=8)  # 지퍼 손잡이
raw_cloth('Cloth_Denim_Stud', '#d9a85a', bm, w='PANTS')

# 치마 (허리단 + 아래로 퍼지는 주름)
SK_ = [(.7, .17, .132, 2.8), (.64, .178, .14, 2.6), (.38, .25, .216, 2.1)]
bm = bmesh.new()
def skirt_row(z, d=0.0, n=112):
    a, b, p = lerp_keys(SK_, z)
    k = .009 * max(0.0, min(1.0, (.66 - z) / .2))
    return [bm.verts.new(sec_pt(0, a, b, p, z, 2 * math.pi * i / n, d + k * math.cos(14 * 2 * math.pi * i / n))) for i in range(n)]
rows = [skirt_row(.7, -.04), skirt_row(.7, -.004)] + [skirt_row(mix(.699, .38, i / 26)) for i in range(27)] + [skirt_row(.376, -.004), skirt_row(.38, -.01), skirt_row(.42, -.012), skirt_row(.42, -.07)]
grid_faces(bm, rows, True)
bm.faces.new(rows[0]); bm.faces.new(rows[-1])
raw_cloth('Cloth_Skirt', '#f06292', bm)
bm = bmesh.new(); ring_band(bm, lambda z: (0, *lerp_keys(SK_, z)), WZ, .022, .005)
raw_cloth('Cloth_Skirt_Waist', '#f06292', bm)

# ---------------------------------------------------------------- 상의 (넉넉한 박스 모양, 밑단이 바지 허리춤을 덮음)
BOT_ = ['Cloth_Pants', 'Cloth_PantsIn', 'Cloth_Shorts', 'Cloth_Skirt', 'Cloth_Denim_Waist', 'Cloth_Skirt_Waist']
HEM = .686  # 상의 밑단: 허리단 윗부분을 덮고 단추·지퍼는 그 아래로 보인다
NECK_ = (.08, .075, .99)
def rib(name, color, R=.074, z=.99, r_=.0085):
    bm = bmesh.new(); torus(bm, (0, 0, z), R, r_, seg=56, mat=Matrix.Diagonal((1, .95, 1, 1)))
    return raw_cloth(name, color, bm)
TT = Torso([(HEM, .188, .152), (.8, .183, .142), (.905, .174, .126)], BOT_, neck=NECK_, margin=.008)
outer('Cloth_Tee', '#ffffff', TT, dict(off=.021, end=.7, flare=.013, thick=.008))
rib('Cloth_Tee_Collar', '#ffffff')
TLg = Torso([(HEM, .19, .154), (.8, .186, .145), (.905, .176, .128)], BOT_, neck=NECK_, margin=.008)
outer('Cloth_Long', '#90caf9', TLg, dict(off=.022, end=1.88, out=.006, thick=.009))
rib('Cloth_Long_Collar', '#90caf9')
# 셔츠 카라·앞단·단추
bm = bmesh.new(); collar_bm(bm, 11, .083, 1.0, .027, .008, .62, .012)
patch(bm, TLg, [(TLg.s_len(.004, i / 30, .95), -.013, .013) for i in range(31)], .003, 10)
raw_cloth('Cloth_Shirt_Collar', '#e3f2fd', bm)
bm = btn_bm(TLg, [(0, z) for z in (.89, .835, .78, .725)], .0075)
for v in bm.verts:
    v.co.y -= .003
raw_cloth('Cloth_Shirt_Btn', '#222222', bm)
outer('Cloth_Tank', '#ffffff', Torso([(HEM, .184, .148), (.8, .179, .142), (.905, .168, .13)], BOT_, neck=(.088, .08, .988), margin=.008), None)
outer('Cloth_Blouse', '#fff8e1', Torso([(HEM, .194, .158), (.8, .184, .143), (.905, .174, .126)], BOT_, neck=NECK_, margin=.008), dict(off=.016, end=.62, puffy=.024))
# 원피스: 어깨에서 치맛단까지 한 벌
outer('Cloth_Dress', '#f48fb1', Torso([(.4, .255, .22), (.56, .213, .177), (.72, .186, .147), (.905, .174, .126)], [], neck=NECK_), dict(off=.021, end=.7, flare=.013, thick=.008))

# 신발 (부풀리지 않고 발·바지 밑단에 맞춰 바로 만듦. 좌우가 붙지 않게 반지름은 .083 아래)
def leg_tube(bm, cx, z0, z1, r0, r1, n=40):
    """발목~종아리 통: 윗면이 평평하고 테두리만 살짝 둥글다"""
    rows = [(z0, r0)] + [(mix(z0, z1, i / 8), mix(r0, r1, i / 8)) for i in range(1, 9)]
    g = [[bm.verts.new((cx + r_ * math.cos(2 * math.pi * i / n), r_ * math.sin(2 * math.pi * i / n), z)) for i in range(n)] for z, r_ in rows]
    grid_faces(bm, g, True)
    bm.faces.new(g[0]); bm.faces.new(g[-1])

def shoe(name, color, build, voxel=.005, smooth=5, target=3000):
    bm = bmesh.new()
    for sx in (1, -1):
        build(bm, sx * .09)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return cloth(name, color, bm, 1.0, voxel=voxel, smooth=smooth, target=target, no='SHOE')

shoe('Cloth_Sneakers', '#f5f5f5', lambda bm, x: (ell(bm, (x, -.042, .056), (.067, .113, .055), seg=40, rings=28), leg_tube(bm, x, .05, .122, .067, .066)))
shoe('Cloth_Sneakers_Sole', '#ffffff', lambda bm, x: ell(bm, (x, -.042, .018), (.072, .121, .022), seg=40, rings=20), target=2000)
shoe('Cloth_Boots', '#6d4c41', lambda bm, x: (ell(bm, (x, -.042, .054), (.072, .118, .057), seg=40, rings=28), leg_tube(bm, x, .03, .27, .076, .08), torus(bm, (x, 0, .262), .073, .01)), target=5000)
shoe('Cloth_Ugg', '#c8a27a', lambda bm, x: (ell(bm, (x, -.04, .056), (.075, .12, .06), seg=40, rings=28), leg_tube(bm, x, .03, .19, .079, .08)), target=4000)
shoe('Cloth_Ugg_Fur', '#f3ece0', lambda bm, x: torus(bm, (x, 0, .192), .07, .0135), voxel=.004, smooth=3, target=2500)
shoe('Cloth_Slippers', '#90caf9', lambda bm, x: (ell(bm, (x, -.04, .013), (.066, .118, .015), seg=40, rings=20), ell(bm, (x, -.085, .042), (.064, .062, .054), seg=40, rings=28)), voxel=.004)
shoe('Cloth_Loafers', '#3e2723', lambda bm, x: (ell(bm, (x, -.046, .048), (.066, .118, .058), seg=40, rings=28), ell(bm, (x, -.045, .012), (.069, .122, .013), seg=40, rings=20)), voxel=.004, target=4000)

def sandal(bm, x):
    ell(bm, (x, -.04, .006), (.064, .115, .011), seg=40, rings=16)
    for y in (-.092, -.04):  # 발등을 감싸는 끈 두 줄 (발 단면을 그대로 따라감)
        f = math.sqrt(1 - ((y + .035) / .095) ** 2)
        a, b = .052 * f + .004, .045 * f + .004
        ts = [mix(-.5, math.pi + .5, i / 28) for i in range(29)]
        sweep(bm, [Vector((x + a * math.cos(t), y, .045 + b * math.sin(t))) for t in ts], [Vector((math.cos(t), 0, math.sin(t))) for t in ts], .012, .005)
    ts = [2 * math.pi * i / 40 for i in range(41)]  # 발목 끈
    sweep(bm, [Vector((x + .057 * math.cos(t), .057 * math.sin(t), .108)) for t in ts], [Vector((math.cos(t), math.sin(t), 0)) for t in ts], .008, .005)
shoe('Cloth_Sandals', '#a1887f', sandal, voxel=.003, smooth=2, target=5000)

INN = ['Cloth_Pants', 'Cloth_PantsIn', 'Cloth_Shorts', 'Cloth_Denim_Waist', 'Cloth_Leggings']
TOPS_ = ['Cloth_Tee', 'Cloth_Long', 'Cloth_Tank', 'Cloth_Blouse']
# 블라우스 둥근 카라
bm = bmesh.new(); collar_bm(bm, 9, .094, .993, .032, .008, .42, .008, ys=.94)
raw_cloth('Cloth_Blouse_Collar', '#fff8e1', bm)
# 조끼 (민소매 누빔, V넥): 안에 입은 옷의 소매가 몸판 옆으로 나온다
def puff_vest(co):
    ph = ((co.z - .2) / .07) % 1
    return .007 * math.sin(math.pi * ph)
TV = Torso([(.62, .186, .15), (.75, .184, .146), (.905, .172, .132)], INN + ['Cloth_Skirt'] + TOPS_, puff=puff_vest, neck=(.08, .076, 1.006), margin=.008)
outer('Cloth_Vest', '#5c6bc0', TV, None)
raw_cloth('Cloth_Vest_Inner', '#ffffff', inner_bm(TV, .84, .056))
raw_cloth('Cloth_Vest_Zip', '#dddddd', zip_bm(TV, .626, .835))
# 멜빵바지: 상의를 안에 넣어 입는 높은 허리
PEL_O = [(.775, .194, .157, 2.5), (.69, .199, .163, 2.5), (.6, .194, .152, 2.7), (.5, .186, .139, 2.7)]
trousers('Cloth_Overalls', '#7fa7d9', PEL_O, LEG_SHORT, .4)
bm = bmesh.new(); ring_band(bm, lambda z: (0, *lerp_keys(PEL_O, z)), .762, .014, .0045)
raw_cloth('Cloth_Overalls_Waist', '#7fa7d9', bm, w='PANTS')
# 멜빵: 가슴판 + 어깨를 넘어가는 끈 + 등판 (반바지와 같이)
STUD = []
TB = Torso([(.7, .166, .122), (.905, .166, .122)], TOPS_, neck=(.125, .07, .996), margin=.005)
TOP_BVH = [bvh_of([bpy.data.objects[n]], True) for n in TOPS_]
def top_front(x, z, sg):
    """상의들 가운데 가장 바깥 겉면의 앞(sg=-1)·뒤(1) y"""
    hs = [b.ray_cast(Vector((x, sg, z)), Vector((0, -sg, 0)))[0] for b in TOP_BVH]
    return max([abs(h.y) for h in hs if h is not None and h.y * sg > 0] or [0])
def hug(q, gap):
    """점 q 를 상의 겉면 바로 위(gap)로 옮김"""
    best = None
    c = Vector((q.x, 0, .9))
    d = (q - c).normalized()
    for b in TOP_BVH:
        h = b.ray_cast(c + d * .4, -d)[0]
        if h is not None and (h - c).dot(d) > 0 and (best is None or (h - c).length > best):
            best = (h - c).length
    return c + d * (best + gap) if best else q
bm = bmesh.new()
patch(bm, TB, [(TB.s_at(mix(.745, .885, i / 12)), -.092, .092) for i in range(13)], .006)
n0 = len(bm.verts)
patch(bm, TB, [(TB.s_at(mix(.745, .83, i / 8)), -.075, .075) for i in range(9)], .006)
bm.verts.ensure_lookup_table()
for v in bm.verts[n0:]:
    v.co.y *= -1
for v in bm.verts:  # 가슴판·등판을 상의 겉면에 붙임
    sg = -1 if v.co.y < 0 else 1
    s = TB.s_at(v.co.z)
    v.co.y += sg * (top_front(v.co.x, v.co.z, sg) + .002 - abs(TB.front(s, v.co.x).y))
for sx in (1, -1):
    ps, ns = [], []
    for i in range(31):
        s = mix(TB.s_at(.865), 1, i / 30)
        x = sx * mix(.074, .098, sstep(0, 1, i / 30))
        ns.append(TB.nrm(s, x)); ps.append(TB.front(s, x) + ns[-1] * .006)
    for i in range(30, -1, -1):
        s = mix(TB.s_at(.8), 1, i / 30); x = sx * mix(.058, .098, sstep(0, 1, i / 30))
        q, n = TB.front(s, x), TB.nrm(s, x)
        ns.append(Vector((n.x, -n.y, n.z))); ps.append(Vector((q.x, -q.y, q.z)) + ns[-1] * .006)
    ps = [hug(q, .006) for q in ps]
    for _ in range(4):
        ps = [ps[0]] + [(a + b + c) / 3 for a, b, c in zip(ps, ps[1:], ps[2:])] + [ps[-1]]
    sweep(bm, ps, ns, .013, .005)
    STUD.append(ps[0] + Vector((0, -.006, .002)))
raw_cloth('Cloth_Bib', '#7fa7d9', bm)
bm = bmesh.new()
for q in STUD:
    ell(bm, q, (.011, .005, .011), seg=16, rings=10)
raw_cloth('Cloth_Bib_Stud', '#d9a85a', bm)
# 자켓 몸판 (자켓·가디건·바람막이·후드집업·레더자켓·짧은 트렌치 공용)
TJ = Torso([(.6, .206, .17), (.75, .202, .164), (.905, .19, .147)], INN + ['Cloth_Skirt'])
outer('Cloth_Jacket', '#6d4c41', TJ, dict(off=.024, end=1.9, out=.012, thick=.01))
raw_cloth('Cloth_Jacket_Inner', '#ffffff', inner_bm(TJ, .79, .05))
raw_cloth('Cloth_Jacket_Lapel', '#6d4c41', line_bm(lapel_bm(TJ, .79, .05), TJ, .016, .603, .792))
raw_cloth('Cloth_Jacket_Btn', '#222222', btn_bm(TJ, [(0, .755), (0, .685)]))
raw_cloth('Cloth_Leather_Zip', '#dddddd', zip_bm(TJ, .603, .785))
raw_cloth('Cloth_ShortTrench_Belt', '#d7b98e', belt_bm(TJ, .7))
raw_cloth('Cloth_ShortTrench_Btn', '#222222', btn_bm(TJ, [(sx * .05, z) for sx in (1, -1) for z in (.755, .645)]))
raw_cloth('Cloth_Cardigan_Inner', '#ffffff', inner_bm(TJ, .82, .046))
raw_cloth('Cloth_Cardigan_Lapel', '#c5e1a5', band_bm(TJ, .82, .046))
CB = btn_bm(TJ, [(0, z) for z in (.8, .74, .68, .622)], .0095)
for v in CB.verts:
    v.co.y -= .006
raw_cloth('Cloth_Cardigan_Btn', '#222222', CB)
raw_cloth('Cloth_Wind_Zip', '#dddddd', zip_bm(TJ, .603, .99))
bm = bmesh.new()
stand_bm(bm)  # 세운 칼라
ell(bm, (0, .118, .985), (.115, .05, .06), seg=32, rings=20)  # 등 뒤로 접힌 후드
raw_cloth('Cloth_Wind_Collar', '#4db6ac', bm)

# 코트 (코트·트렌치 공용, 무릎 길이)
TC = Torso([(.36, .222, .188), (.6, .21, .172), (.75, .202, .163), (.905, .19, .147)], INN)
outer('Cloth_Coat', '#455a64', TC, dict(off=.027, end=1.92, out=.012, flare=.003, thick=.01))
raw_cloth('Cloth_Coat_Inner', '#ffffff', inner_bm(TC, .81, .05))
raw_cloth('Cloth_Coat_Lapel', '#455a64', line_bm(lapel_bm(TC, .81, .05, .056), TC, .02, .364, .812, n=60))
raw_cloth('Cloth_Coat_Btn', '#222222', btn_bm(TC, [(sx * .055, z) for sx in (1, -1) for z in (.785, .675, .585)], .012))
raw_cloth('Cloth_Trench_Belt', '#d7b98e', belt_bm(TC, .73))
bm = bmesh.new()
s_ = TC.s_at(.73)
ell(bm, TC.front(s_, 0) + TC.nrm(s_, 0) * .01, (.02, .011, .023))
for x0, x1, z1 in ((-.006, -.022, .63), (.008, .026, .615)):  # 매듭에서 늘어진 끈 (단추 사이)
    ps, ns = [], []
    for i in range(15):
        s = TC.s_at(mix(.722, z1, i / 14)); x = mix(x0, x1, i / 14)
        ns.append(TC.nrm(s, x)); ps.append(TC.front(s, x) + ns[-1] * .008)
    sweep(bm, ps, ns, .01, .004)
raw_cloth('Cloth_Trench_Tie', '#d7b98e', bm)

# 레인코트
TR = Torso([(.32, .25, .214), (.6, .205, .168), (.75, .195, .156), (.905, .186, .142)], INN)
outer('Cloth_Raincoat', '#ffd54f', TR, dict(off=.029, end=1.92, out=.012, flare=.005, thick=.01))
RB = btn_bm(TR, [(0, z) for z in (.87, .77, .67, .57, .47)], .013)
raw_cloth('Cloth_Rain_Btn', '#222222', RB)
bm = bmesh.new(); stand_bm(bm, .08, 1.01, .022, .01)
raw_cloth('Cloth_Rain_Collar', '#ffd54f', line_bm(bm, TR, .022, .324, .9, n=60))

# 숏패딩 / 롱패딩 (가로 누빔)
TS = Torso([(.56, .198, .166), (.75, .2, .163), (.905, .19, .146)], INN + ['Cloth_Skirt'], puff=puff_short, neck=(.08, .076, 1.0))
outer('Cloth_ShortPad', '#ffb74d', TS, dict(off=.034, end=1.92, out=.018, thick=.014))
raw_cloth('Cloth_ShortPad_Zip', '#dddddd', zip_bm(TS, .566, .99))
bm = bmesh.new(); stand_bm(bm, .088, 1.016, .03, .018)
raw_cloth('Cloth_ShortPad_Collar', '#ffb74d', bm)
TL = Torso([(.22, .232, .198), (.6, .206, .17), (.75, .198, .16), (.905, .188, .144)], INN, puff=puff, neck=(.08, .076, 1.0))
outer('Cloth_LongPad', '#5c6f8f', TL, dict(off=.032, end=1.92, out=.018, thick=.014))
raw_cloth('Cloth_LongPad_Zip', '#dddddd', zip_bm(TL, .26, .99))
bm = bmesh.new(); ell(bm, (0, .125, .985), (.125, .06, .07), seg=36, rings=22)
raw_cloth('Cloth_LongPad_Hood', '#5c6f8f', bm)

inflate_layers(4, 99)

OB = bpy.data.objects
def bag(name, surf, color='#a1887f'):
    # 오른쪽 어깨 → 앞 대각선 → 왼쪽 엉덩이 크로스백. 끈은 surf(입은 옷) 바깥면을 따라감
    bv = bvh_of([body] + [OB[n] for n in surf])
    bm = bmesh.new(); pts = []
    for i in range(15):  # 앞: 위에서 아래로
        u = i / 14
        x, z = -.1 + .24 * u, .965 - .35 * u
        h = bv.ray_cast(Vector((x, -1, z)), Vector((0, 1, 0)))
        if h[0] is not None:
            pts.append(h[0] + h[1] * .008)
    back = []
    for i in range(15):  # 뒤
        u = i / 14
        x, z = -.1 + .24 * u, .965 - .35 * u
        h = bv.ray_cast(Vector((x, 1, z)), Vector((0, -1, 0)))
        if h[0] is not None:
            back.append(h[0] + h[1] * .008)
    top = bv.ray_cast(Vector((-.1, 0, 2)), Vector((0, 0, -1)))
    path = list(reversed(back)) + ([top[0] + top[1] * .008] if top[0] is not None else []) + pts
    for a, b_ in zip(path, path[1:]):
        cap(bm, a, b_, .008, .008, seg=8)
    end = pts[-1]
    nrm = bv.ray_cast(Vector((end.x, -1, end.z)), Vector((0, 1, 0)))[1]
    ell(bm, end + nrm * .03 + Vector((0, 0, -.02)), (.065, .028, .055))
    ell(bm, end + nrm * .06 + Vector((0, 0, .005)), (.066, .006, .03))
    return cloth(name, color, bm, .7, voxel=.004, smooth=2, target=2500, no=ARMS)
bag('Cloth_Bag', ['Cloth_Long', 'Cloth_Blouse', 'Cloth_Bib', 'Cloth_Pants', 'Cloth_Turtle'])
for o in ('Jacket', 'Coat', 'ShortPad', 'LongPad', 'Raincoat', 'Vest'):
    bag('Cloth_Bag_' + o, ['Cloth_' + o, 'Cloth_Pants'] + (['Cloth_LongPad_Fur'] if o == 'LongPad' else []) + (['Cloth_Coat_Lapel', 'Cloth_Trench_Belt'] if o == 'Coat' else []))

BODY_PARTS = split_body()
GARMENTS = [o for o in bpy.data.objects if o.name in LAYER]
dg = bpy.context.evaluated_depsgraph_get()
WM = {o.name: world_mesh(o, dg) for o in BODY_PARTS + GARMENTS}
BVH = {n: BVHTree.FromPolygons(vs, ps) for n, (vs, ns, ps) in WM.items() if n in LAYER}
BB = {n: bbox(WM[n][0], .3) for n in LAYER}

def covered_frac(lname, oname, reach=.25):
    vs, ns, _ = WM[lname]
    hit = 0
    for v, n in zip(vs, ns):
        if inside(v, BB[oname]) and BVH[oname].ray_cast(v + n * 1e-4, n, reach)[0] is not None:
            hit += 1
    return hit / max(1, len(vs))

BVH['Cloth_Sneakers'] = bvh_of([bpy.data.objects['Cloth_Sneakers'], bpy.data.objects['Cloth_Sneakers_Sole']])
for g in GARMENTS:
    hides = [b.name for b in BODY_PARTS if covered_frac(b.name, g.name) >= .97]
    hides += [h.name for h in GARMENTS if LAYER[h.name] < LAYER[g.name] and compat(h.name, g.name) and covered_frac(h.name, g.name, .3) >= .985]
    if g.name in ('Cloth_Raincoat', 'Cloth_LongPad', 'Cloth_Coat'):  # 무릎까지 오는 겉옷 안의 치마는 숨김
        hides += ['Cloth_Skirt', 'Cloth_Skirt_Waist']
    if g.name in ('Cloth_Jacket', 'Cloth_Raincoat', 'Cloth_LongPad', 'Cloth_Coat', 'Cloth_ShortPad'):  # 겉옷 안의 반팔·긴팔은 숨김 (소매 끝이 비치지 않게)
        hides = [h for h in hides if h not in ('Body_Collar', 'Body_Neck', 'Cloth_Turtle')]  # 목은 깃 사이로 보임
        hides += ['Cloth_Tee', 'Cloth_Long', 'Cloth_Tank', 'Cloth_Blouse', 'Cloth_Blouse_Collar', 'Cloth_Tee_Collar', 'Cloth_Long_Collar', 'Cloth_Shirt_Collar', 'Cloth_Shirt_Btn', 'Cloth_Bib', 'Cloth_Vest']
    if g.name in SLV and g.name not in ('Cloth_Vest', 'Cloth_Tank'):  # 소매가 덮는 팔
        arm = ['upperarmA'] + (['upperarmB', 'lowerarmA'] if g.name not in ('Cloth_Tee', 'Cloth_Blouse', 'Cloth_Dress') else [])
        hides += [f'Body_{a}_{sd}' for a in arm for sd in 'LR']
        if len(arm) > 1:
            hides.append('Body_Shoulder')
        if g.name in ('Cloth_Tee', 'Cloth_Long', 'Cloth_Blouse', 'Cloth_Dress'):
            hides.append('Body_Collar')  # 어깨 윗부분 살이 옷 위로 비치지 않게 (목은 Body_Neck 이 남음)
        hides.append('Body_Chest')  # 팔을 들 때 겨드랑이로 살이 비치지 않게
        hides = [h for h in hides if not h.startswith('Body_lowerarmB')]  # 손목은 남김 (소매 안으로 잘린 끝이 보이지 않게)
    hides = [h for h in hides if h != 'Body_Neck']  # 목은 어떤 옷을 입어도 숨기지 않음
    g['hides'] = ','.join(sorted(set(hides)))
    print('HIDES', g.name, hides)

# ---------------------------------------------------------------- animation
FPS = 24
scene.render.fps = FPS
rig.animation_data_create()
for pb in rig.pose.bones:
    pb.rotation_mode = 'QUATERNION'
ML = {b.name: b.matrix_local.to_3x3() for b in rig.data.bones}

def E(x=0, y=0, z=0):
    return Euler((x, y, z), 'XYZ').to_matrix()

def apply_pose(pose):
    for pb in rig.pose.bones:
        R = pose.get(pb.name)
        M = ML[pb.name]
        pb.rotation_quaternion = (M.inverted() @ R @ M).to_quaternion() if R is not None else (1, 0, 0, 0)
        pb.location = (0, 0, 0)
    loc = pose.get('_loc')
    if loc:
        rig.pose.bones['root'].location = ML['root'].inverted() @ Vector(loc)

def make_action(name, frames, fn, step=1):
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    rig.animation_data.action = act
    for f in list(range(0, frames, step)) + [frames]:
        apply_pose(fn(f / frames, f))
        for pb in rig.pose.bones:
            pb.keyframe_insert('rotation_quaternion', frame=f)
            if pb.name == 'root':
                pb.keyframe_insert('location', frame=f)
    tr = rig.animation_data.nla_tracks.new()
    tr.name = name
    tr.strips.new(name, 0, act)
    tr.mute = True
    rig.animation_data.action = None

TAU = 2 * math.pi
sm = lambda x: x * x * (3 - 2 * x)

def idle(p, f):
    s = math.sin(TAU * p)
    return {'spine': E(.015 * s), 'chest': E(0, .02 * math.sin(TAU * p + 1)), 'head': E(0, .05 * math.sin(TAU * p + .5)),
            'upperarm.L': E(.04 * s, -.03), 'upperarm.R': E(-.04 * s, .03), '_loc': (0, 0, .004 * s)}

def wave(p, f):
    a = sm(min(1, p / .18)) * sm(min(1, (1 - p) / .18))
    w = math.sin(TAU * 3 * p)
    # 위팔은 옆으로(어깨 높이 조금 아래), 아래팔을 세워 흔듦: 겨드랑이가 덜 벌어져 옷·피부가 늘어나지 않음
    # 팔을 옆으로 벌리지 않음: 위팔은 몸 앞쪽으로 살짝, 아래팔만 세워 손을 흔듦 (겨드랑이가 벌어지지 않아 옷이 늘어나지 않게)
    return {'upperarm.R': E(-.35 * a, .12 * a), 'lowerarm.R': E(0, .3 * w * a) @ E(-1.75 * a), 'hand.R': E(0, .25 * w * a),
            'upperarm.L': E(0, -.05), 'head': E(-.05 * a, -.14 * a), 'chest': E(0, .05 * a), '_loc': (0, 0, .006 * abs(w) * a)}

def happy(p, f):
    env = math.sin(math.pi * p)
    hop = max(0, math.sin(TAU * 2 * p))
    # 팔은 벌리지 않고 몸 앞에서 손을 모아 들썩 (옷이 늘어나지 않게)
    return {'upperarm.L': E(-.35 * env, -.08 * env), 'upperarm.R': E(-.35 * env, .08 * env),
            'lowerarm.L': E(-1.1 * env), 'lowerarm.R': E(-1.1 * env),
            'head': E(-.15 * env, .12 * math.sin(TAU * 2 * p)), 'thigh.L': E(-.15 * (1 - hop) * env), 'thigh.R': E(-.15 * (1 - hop) * env),
            'shin.L': E(.3 * (1 - hop) * env), 'shin.R': E(.3 * (1 - hop) * env), '_loc': (0, 0, .07 * hop)}

def walk(p, f):
    s, c = math.sin(TAU * p), math.cos(TAU * p)
    return {'thigh.L': E(-.42 * s), 'thigh.R': E(.42 * s), 'shin.L': E(.55 * max(0, -c) + .08), 'shin.R': E(.55 * max(0, c) + .08),
            'foot.L': E(.15 * s), 'foot.R': E(-.15 * s),
            'upperarm.L': E(.38 * s, -.05), 'upperarm.R': E(-.38 * s, .05), 'lowerarm.L': E(-.3), 'lowerarm.R': E(-.3),
            'hips': E(0, 0, .07 * s), 'chest': E(.03, 0, -.08 * s), 'head': E(0, 0, .04 * s), '_loc': (0, 0, .012 * abs(math.cos(TAU * p)))}

def shiver(p, f):
    j = 1 if f % 2 else -1
    return {'upperarm.L': E(-.75, -.12), 'upperarm.R': E(-.62, .12), 'lowerarm.L': E(-.25, 1.55), 'lowerarm.R': E(-.15, -1.55),
            'neck': E(.12), 'head': E(.1, .03 * j), 'chest': E(.06, 0, .03 * j), 'thigh.L': E(0, .06), 'thigh.R': E(0, -.06),
            '_loc': (.0045 * j, 0, -.006)}

def hot(p, f):
    fan = math.sin(TAU * 2 * p)
    return {'upperarm.R': E(-.55, .12), 'lowerarm.R': E(0, .4 * fan) @ E(-1.8), 'hand.R': E(0, .3 * fan),
            'upperarm.L': E(0, -.12), 'spine': E(.07), 'head': E(-.12, .05 * math.sin(TAU * p)), '_loc': (0, 0, -.004)}

PARENT = {b.name: b.parent.name if b.parent else None for b in rig.data.bones}

def fk(pose, name):
    """자세에서 뼈의 전체 회전과 시작점"""
    if name is None:
        return Matrix.Identity(3), Vector(), Vector()
    G, pos, rest = fk(pose, PARENT[name])
    h = SEG[name][0] if name in SEG else Vector()
    p = pos + G @ (h - rest)
    return G @ pose.get(name, Matrix.Identity(3)), p, h

def reach(pose, sd, target, pole, ref='head'):
    """손바닥이 target(ref 뼈에 붙은 쉬는 자세 좌표)에 닿도록 팔꿈치를 pole 쪽으로 굽힘"""
    Gh, hp, hr = fk(pose, ref)
    tg = hp + Gh @ (Vector(target) - hr)
    Gc, sp, _ = fk({k: v for k, v in pose.items() if k != 'upperarm.' + sd}, 'upperarm.' + sd)
    a, b = SEG['upperarm.' + sd]
    c = (SEG['hand.' + sd][0] + SEG['hand.' + sd][1]) / 2
    e0 = SEG['lowerarm.' + sd][0]
    u0, l0 = e0 - a, c - e0
    L1, L2 = u0.length, l0.length
    d = tg - sp
    D = min(d.length, (L1 + L2) * .995)
    if d.length > D + 1e-4:
        print('REACH', sd, 'short by', round(d.length - D, 3))
    x = d.normalized()
    y = (Vector(pole) - x * Vector(pole).dot(x)).normalized()
    ca = max(-1, min(1, (L1 * L1 + D * D - L2 * L2) / (2 * L1 * D)))
    el = x * (L1 * ca) + y * (L1 * math.sqrt(1 - ca * ca))
    Gu = (Gc @ u0).rotation_difference(el).to_matrix() @ Gc
    Gl = (Gu @ l0).rotation_difference(x * D - el).to_matrix() @ Gu
    pose['upperarm.' + sd] = Gc.inverted() @ Gu
    pose['lowerarm.' + sd] = Gu.inverted() @ Gl
    return pose

UMB_HAND = (-.345, -.25, .87)  # 우산 쥔 손 위치. js/scene.js 의 UHAND 와 같게
def umbrella(p, f):
    """오른손을 가슴 앞 옆에 고정. 걷기·기침 등 다른 동작에서도 페이지가 오른팔만 이 자세로 고정한다"""
    s = math.sin(TAU * p)
    ps = {'upperarm.L': E(.04 * s, -.03), 'spine': E(.015 * s), 'head': E(0, .04 * math.sin(TAU * p + .5)), '_loc': (0, 0, .004 * s)}
    return reach(ps, 'R', UMB_HAND, (-.5, .1, -1), 'chest')

# 사진 포즈: 천천히 숨쉬듯 움직임. 주인공은 왼손 (오른손은 우산을 들 수 있음)
def pose_fn(head, arms, chest=(0, 0, 0), legs=None):
    def fn(p, f):
        s = math.sin(TAU * p)
        ps = {'spine': E(.012 * s), 'chest': E(*chest), 'head': E(head[0] + .012 * s, head[1] + .03 * s, head[2]), '_loc': (0, 0, .004 * s)}
        ps.update(legs or {})
        for sd, tg, pole, ref in arms:
            tg = (tg[0], tg[1], tg[2] + .004 * s)
            reach(ps, sd, tg, pole, ref)
        return ps
    return fn
HIP = lambda sx: ('L' if sx > 0 else 'R', (sx * .232, -.055, .735), (sx, .35, .05), 'spine')
POSES_ = {
    'PoseV': pose_fn((.02, .16, 0), [('L', (.335, -.2, 1.14), (.7, .1, -1), 'chest'), HIP(-1)], (0, .03, 0)),
    'PoseHip': pose_fn((-.04, -.1, 0), [HIP(1), HIP(-1)], (-.03, 0, 0), {'thigh.L': E(0, -.07), 'thigh.R': E(0, .07)}),
    'PoseHeart': pose_fn((.03, .13, 0), [('L', (.075, -.285, .93), (.8, .1, -.7), 'chest'), ('R', (-.075, -.285, .93), (-.8, .1, -.7), 'chest')]),
    'PoseCheek': pose_fn((.04, -.12, 0), [('L', (.125, -.195, 1.085), (.6, -.2, -1), 'head'), ('R', (-.125, -.195, 1.085), (-.6, -.2, -1), 'head')]),
    'PoseCheer': pose_fn((-.08, .08, 0), [('L', (.37, -.09, 1.24), (1, -.1, -.35), 'chest'), ('R', (-.37, -.09, 1.24), (-1, -.1, -.35), 'chest')], (-.03, 0, 0)),
    'PoseThink': pose_fn((.03, .17, .1), [('L', (.055, -.235, 1.04), (.5, -.1, -1), 'head'), ('R', (.06, -.235, .83), (-.8, -.2, -.6), 'chest')]),
}

# 집에서 고르는 표정의 자세
def sad(p, f):
    s = math.sin(TAU * p)
    return {'spine': E(.06 + .01 * s), 'chest': E(.08), 'neck': E(.1), 'head': E(.1 + .015 * s, .05 * s), 'upperarm.L': E(-.12, .03), 'upperarm.R': E(-.12, -.03), '_loc': (0, 0, -.004 + .003 * s)}
def cry(p, f):
    k = abs(math.sin(TAU * 3 * p)) * (.35 + .65 * (p < .7))  # 흑흑 들썩임
    ps = {'spine': E(.05), 'chest': E(.05 - .05 * k), 'neck': E(.05), 'head': E(.02 - .06 * k, .06 * math.sin(TAU * p)), '_loc': (0, 0, .007 * k)}
    for sd, sx in (('L', 1), ('R', -1)):
        reach(ps, sd, (sx * .07, -.235, .9 + .01 * k), (sx * .8, .1, -.7), 'chest')
    return ps
def angry(p, f):
    s = math.sin(TAU * p)
    st = max(0, math.sin(TAU * 2 * p)) * (p < .5)  # 발 구르기
    ps = {'spine': E(.04), 'chest': E(.03, .05 * s), 'neck': E(.03), 'head': E(.06, .09 * math.sin(TAU * 2 * p)), 'thigh.R': E(-.4 * st, .04), 'shin.R': E(.6 * st), 'thigh.L': E(0, -.05)}
    for sx in (1, -1):
        reach(ps, *HIP(sx))
    return ps
def shock(p, f):
    s = math.sin(TAU * p)
    j = .004 * math.sin(TAU * 12 * p)
    ps = {'spine': E(-.05), 'chest': E(-.05), 'head': E(-.03 + .01 * s, j * 3), '_loc': (j, 0, 0)}
    for sd, sx in (('L', 1), ('R', -1)):
        reach(ps, sd, (sx * .192, -.135, 1.135), (sx * .8, -.25, -.8))
    return ps

COUGHS = (.1, .26, .42)  # 한 동작(2.5초) 안에서 콜록 하는 때. js/scene.js 의 COUGH 와 같게
def cough(p, f):
    """왼손 주먹으로 입을 가리고 콜록콜록 세 번, 사이에는 덜덜"""
    k = sum(max(0, 1 - abs(p - c - .03) / .07) for c in COUGHS)
    k = sm(min(1, k))
    j = (1 if f % 2 else -1) * (1 - k)
    ps = {'spine': E(.05 + .07 * k), 'chest': E(.06 + .1 * k, 0, .015 * j), 'neck': E(.08 + .05 * k), 'head': E(.05 + .13 * k, .015 * j),
          'thigh.L': E(0, .05), 'thigh.R': E(0, -.05), '_loc': (.003 * j, 0, -.006 - .008 * k)}
    ps.update({'upperarm.R': E(-.62, .12), 'lowerarm.R': E(-.15, -1.45)})
    return reach(ps, 'L', (.035, -.262, 1.135), (.75, -.2, -.8))

def headache(p, f):
    """두 손으로 관자놀이를 감싸고 고개를 숙인 채 천천히 흔듦"""
    s = math.sin(TAU * p)
    th = math.sin(TAU * 4 * p)
    ps = {'spine': E(.06, .02 * s), 'chest': E(.07, .03 * s), 'neck': E(.08), 'head': E(.13 + .015 * th, .1 * s, .05 * s), '_loc': (0, 0, -.008)}
    reach(ps, 'R', (-.205, -.13, 1.232), (-.8, -.45, -.4))
    return reach(ps, 'L', (.205, -.13, 1.232), (.8, -.45, -.4))

make_action('Cough', 60, cough, 1)
make_action('Headache', 72, headache, 2)
make_action('Sad', 72, sad, 6)
make_action('Cry', 72, cry, 2)
make_action('Angry', 60, angry, 2)
make_action('Shock', 48, shock, 1)
for n_, f_ in POSES_.items():
    make_action(n_, 72, f_, 6)
make_action('Idle', 48, idle, 2)
make_action('Wave', 48, wave, 2)
make_action('Happy', 36, happy, 2)
make_action('Walk', 24, walk, 2)
make_action('Shiver', 24, shiver, 1)
make_action('Hot', 36, hot, 2)
make_action('Umbrella', 48, umbrella, 2)
apply_pose({})

for o in bpy.data.objects:
    if o.name.startswith(('Hair_', 'Tie_', 'Cloth_Cap', 'Cloth_Bucket', 'Cloth_Beanie', 'Cloth_Earmuff', 'Cloth_Raincoat_Hood')) and o.type == 'MESH':
        print('TOPZ', o.name, round(max(v.co.z for v in o.data.vertices), 3))

# ---------------------------------------------------------------- export
os.makedirs(os.path.dirname(os.path.abspath(OUT)), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_animations=True, export_animation_mode='ACTIONS',
                          export_yup=True, export_skins=True, export_morph=False, export_apply=False, export_extras=True)
print('EXPORTED', OUT, os.path.getsize(OUT))

# ---------------------------------------------------------------- previews
if PREV:
    os.makedirs(PREV, exist_ok=True)
    camd = bpy.data.cameras.new('Cam')
    cam = link(bpy.data.objects.new('Cam', camd))
    cam.location = (1.0, -3.3, 1.05)
    cam.rotation_euler = (Vector((0, 0, .78)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    camd.lens = 60
    scene.camera = cam
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.display.shading.light = 'STUDIO'
    scene.display.shading.color_type = 'MATERIAL'
    scene.display.shading.show_shadows = True
    scene.render.resolution_x, scene.render.resolution_y = 520, 640
    allc = [o for o in bpy.data.objects if o.type == 'MESH']
    sets = {'tee': ['Hair_Cap', 'Hair_Bangs', 'Hair_Long', 'Cloth_Tee', 'Cloth_Shorts', 'Cloth_Sneakers', 'Cloth_Sneakers_Sole', 'Mouth_Smile', 'Eyes', 'Eye_Shine'],
            'winter': ['Hair_Long', 'Cloth_Mask', 'Cloth_Long', 'Cloth_Turtle', 'Cloth_LongPad', 'Cloth_Pants', 'Cloth_Boots', 'Cloth_Beanie', 'Cloth_Beanie_Pom', 'Cloth_Scarf_Out', 'Mouth_O', 'Eyes', 'Eye_Shine'],
            'rain': ['Hair_Cap', 'Hair_Bob', 'Cloth_Tee', 'Cloth_Raincoat', 'Cloth_Scarf_Out', 'Cloth_Raincoat_Hood', 'Cloth_Pants', 'Cloth_Boots', 'Mouth_Smile', 'Eyes', 'Eye_Shine'],
            'skirt': ['Hair_Cap', 'Hair_Bangs', 'Hair_Short', 'Cloth_Long', 'Cloth_Jacket', 'Cloth_Skirt', 'Cloth_Sneakers', 'Cloth_Sneakers_Sole', 'Mouth_Open', 'Eyes_Happy']}
    always = {'Head', 'Cheeks'} | {o.name for o in BODY_PARTS}
    shots = [('tee', None, 0), ('winter', 'Shiver', 3), ('rain', 'Umbrella', 0), ('skirt', 'Wave', 18), ('tee', 'Walk', 6), ('skirt', 'Hot', 9)]
    for i, (k, act, fr) in enumerate(shots):
        for o in allc:
            o.hide_render = not (o.name in always or o.name in sets[k])
        for tr in rig.animation_data.nla_tracks:
            tr.mute = tr.name != act
        scene.frame_set(fr)
        scene.render.filepath = os.path.join(PREV, f'prev_{i}_{k}_{act or "rest"}.png')
        bpy.ops.render.render(write_still=True)
    print('PREVIEWS', PREV)

# ---------------------------------------------------------------- 뚫림 검사 (CHECK=1 일 때)
# 옷 조합 × 동작 자세마다, 보이는 안쪽 것(몸 부위·안쪽 옷)의 정점이 바깥 옷 겉면 밖으로 나온 개수를 센다.
def visible_set(names):
    hid = set()
    for n in names:
        ob = bpy.data.objects.get(n)
        if ob and ob.get('hides'):
            hid |= set(ob['hides'].split(','))
    return [o.name for o in BODY_PARTS if o.name not in hid] + [n for n in names if n not in hid]

def poke_count(lname, oname, W, B, BBX, BODYB):
    vs, ns, _ = W[lname]
    c = 0
    for v, n in zip(vs, ns):
        if not inside(v, BBX[oname]):
            continue
        if not lname.startswith('Body'):
            loc = BODYB.find_nearest(v)[0]
            if loc is not None and (v - loc).dot(n) <= 0:
                continue
            if BODYB.ray_cast(v + n * 1e-4, n, .07)[0] is not None:  # 옷의 안쪽 면 (몸을 향함)
                continue
        h = B[oname].ray_cast(v + n * 1e-4, -n, .03)
        if h[0] is not None and h[1].dot(-n) < 0 and B[oname].ray_cast(v + n * 1e-4, n, .3)[0] is None:
            c += 1
    return c

if os.environ.get('CHECK'):
    TOPS = [['Cloth_Tee'], ['Cloth_Long'], ['Cloth_Long', 'Cloth_Turtle']]
    OUTS = [[], ['Cloth_Jacket'], ['Cloth_Raincoat'], ['Cloth_Raincoat', 'Cloth_Raincoat_Hood'], ['Cloth_LongPad']]
    BOTS = [['Cloth_Pants'], ['Cloth_Shorts'], ['Cloth_Skirt']]
    SHOES = [['Cloth_Sneakers', 'Cloth_Sneakers_Sole'], ['Cloth_Boots']]
    NECK = [[], ['Cloth_Scarf']]
    combos = []
    for a in TOPS:
        for o in OUTS:
            for b in BOTS:
                for sh in SHOES:
                    for nk in NECK:
                        nk2 = nk
                        if nk and o:
                            nk2 = ['Cloth_Scarf_Out']
                        names = a + o + b + sh + nk2
                        if 'Cloth_Scarf_Out' in names and 'Cloth_LongPad_Fur' in names:
                            names.remove('Cloth_LongPad_Fur')
                        combos.append(names)
    POSES = [(None, 0), ('Idle', 12), ('Wave', 18), ('Happy', 10), ('Walk', 6), ('Walk', 18), ('Shiver', 3), ('Hot', 9), ('Umbrella', 0)]
    allg = {}
    for act, fr in POSES:
        for tr in rig.animation_data.nla_tracks:
            tr.mute = tr.name != act
        rig.animation_data.action = None
        if act is None:
            apply_pose({})
        scene.frame_set(fr)
        dg = bpy.context.evaluated_depsgraph_get()
        W = {o.name: world_mesh(o, dg) for o in BODY_PARTS + GARMENTS}
        B = {n: BVHTree.FromPolygons(W[n][0], W[n][2]) for n in LAYER}
        BBX = {n: bbox(W[n][0], .03) for n in LAYER}
        bvs, bps = [], []
        for o in BODY_PARTS:
            k0 = len(bvs); bvs += W[o.name][0]; bps += [tuple(i + k0 for i in p) for p in W[o.name][2]]
        BODYB = BVHTree.FromPolygons(bvs, bps)
        cache = {}
        for names in combos:
            vis = visible_set(names)
            for l in vis:
                for o in names:
                    if o not in vis or LAYER.get(o, 0) <= LAYER.get(l, 0):
                        continue
                    k = (l, o)
                    if k not in cache:
                        cache[k] = poke_count(l, o, W, B, BBX, BODYB)
                    if cache[k] >= 3:
                        key = (l, o)
                        allg.setdefault(key, {})[f'{act}:{fr}'] = cache[k]
    print('POKES (안쪽, 바깥 옷) -> {자세: 정점 수}')
    for (l, o), d in sorted(allg.items(), key=lambda kv: -max(kv[1].values())):
        print('POKE', l, '>', o, d)
    print('POKE_TOTAL', len(allg))
