"""오늘 뭐 입지 - Blender 캐릭터 생성 스크립트.

실행:  blender -b --python build_character.py -- <출력.glb> [미리보기폴더]
몸·얼굴·머리·대표 옷과 뼈대, 동작(Idle, Wave, Happy, Walk, Shiver, Hot, Umbrella)을 만들어 GLB 로 내보낸다.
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

def classify(p, allow_head=False):
    best = None
    for n in SEG:
        if n == 'root' or (n == 'head' and not allow_head):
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
    ell(bm, a, (r1, r1, r1))
    ell(bm, b, (r2, r2, r2))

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
for sx in (1, -1):
    cap(bm, (sx * .17, 0, .965), (sx * .24, 0, .775), .056, .048)
    cap(bm, (sx * .24, 0, .775), (sx * .278, 0, .595), .048, .042)
    ell(bm, (sx * .285, -.005, .55), (.042, .036, .055))
    ell(bm, (sx * .267, -.03, .575), (.017, .017, .026))
    # 다리: 허벅지가 불룩하지 않은 곧은 기둥 (바깥선이 몸통 옆선과 이어짐)
    cap(bm, (sx * .09, 0, .62), (sx * .09, 0, .31), .064, .06)
    cap(bm, (sx * .09, 0, .31), (sx * .09, 0, .085), .06, .052)
    ell(bm, (sx * .09, -.035, .045), (.052, .095, .045))
body = mkobj('Body', bm, SKIN)
remesh(body, .006, 10, .6)
SRC = body.data.copy()  # 고해상도 몸 (옷 껍데기 원본)
INFO = [classify(v.co) for v in SRC.vertices]
decimate(body, 6500)
smooth_shade(body)
skin(body)
# 옷은 가장 가까운 몸 정점의 뼈 가중치를 따라가게 (몸과 똑같이 움직여서 뚫고 나오지 않게)
BW = [auto_weights(v.co) for v in body.data.vertices]
BKD = KDTree(len(body.data.vertices))
for i, v in enumerate(body.data.vertices):
    BKD.insert(v.co, i)
BKD.balance()

def arm_weights(co):
    # 소매 전용: 팔뼈만 따르고, 어깨 위쪽만 가슴과 살짝 섞음 (소매 안쪽이 몸통에 붙잡혀 늘어나지 않게)
    sd = 'L' if co.x > 0 else 'R'
    ws = auto_weights(co, no=('hips', 'spine', 'chest', 'neck', 'thigh', 'shin', 'foot'))
    _, t = seg_info(co, 'upperarm.' + sd)
    c = .45 * max(0.0, 1 - t / .3) ** 2
    if c > 0:
        ws = {n: w * (1 - c) for n, w in ws.items()}
        ws['chest'] = ws.get('chest', 0) + c
    return ws

def garment_weights(co, hem=False, no=()):
    if no == LEGS:  # 소매 조각
        return arm_weights(co)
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

# ---------------------------------------------------------------- hair (rigid)
HAIR = '#3b2a20'

def head_cap(bm, r, front, back, scale=(1, .98, .96)):
    """머리 중심 기준 구 껍데기. 앞쪽 경계 높이 front, 뒤쪽 back (중심 기준 z)."""
    ell(bm, HC, (r * scale[0], r * scale[1], r * scale[2]), seg=48, rings=32)
    thr = lambda y: (front + back) / 2 + (back - front) / 2 * (y / r)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if (v.co.z - HC.z) < thr(v.co.y)], context='VERTS')

def hair_obj(name, build, target=2400):
    """머리 조각: Hair_Cap(정수리), Hair_Bangs(앞머리)는 모자를 쓰면 숨기고, 스타일 조각은 남긴다."""
    bm = bmesh.new()
    bm = build(bm) or bm
    ob = mkobj(name, bm, HAIR, .6)
    remesh(ob, .005, 6, .5)
    decimate(ob, target)
    smooth_shade(ob)
    bone_parent(ob)
    return ob

def cap_hair(bm):
    # 앞은 이마 위(.07), 옆·뒤는 귀 아래(-.13)까지 덮어 옆에서 봐도 머리카락이 있게
    ell(bm, HC, (.214, .21, .205), seg=48, rings=32)
    thr = lambda y: -.13 + .2 * max(0.0, min(1.0, (-y - .06) / .1))
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if (v.co.z - HC.z) < thr(v.co.y)], context='VERTS')
    return solid_bm(bm, .024, 1.0)

def bangs(bm):
    for x in (-.085, 0, .085):
        ell(bm, (x, -.18, 1.305), (.062, .032, .036))

def long_hair(bm):
    ell(bm, (0, .09, 1.1), (.19, .085, .2))
    for sx in (1, -1):
        cap(bm, (sx * .178, -.03, 1.21), (sx * .168, -.01, 1.03), .04, .034)

def bob_hair(bm):
    for sx in (1, -1):
        ell(bm, (sx * .17, 0, 1.17), (.065, .13, .12))
    ell(bm, (0, .08, 1.16), (.195, .11, .13))

hair_obj('Hair_Cap', cap_hair, 2600)
hair_obj('Hair_Bangs', bangs, 900)
hair_obj('Hair_Long', long_hair)
hair_obj('Hair_Bob', bob_hair)
hair_obj('Hair_Short', lambda bm: ell(bm, (.03, -.05, 1.452), (.05, .04, .03)), 500)

# ---------------------------------------------------------------- clothes
def shell_bm(pred, off, thick=.016):
    bm = bmesh.new()
    bm.from_mesh(SRC)
    bm.normal_update()
    bm.verts.ensure_lookup_table()
    keep = [pred(v.co, *INFO[v.index]) for v in bm.verts]
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not all(keep[v.index] for v in f.verts)], context='FACES_ONLY')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    for v in bm.verts:
        v.co += v.normal * off
    return solid_bm(bm, thick, -1.0)

TORSO = ('hips', 'spine', 'chest')

def cloth_parts(name, color, parts, rough=.8, voxel=.011, smooth=10, target=6000, disp=None):
    """parts: [(bm, hem, no)] 따로 리메시한 뒤 한 오브젝트로 합친다 (팔과 몸판이 붙지 않게)."""
    obs = []
    for i, (pbm, hem, no) in enumerate(parts):
        ob = mkobj(f'{name}_p{i}', pbm, color, rough)
        remesh(ob, voxel, smooth, .65)
        if disp:
            displace(ob, disp)
            s2 = ob.modifiers.new('s2', 'SMOOTH'); s2.factor = .5; s2.iterations = 3
            apply_mods(ob)
        decimate(ob, target // len(parts))
        obs.append((ob, hem, no))
    out = bmesh.new()
    ws = []
    for ob, hem, no in obs:
        out.from_mesh(ob.data)
        ws += [garment_weights(v.co, hem, no) for v in ob.data.vertices]
    me = bpy.data.meshes.new(name)
    out.to_mesh(me); out.free()
    me.validate()
    me.materials.append(obs[0][0].data.materials[0])
    for ob, _, _ in obs:
        m = ob.data; bpy.data.objects.remove(ob); bpy.data.meshes.remove(m)
    ob = link(bpy.data.objects.new(name, me))
    smooth_shade(ob)
    for n in SEG:
        if n != 'root':
            ob.vertex_groups.new(name=n)
    for i, w in enumerate(ws):
        for n, x in w.items():
            ob.vertex_groups[n].add([i], x, 'REPLACE')
    ob.parent = rig
    mo = ob.modifiers.new('Armature', 'ARMATURE'); mo.object = rig
    return ob

SLEEVE = lambda tmax: (lambda p, b, t: base(b) == 'upperarm' or (base(b) == 'lowerarm' and t < tmax))

def cloth(name, color, bm, rough=.8, voxel=.011, smooth=10, target=4200, disp=None, hem=False, rigid=None, no=()):
    ob = mkobj(name, bm, color, rough)
    remesh(ob, voxel, smooth, .65)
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

# 반팔
cloth_parts('Cloth_Tee', '#ffffff', [
    (shell_bm(lambda p, b, t: base(b) in TORSO and p.z > .7 and not (p.z > .975 and p.x * p.x + p.y * p.y < .0085), .011, .011), False, ARMS + LEGS),
    (shell_bm(lambda p, b, t: base(b) == 'upperarm' and t < .5, .011, .011), False, LEGS)], voxel=.008)
# 긴팔 (긴팔티·셔츠·맨투맨·후드·니트 공용) + 터틀넥
cloth_parts('Cloth_Long', '#90caf9', [
    (shell_bm(lambda p, b, t: base(b) in TORSO and p.z > .7, .012, .011), False, ARMS + LEGS),
    (shell_bm(SLEEVE(.84), .012, .011), False, LEGS)], voxel=.008)
# 나시 (민소매: 팔 구멍을 넓게, 목은 둥글게 파임)
cloth('Cloth_Tank', '#ffffff', shell_bm(lambda p, b, t: base(b) in TORSO and p.z > .7 and not (p.z > .955 and p.x * p.x + p.y * p.y < .011) and not (abs(p.x) > .105 and p.z > .875), .011, .011), no=ARMS + LEGS)
# 블라우스 (봉긋한 퍼프 소매 + 목둘레 앞쪽 둥근 카라)
NECKHOLE = lambda p: p.z > .975 and p.x * p.x + p.y * p.y < .0085
cloth_parts('Cloth_Blouse', '#fff8e1', [
    (shell_bm(lambda p, b, t: base(b) in TORSO and p.z > .7 and not NECKHOLE(p), .011, .011), False, ARMS + LEGS),
    (shell_bm(lambda p, b, t: base(b) == 'upperarm' and t < .42, .03, .014), False, LEGS),
    (shell_bm(lambda p, b, t: base(b) in TORSO and p.z > .9 and p.y < .01 and p.x * p.x + p.y * p.y < .019 and not NECKHOLE(p), .024, .009), False, ARMS + LEGS)], voxel=.007)
bm = bmesh.new(); cap(bm, (0, 0, .95), (0, 0, 1.075), .067, .064)
cloth('Cloth_Turtle', '#ffe0b2', bm, 1.0, target=1200, no=ARMS + LEGS)
# 자켓
bm = shell_bm(lambda p, b, t: base(b) in TORSO and p.z > .6, .04, .022)
torus(bm, (0, .0, .99), .088, .022)
cloth_parts('Cloth_Jacket', '#6d4c41', [(bm, False, ARMS + LEGS), (shell_bm(SLEEVE(.9), .038, .02), False, LEGS)])

# 롱패딩
def puff(co):
    ph = ((co.z - .2) / .12) % 1
    return .012 * math.sin(math.pi * ph)
def puff_short(co):  # 숏패딩: 더 촘촘하고 빵빵한 누빔
    ph = ((co.z - .2) / .085) % 1
    return .015 * math.sin(math.pi * ph) ** .7
bm = bmesh.new()
ell(bm, (0, 0, .9), (.198, .162, .135))
ell(bm, (0, 0, .76), (.196, .165, .17))
ell(bm, (0, 0, .955), (.21, .135, .07))
frustum(bm, .7, .22, (.196, .165), (.238, .205))
ell(bm, (0, .115, 1.0), (.13, .07, .085))
cloth_parts('Cloth_LongPad', '#5c6f8f', [(bm, True, ARMS), (shell_bm(SLEEVE(.93), .045, .02), False, LEGS)], .5, voxel=.0125, disp=puff, target=12000)
bm = bmesh.new(); torus(bm, (0, .012, 1.0), .092, .036, mat=Matrix.Diagonal((1, .92, 1, 1)))
cloth('Cloth_LongPad_Fur', '#f3ece0', bm, 1.0, target=1500, no=ARMS + LEGS)

# 숏패딩 (엉덩이 길이, 빵빵한 누빔 + 높은 목 칼라)
bm = bmesh.new()
ell(bm, (0, 0, .9), (.202, .165, .135))
ell(bm, (0, 0, .74), (.2, .168, .17))
ell(bm, (0, 0, .6), (.19, .158, .06))
ell(bm, (0, 0, .955), (.214, .138, .07))
torus(bm, (0, .004, 1.0), .094, .042, mat=Matrix.Diagonal((1, .92, 1, 1)))
cloth_parts('Cloth_ShortPad', '#ffb74d', [(bm, False, ARMS + LEGS), (shell_bm(SLEEVE(.93), .05, .022), False, LEGS)], .45, voxel=.0125, disp=puff_short, target=11000)

# 코트 (코트·트렌치 공용 몸판: 무릎 길이, 매끈한 울)
bm = shell_bm(lambda p, b, t: base(b) in TORSO and p.z > .6, .03, .02)
frustum(bm, .68, .34, (.185, .15), (.228, .195))
cloth_parts('Cloth_Coat', '#455a64', [(bm, True, ARMS), (shell_bm(SLEEVE(.93), .034, .018), False, LEGS)], .9, target=6000)

# 레인코트 + 모자
bm = shell_bm(lambda p, b, t: base(b) in TORSO and p.z > .6, .035, .018)
frustum(bm, .68, .3, (.19, .155), (.27, .232))
cloth_parts('Cloth_Raincoat', '#ffd54f', [(bm, True, ARMS), (shell_bm(SLEEVE(.93), .035, .018), False, LEGS)], .3, target=5000)
bm = bmesh.new()
ell(bm, HC, (.236, .232, .232), seg=48, rings=32)
bmesh.ops.delete(bm, geom=[v for v in bm.verts if (v.co.z - HC.z) < -.17 or (v.co.y < -.08 and abs(v.co.x) < .165 and -.15 < v.co.z - HC.z < .115)], context='VERTS')
cloth('Cloth_Raincoat_Hood', '#ffd54f', solid_bm(bm, .018, 1.0), .3, target=2500, rigid='head')

# 바지 / 반바지 / 치마
cloth('Cloth_Pants', '#3f5f8f', shell_bm(lambda p, b, t: (base(b) in ('hips', 'spine') and p.z < .78) or base(b) == 'thigh' or (base(b) == 'shin' and t < .85), .018), no=ARMS)
cloth('Cloth_Shorts', '#7fa7d9', shell_bm(lambda p, b, t: (base(b) in ('hips', 'spine') and p.z < .78) or (base(b) == 'thigh' and t < .5), .016), no=ARMS)
# 레깅스 (다리에 딱 붙는 얇은 층)
cloth('Cloth_Leggings', '#37474f', shell_bm(lambda p, b, t: (base(b) in ('hips', 'spine') and p.z < .66) or base(b) == 'thigh' or (base(b) == 'shin' and t < .9), .009, .007), .7, voxel=.007, no=ARMS)
# 양말 (발목 위까지)
cloth('Cloth_Socks', '#ffffff', shell_bm(lambda p, b, t: (base(b) == 'shin' and t > .78) or base(b) == 'foot', .005, .006), .9, voxel=.006, target=2000, no=ARMS)
# 장갑
cloth('Cloth_Gloves', '#8d6e63', shell_bm(lambda p, b, t: base(b) == 'hand' or (base(b) == 'lowerarm' and t > .9), .01, .01), 1.0, voxel=.006, target=2000, no=LEGS)
# 조끼 (민소매 누빔 조끼, V넥)
def puff_vest(co):
    ph = ((co.z - .2) / .07) % 1
    return .008 * math.sin(math.pi * ph)
cloth('Cloth_Vest', '#5c6bc0', shell_bm(lambda p, b, t: base(b) in TORSO and p.z > .62 and not (abs(p.x) > .112 and p.z > .86) and not (p.z > .955 and p.x * p.x + p.y * p.y < .012) and not (p.y < 0 and p.z > .8 and abs(p.x) < .012 + (p.z - .8) * .55), .03, .016), .55, voxel=.009, disp=puff_vest, target=6000, no=ARMS + LEGS)

# 멜빵: 가슴판 + 어깨끈 (반바지와 같이 입어 멜빵바지)
cloth('Cloth_Bib', '#7fa7d9', shell_bm(lambda p, b, t: base(b) in TORSO and .72 < p.z and ((p.y < -.02 and p.z < .885 and abs(p.x) < .085) or (abs(abs(p.x) - .072) < .019 and p.z > .86) or (p.y > .02 and p.z < .8 and abs(p.x) < .07)), .028, .012), no=ARMS + LEGS)

def pleat(co):
    if co.z > .7:
        return 0
    return .008 * math.cos(14 * math.atan2(co.y, co.x)) * min(1, (.7 - co.z) / .08)
bm = shell_bm(lambda p, b, t: base(b) in ('hips', 'spine') and .6 < p.z < .78, .02)
frustum(bm, .74, .38, (.165, .138), (.27, .232))
cloth('Cloth_Skirt', '#f06292', bm, disp=pleat, hem=True, no=ARMS)

# 신발
bm = bmesh.new()
for sx in (1, -1):
    ell(bm, (sx * .09, -.042, .055), (.064, .112, .052))
    cap(bm, (sx * .09, 0, .05), (sx * .09, 0, .11), .06, .058)
cloth('Cloth_Sneakers', '#f5f5f5', bm, target=2500, no=ARMS)
bm = bmesh.new()
for sx in (1, -1):
    ell(bm, (sx * .09, -.042, .018), (.069, .12, .022))
cloth('Cloth_Sneakers_Sole', '#ffffff', bm, voxel=.005, target=1500, no=ARMS)
bm = bmesh.new()
for sx in (1, -1):
    ell(bm, (sx * .09, -.042, .052), (.066, .115, .056))
    cap(bm, (sx * .09, 0, .05), (sx * .09, 0, .27), .07, .072)
    torus(bm, (sx * .09, 0, .27), .072, .015)
cloth('Cloth_Boots', '#6d4c41', bm, .5, target=3000, no=ARMS)
# 샌들 (얇은 바닥 + 발등 끈 두 줄)
bm = bmesh.new()
for sx in (1, -1):
    ell(bm, (sx * .09, -.04, .009), (.062, .115, .011))
    for y, z in ((-.09, .012), (-.035, .012)):  # 발등을 감싸는 반원 끈
        torus(bm, (sx * .09, y, z), .05, .008, (0, math.pi), mat=Matrix.Rotation(math.pi / 2, 4, 'X') @ Matrix.Diagonal((1.0, 1.55, 1, 1)))
    torus(bm, (sx * .09, 0, .1), .055, .008)  # 발목 끈
cloth('Cloth_Sandals', '#a1887f', bm, .7, voxel=.004, smooth=3, target=2500, no=ARMS)
# 슬리퍼 (바닥 + 발등 덮개)
bm = bmesh.new()
for sx in (1, -1):
    ell(bm, (sx * .09, -.04, .012), (.064, .118, .014))
    ell(bm, (sx * .09, -.08, .04), (.062, .055, .042))
cloth('Cloth_Slippers', '#90caf9', bm, .9, voxel=.004, smooth=3, target=2500, no=ARMS)
# 구두 (낮고 매끈한 단화)
bm = bmesh.new()
for sx in (1, -1):
    ell(bm, (sx * .09, -.048, .045), (.061, .118, .042))
    ell(bm, (sx * .09, -.045, .012), (.063, .12, .013))
cloth('Cloth_Loafers', '#3e2723', bm, .25, voxel=.004, smooth=4, target=2500, no=ARMS)
# 어그 (짧고 통통한 털부츠 + 털 테두리)
bm = bmesh.new()
for sx in (1, -1):
    ell(bm, (sx * .09, -.04, .055), (.072, .12, .058))
    cap(bm, (sx * .09, 0, .05), (sx * .09, 0, .2), .08, .08)
cloth('Cloth_Ugg', '#c8a27a', bm, 1.0, target=3000, no=ARMS)
bm = bmesh.new()
for sx in (1, -1):
    torus(bm, (sx * .09, 0, .205), .08, .022)
cloth('Cloth_Ugg_Fur', '#f3ece0', bm, 1.0, voxel=.005, target=1500, no=ARMS)

# 털모자
bm = bmesh.new()
head_cap(bm, .222, .045, -.07, (1, 1, 1))
bm = solid_bm(bm, .022, 1.0)
torus(bm, HC + Vector((0, 0, .006)), .226, .024, seg=64, mat=Matrix.Rotation(-.25, 4, 'X'))
cloth('Cloth_Beanie', '#ef5350', bm, 1.0, target=3500, rigid='head')
bm = bmesh.new(); ell(bm, (0, .02, HC.z + .262), (.052, .052, .05))
cloth('Cloth_Beanie_Pom', '#ffffff', bm, 1.0, voxel=.004, target=1200, rigid='head')

# 캡모자 (둥근 머리 + 앞 챙)
bm = bmesh.new()
head_cap(bm, .228, .09, -.02, (1, 1, 1))
bm = solid_bm(bm, .016, 1.0)
ell(bm, (0, -.2, HC.z + .1), (.15, .13, .012), Matrix.Rotation(-.18, 4, 'X'))
ell(bm, (0, 0, HC.z + .226), (.02, .02, .012))
cloth('Cloth_Cap', '#ff8a65', bm, .8, voxel=.004, smooth=4, target=3500, rigid='head')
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
br = brim(.215, HC.z + .1, .33, HC.z + .045)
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
# 선글라스 (테 + 렌즈)
bm = bmesh.new()
for sx in (1, -1):
    torus(bm, (sx * .072, -.213, 1.238), .043, .007, mat=Matrix.Rotation(math.pi / 2, 4, 'X') @ Matrix.Diagonal((1, .82, 1, 1)))
    cap(bm, (sx * .115, -.205, 1.25), (sx * .2, -.08, 1.255), .006, .006)
cap(bm, (-.03, -.218, 1.248), (.03, -.218, 1.248), .006, .006)
cloth('Cloth_Sunglass', '#5d4037', bm, .4, voxel=.0025, smooth=2, target=2000, rigid='head')
bm = bmesh.new()
for sx in (1, -1):
    ell(bm, (sx * .072, -.212, 1.238), (.041, .006, .034))
cloth('Cloth_Sunglass_Lens', '#1c2330', bm, .15, voxel=.0025, smooth=2, target=1000, rigid='head')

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
ell(bm, (.06, -.118, .9), (.036, .018, .09))
cloth('Cloth_Scarf', '#e53935', bm, 1.0, target=2500, no=ARMS + LEGS)
# 패딩·코트 위에 두르는 목도리 (겉옷 깃 바깥으로 크게)
bm = bmesh.new()
torus(bm, (0, .005, 1.045), .122, .046, mat=Matrix.Diagonal((1, .92, 1, 1)))
ell(bm, (.075, -.19, .9), (.04, .02, .1))
cloth('Cloth_Scarf_Out', '#e53935', bm, 1.0, target=2800, no=ARMS + LEGS)

# ---------------------------------------------------------------- 가림 계산 + 몸 나누기
# 몸을 부위별로 나눠, 옷이 완전히 덮는 부위는 페이지에서 숨긴다 (몸이 옷 밖으로 튀어나오지 않게).
# 안쪽 옷이 바깥 옷에 완전히 덮이면 그 옷도 숨긴다 (예: 코트 안의 치마).
LAYER = {'Cloth_Sandals': 2, 'Cloth_Slippers': 2, 'Cloth_Loafers': 2, 'Cloth_Ugg': 3, 'Cloth_Leggings': 1.5, 'Cloth_Socks': 1.5, 'Cloth_Vest': 3.5, 'Cloth_Coat': 5, 'Cloth_ShortPad': 5, 'Cloth_Tee': 1, 'Cloth_Long': 1, 'Cloth_Tank': 1, 'Cloth_Blouse': 1, 'Cloth_Bib': 3, 'Cloth_Turtle': 1, 'Cloth_Pants': 2, 'Cloth_Shorts': 2, 'Cloth_Skirt': 3,
         'Cloth_Sneakers': 2, 'Cloth_Sneakers_Sole': 2, 'Cloth_Boots': 3, 'Cloth_Jacket': 4, 'Cloth_Raincoat': 5,
         'Cloth_LongPad': 5, 'Cloth_LongPad_Fur': 6, 'Cloth_Raincoat_Hood': 6, 'Cloth_Scarf': 6, 'Cloth_Scarf_Out': 7}

def region(p):
    b, t = classify(p)
    bb, sd = base(b), ('_' + b.split('.')[1]) if '.' in b else ''
    if bb == 'neck':
        return 'Body_Neck'
    if bb in TORSO:
        z = p.z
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
EXCL = [{'Cloth_Sneakers', 'Cloth_Sneakers_Sole', 'Cloth_Boots', 'Cloth_Sandals', 'Cloth_Slippers', 'Cloth_Loafers', 'Cloth_Ugg'}, {'Cloth_Pants', 'Cloth_Skirt', 'Cloth_Shorts'}, {'Cloth_Sneakers', 'Cloth_Boots'}, {'Cloth_Sneakers_Sole', 'Cloth_Boots'},
        {'Cloth_Tee', 'Cloth_Long', 'Cloth_Tank', 'Cloth_Blouse'}, {'Cloth_Jacket', 'Cloth_Raincoat', 'Cloth_LongPad', 'Cloth_Coat', 'Cloth_ShortPad'}, {'Cloth_Scarf', 'Cloth_Coat'}, {'Cloth_Scarf', 'Cloth_ShortPad'}, {'Cloth_Scarf', 'Cloth_Scarf_Out'},
        {'Cloth_Scarf', 'Cloth_Raincoat'}, {'Cloth_Scarf', 'Cloth_LongPad'}, {'Cloth_Scarf', 'Cloth_Jacket'}, {'Cloth_Scarf_Out', 'Cloth_LongPad_Fur'}]
ONLY_WITH = {'Cloth_Bib': 'Cloth_Shorts', 'Cloth_Turtle': 'Cloth_Long', 'Cloth_LongPad_Fur': 'Cloth_LongPad', 'Cloth_Raincoat_Hood': 'Cloth_Raincoat'}

def compat(a, b):
    if a == b or any(a in e and b in e for e in EXCL):
        return False
    for x, y in ((a, b), (b, a)):
        pa = ONLY_WITH.get(x)
        if pa and y != pa and not compat(pa, y):
            return False
    return True

def bvh_of(obs):
    vs, ps = [], []
    for ob in obs:
        mw, o = ob.matrix_world, len(vs)
        vs += [mw @ v.co for v in ob.data.vertices]
        ps += [tuple(i + o for i in p.vertices) for p in ob.data.polygons]
    return BVHTree.FromPolygons(vs, ps)

def inflate(O, inners, body_bvh, margin=.008):
    """바깥 옷 O 를, 같이 입을 수 있는 안쪽 옷과 몸보다 항상 바깥에 오도록 부분적으로 부풀린다."""
    me, mw = O.data, O.matrix_world
    n3, inv = mw.to_3x3(), mw.inverted()
    ib = [bvh_of([i]) for i in inners]
    pts, dirs, raw = [], [], []
    for v in me.vertices:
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
        bn_, _ = classify(p)
        a_, b_ = SEG[bn_]
        ab = b_ - a_
        tt = max(0.0, min(1.0, (p - a_).dot(ab) / ab.length_squared))
        rad = p - (a_ + ab * tt)
        if base(bn_) in TORSO:
            rad.z = 0
        if O.name in ('Cloth_Raincoat', 'Cloth_LongPad', 'Cloth_Coat', 'Cloth_Skirt') and p.z < .66:  # 치맛단은 몸 중심에서 바깥으로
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
    for v, p, dr, d in zip(me.vertices, pts, dirs, sm):
        if d > 0:
            v.co = inv @ (p + dr * d)
    me.update()
    return max(sm)

BODY_BVH = bvh_of([body])
for g in sorted([o for o in bpy.data.objects if o.name in LAYER], key=lambda o: LAYER[o.name]):
    if g.parent_type == 'BONE' or g.name in os.environ.get('NOINF', '').split(','):
        continue
    inners = [h for h in bpy.data.objects if h.name in LAYER and LAYER[h.name] < LAYER[g.name] and compat(h.name, g.name)
              and not (h.name == 'Cloth_Skirt' and g.name in ('Cloth_Raincoat', 'Cloth_LongPad', 'Cloth_Coat'))]  # 긴 겉옷 안 치마는 숨김
    print('INFLATE', g.name, [h.name for h in inners], round(inflate(g, inners, BODY_BVH), 4))

# ---------------------------------------------------------------- 겉옷 장식 (부풀린 겉옷 표면 위에 얹음)
def decal(base_ob, name, color, pred, off=.007, thick=.006, rough=.8, no=ARMS):
    bm = bmesh.new(); bm.from_mesh(base_ob.data); bm.normal_update()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not pred(f.calc_center_median(), f.normal)], context='FACES_ONLY')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.normal_update()
    for v in bm.verts:
        v.co += v.normal * off
    return cloth(name, color, solid_bm(bm, thick, -1.0), rough, voxel=.0035, smooth=3, target=2500, no=no)

def front_hit(ob, x, z):
    hit = bvh_of([ob]).ray_cast(Vector((x, -1, z)), Vector((0, 1, 0)))
    return hit[0], hit[1]

def buttons(base_ob, name, pts, r=.011, color='#222222'):
    bm = bmesh.new()
    for x, z in pts:
        loc, nrm = front_hit(base_ob, x, z)
        if loc is not None:
            ell(bm, loc + nrm * .003, (r, r * .55, r), seg=16, rings=10)
    return cloth(name, color, bm, .35, voxel=.0025, smooth=2, target=1500, no=ARMS)

def lapel(x0, z0, z1, w):
    # 앞 바깥면, V 선(가운데 아래 → 어깨 쪽 위) 옆으로 w 폭의 띠
    def f(c, n):
        if n.y > -.35 or not (z0 < c.z < z1):
            return False
        v = .012 + (c.z - z0) * x0
        return v <= abs(c.x) <= v + w
    return f

def strip(base_ob, name, color, z0, z1, r=.006, x=0.0, rough=.3, n=24):
    # 앞 가운데를 따라 내려가는 지퍼 줄 (표면에 붙은 가는 막대)
    bm = bmesh.new(); prev = None
    for i in range(n + 1):
        loc, nrm = front_hit(base_ob, x, z1 - (z1 - z0) * i / n)
        if loc is None:
            continue
        q = loc + nrm * (r * .6)
        if prev is not None:
            cap(bm, prev, q, r, r, seg=10)
        prev = q
    loc, nrm = front_hit(base_ob, x + .012, z1 - .03)
    if loc is not None:
        ell(bm, loc + nrm * .008, (.008, .005, .016), seg=12, rings=8)  # 지퍼 손잡이
    return cloth(name, color, bm, rough, voxel=.0025, smooth=2, target=1500, no=ARMS)

front = lambda c, n: n.y < -.35
outer = lambda c, n: n.x * c.x + n.y * c.y > 0
OB = bpy.data.objects
decal(OB['Cloth_Coat'], 'Cloth_Coat_Lapel', '#455a64', lapel(.5, .74, .975, .055), off=.011, thick=.009)
buttons(OB['Cloth_Coat'], 'Cloth_Coat_Btn', [(sx * .048, z) for sx in (1, -1) for z in (.82, .73, .64)], .012)
def belt(base_ob, name, color, z, r=.016, n=48):
    # 몸 가운데에서 바깥으로 쏴서 겉옷 바깥면(두 번째로 맞는 면)을 따라 도는 띠
    bv = bvh_of([base_ob]); bm = bmesh.new(); pts = []
    for i in range(n):
        a = 2 * math.pi * i / n; d = Vector((math.cos(a), math.sin(a), 0)); o = Vector((0, 0, z))
        h1 = bv.ray_cast(o, d, .4)
        h2 = bv.ray_cast(h1[0] + d * .002, d, .06) if h1[0] is not None else (None,)
        q = h2[0] if h2[0] is not None else h1[0]
        if q is not None:
            pts.append(q + d * (r * .5))
    for i in range(len(pts)):
        cap(bm, pts[i], pts[(i + 1) % len(pts)], r, r, seg=10)
    return bm
bm = belt(OB['Cloth_Coat'], 'Cloth_Trench_Belt', '#d7b98e', .735, r=.021)
cloth('Cloth_Trench_Belt', '#d7b98e', bm, .8, voxel=.004, smooth=3, target=2500, no=ARMS)
bm = bmesh.new()
for sx, dz in ((1, 0), (-1, .01)):  # 허리끈 매듭에서 늘어진 끈
    loc, nrm = front_hit(OB['Cloth_Coat'], sx * .06, .735)
    if loc is not None:
        cap(bm, loc + nrm * .012, loc + nrm * .016 + Vector((sx * .018, 0, -.12 + dz)), .014, .012)
loc, nrm = front_hit(OB['Cloth_Coat'], 0, .736)
ell(bm, loc + nrm * .012, (.026, .01, .022))
cloth('Cloth_Trench_Tie', '#d7b98e', bm, .8, voxel=.0035, smooth=2, target=1500, hem=True, no=ARMS)
decal(OB['Cloth_Jacket'], 'Cloth_Jacket_Lapel', '#6d4c41', lapel(.55, .78, .975, .055), off=.011, thick=.009)
buttons(OB['Cloth_Jacket'], 'Cloth_Jacket_Btn', [(-.012, .74), (-.012, .66)], .012)
cloth('Cloth_ShortTrench_Belt', '#d7b98e', belt(OB['Cloth_Jacket'], 'Cloth_ShortTrench_Belt', '#d7b98e', .7, r=.019), .8, voxel=.004, smooth=3, target=2500, no=ARMS)
buttons(OB['Cloth_Jacket'], 'Cloth_ShortTrench_Btn', [(sx * .045, z) for sx in (1, -1) for z in (.85, .78)], .011)
buttons(OB['Cloth_Jacket'], 'Cloth_Cardigan_Btn', [(0, z) for z in (.9, .83, .76, .69, .62)], .01)
strip(OB['Cloth_Jacket'], 'Cloth_Wind_Zip', '#dddddd', .61, .98)
bm = bmesh.new(); torus(bm, (0, .006, 1.0), .098, .036, mat=Matrix.Diagonal((1, .92, 1.15, 1)))
ell(bm, (0, .115, .99), (.13, .065, .075))  # 등 뒤로 접힌 후드
cloth('Cloth_Wind_Collar', '#4db6ac', bm, .35, target=1500, no=ARMS + LEGS)
buttons(OB['Cloth_Raincoat'], 'Cloth_Rain_Btn', [(0, z) for z in (.88, .78, .68, .58, .48)], .013)
strip(OB['Cloth_ShortPad'], 'Cloth_ShortPad_Zip', '#dddddd', .56, .98)
strip(OB['Cloth_LongPad'], 'Cloth_LongPad_Zip', '#dddddd', .34, .97, n=36)

strip(OB['Cloth_Vest'], 'Cloth_Vest_Zip', '#dddddd', .63, .8)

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
        hides.append('Cloth_Skirt')
    if g.name in ('Cloth_Jacket', 'Cloth_Raincoat', 'Cloth_LongPad', 'Cloth_Coat', 'Cloth_ShortPad'):  # 겉옷 안의 반팔·긴팔은 숨김 (소매 끝이 비치지 않게)
        hides += ['Cloth_Tee', 'Cloth_Long', 'Cloth_Tank', 'Cloth_Blouse', 'Cloth_Bib', 'Cloth_Vest']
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

def umbrella(p, f):
    s = math.sin(TAU * p)
    return {'upperarm.R': E(-.72, .18), 'lowerarm.R': E(-.85), 'hand.R': E(.2),
            'upperarm.L': E(.04 * s, -.03), 'spine': E(.015 * s), 'head': E(0, .04 * math.sin(TAU * p + .5)), '_loc': (0, 0, .004 * s)}

make_action('Idle', 48, idle, 2)
make_action('Wave', 48, wave, 2)
make_action('Happy', 36, happy, 2)
make_action('Walk', 24, walk, 2)
make_action('Shiver', 24, shiver, 1)
make_action('Hot', 36, hot, 2)
make_action('Umbrella', 48, umbrella, 2)
apply_pose({})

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
