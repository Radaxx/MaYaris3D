import bpy, bmesh, json, sys, math, struct, base64, time, random
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
src, dst, blend, only = sys.argv[sys.argv.index('--')+1:][:4]
data = json.load(open(src)); bpy.ops.wm.read_factory_settings(use_empty=True)
EX, EY, Z = 1.45, .40, [.355,.272,.189,.106]
def col(o): bpy.context.scene.collection.objects.link(o); return o
def shell(v):
    bm = bmesh.new(); vs = [bm.verts.new(v[i:i+3]) for i in range(0, len(v), 3)]
    for i in range(0, len(vs), 3):
        try: bm.faces.new(vs[i:i+3])
        except ValueError: pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-5)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-6)
    b = [e for e in bm.edges if e.is_boundary]
    if b: bmesh.ops.holes_fill(bm, edges=b, sides=0)
    bmesh.ops.triangulate(bm, faces=bm.faces); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm
def prim(bm_all, make, M):
    bm = bmesh.new(); make(bm); bm.transform(M); me = bpy.data.meshes.new('p'); bm.to_mesh(me); bm.free(); bm_all.from_mesh(me); bpy.data.meshes.remove(me)
T = Matrix.Translation
def box(b, x, y, z, w, h, d, rz=0, rx=0): prim(b, lambda m: bmesh.ops.create_cube(m, size=1), T((x,y,z)) @ Matrix.Rotation(rz,4,'Z') @ Matrix.Rotation(rx,4,'X') @ Matrix.Diagonal((w,h,d,1)))
def cyl(b, x, y, z, r, L, ax='z', r2=None):
    R = {'z': Matrix(), 'y': Matrix.Rotation(math.pi/2,4,'X'), 'x': Matrix.Rotation(math.pi/2,4,'Y')}[ax]
    prim(b, lambda m: bmesh.ops.create_cone(m, cap_ends=True, segments=36, radius1=r, radius2=r if r2 is None else r2, depth=L), T((x,y,z)) @ R)
def sph(b, x, y, z, a, h, c): prim(b, lambda m: bmesh.ops.create_uvsphere(m, u_segments=32, v_segments=20, radius=1), T((x,y,z)) @ Matrix.Diagonal((a,h,c,1)))
# détails de fonderie ajoutés
def extra(id, b):
    if id == 'bloc':
        for s in (-1, 1):
            for z in Z: sph(b, EX + s*.078, .372, z, .034, .05, .034)                      # bossages de vilebrequin
            for i in range(5): box(b, EX + s*.094, .44, .0705 + i*.0798, .026, .19, .007)  # nervures verticales
            box(b, EX + s*.09, .455, .23, .016, .007, .345); box(b, EX + s*.084, .53, .23, .014, .006, .345)
            for i in range(5): cyl(b, EX + s*.083, .545, .0705 + i*.0798, .0095, .125, 'y')  # colonnes de vis de culasse
            for z in (.075, .385): cyl(b, EX + s*.1, .345, z, .013, .03, 'x')
        cyl(b, EX - .088, .43, .3, .03, .03, 'x'); cyl(b, EX + .088, .55, .19, .014, .022, 'x')
    if id == 'culasse':
        for s in (-1, 1):
            for i in range(5): cyl(b, EX + s*.083, .678, .066 + i*.082, .0095, .118, 'y')
        for z in Z: cyl(b, 1.366, .69, z, .015, .03, 'y')
        box(b, EX, .728, .23, .185, .008, .366)
    if id == 'carterdist':
        for k in range(12):
            a = k*math.pi/6; box(b, EX + .062*math.cos(a), EY + .062*math.sin(a), .461, .05, .005, .010, a)
        for (x0,y0,x1,y1) in ((1.385,.5,1.375,.64),(1.515,.5,1.525,.64),(1.40,.62,1.50,.62),(1.45,.47,1.45,.62)):
            L = math.hypot(x1-x0,y1-y0); box(b, (x0+x1)/2, (y0+y1)/2, .461, L, .0055, .010, math.atan2(y1-y0,x1-x0))
        cyl(b, 1.535, .465, .452, .03, .026)
    if id == 'boite':
        for k in range(16):
            a = k*math.pi/8 + .1; r = .127; box(b, 1.445 + r*math.cos(a), .4 + r*math.sin(a), -.045, .02, .006, .085, a)
        for k in range(10):
            a = k*math.pi/5; box(b, 1.43 + .098*math.cos(a), .405 + .1*math.sin(a), -.15, .016, .006, .13, a)
        for (x,y,z) in ((1.43,.51,-.17),(1.36,.5,-.2)): cyl(b, x, y, z, .016, .03, 'y')
        cyl(b, 1.5, .5, -.05, .014, .09)
    if id == 'collecteur':
        for z in (.147,.23,.313): box(b, 1.19, .56, z, .02, .1, .008)
    if id == 'refroidech':
        for i in range(4): cyl(b, 1.574, .655, Z[i], .022, .038, 'x')
    if id == 'carterhuile':
        for i in range(4): box(b, 1.45 , .245, .12 + i*.05, .168, .07, .005)
conf = {'bloc':(.0013,30000),'culasse':(.0012,16000),'carterdist':(.0011,20000),'couvreculasse':(.0012,14000),'carterhuile':(.0013,9000),'collecteur':(.0012,30000),'collecteurech':(.0009,12000),'catalyseur':(.0009,5000),'refroidech':(.0009,9000),'egr':(.0008,8000),'boite':(.0014,22000),'compresseur':(.0008,11000),'alternateur':(.0008,9000),'papillon':(.0007,6000),'pompeeau':(.0008,5000),'thermostat':(.0006,4000),'filtreair':(.0012,16000),'demarreur':(.0007,5000),'cache':(.0011,10000)}
out = {}; random.seed(4)
dirs = []
for i in range(40):
    y = 1 - (i+.5)/40; r = math.sqrt(1-y*y); a = i*2.399963; dirs.append(Vector((r*math.cos(a), r*math.sin(a), y)))
for id, d in data.items():
    if only != '-' and id not in only.split(','): continue
    t0 = time.time(); bm = bmesh.new()
    for v in d['parts']:
        s = shell(v); me = bpy.data.meshes.new('s'); s.to_mesh(me); s.free(); bm.from_mesh(me); bpy.data.meshes.remove(me)
    extra(id, bm); me = bpy.data.meshes.new(id); bm.to_mesh(me); bm.free(); o = col(bpy.data.objects.new(id, me)); bpy.context.view_layer.objects.active = o; o.select_set(True)
    vox, target = conf[id]
    def ap(kind, **k):
        m = o.modifiers.new(kind, kind); [setattr(m, a, b) for a, b in k.items()]; bpy.ops.object.modifier_apply(modifier=m.name)
    ap('REMESH', mode='VOXEL', voxel_size=vox, use_smooth_shade=True); hi0 = len(o.data.polygons)
    ap('SMOOTH', factor=.5, iterations=5)
    b2 = bmesh.new(); b2.from_mesh(o.data); bmesh.ops.triangulate(b2, faces=b2.faces); b2.normal_update(); b2.verts.ensure_lookup_table(); hbvh = BVHTree.FromBMesh(b2); b2.faces.ensure_lookup_table()
    hn = [v.normal.copy() for v in b2.verts]; hf = [[v.index for v in f.verts] for f in b2.faces]; hp = [v.co.copy() for v in b2.verts]; ntri = len(hf); b2.free()
    ap('DECIMATE', ratio=min(1, target/ntri), use_collapse_triangulate=True)
    me = o.data; P = [v.co.copy() for v in me.vertices]; N = []; A = []
    from mathutils.geometry import barycentric_transform
    span = max(o.dimensions)*.16
    for p in P:
        loc, nn, fi, _ = hbvh.find_nearest(p); a, b, c = hf[fi]
        w = barycentric_transform(loc, hp[a], hp[b], hp[c], hn[a], hn[b], hn[c]); w.normalize(); N.append(w)
        q = w.to_track_quat('Z', 'Y'); hit = 0.
        for dv in dirs:
            r = hbvh.ray_cast(loc + w*vox*1.6, q @ dv, span)
            if r[0] is not None: hit += 1 - r[3]/span
        A.append(max(0, 1 - hit/len(dirs)*1.35))
    F = [i for f in me.polygons for i in f.vertices]
    lo = [min(p[k] for p in P) for k in range(3)]; hi = [max(p[k] for p in P) for k in range(3)]
    pb = b''.join(struct.pack('<3H', *[round((p[k]-lo[k])/(hi[k]-lo[k])*65535) for k in range(3)]) for p in P)
    nb = b''.join(struct.pack('<3b', *[round(max(-1,min(1,n[k]))*127) for k in range(3)]) for n in N)
    assert len(P) < 65536
    out[id] = {'m': d['mat'], 'v': len(P), 'lo': [round(x,6) for x in lo], 'hi': [round(x,6) for x in hi], 'p': base64.b64encode(pb).decode(), 'n': base64.b64encode(nb).decode(), 'a': base64.b64encode(bytes(round(a*255) for a in A)).decode(), 'f': base64.b64encode(struct.pack('<%dH' % len(F), *F)).decode()}
    print('PIECE', id, 'hi', ntri, 'lo', len(F)//3, 'v', len(P), 'ao', round(min(A),2), round(sum(A)/len(A),2), round(time.time()-t0,1), 's', flush=True)
open(dst,'w').write('// Pièces de fonderie affinées dans Blender (fusion, congés, ombrage des creux). Généré, ne pas modifier.\nconst FONTE = ' + json.dumps(out, separators=(',',':')) + ';\n')
bpy.ops.wm.save_as_mainfile(filepath=blend)
