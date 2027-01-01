
import sys
sys.dont_write_bytecode=True
sys.path.insert(0,'/workspace/polly-pocket-house/toy-v7/anim')
import numpy as np
from PIL import Image
import render_core as core
import importlib.util

def load(path, name):
    spec=importlib.util.spec_from_file_location(name, path)
    mod=importlib.util.module_from_spec(spec); spec.loader.exec_module(mod)
    return mod
v8=load('/workspace/polly-pocket-house/toy-v8/build_toy_house_v8.py','v8')
v9=load('/workspace/polly-pocket-house/toy-v9/build_toy_house_v9.py','v9')
WALL=(166,160,152); TRIM=(242,236,225); ROOF=(58,63,69); ACC=(108,116,126); PIN=(70,74,80)

def rot_y(man, deg, cx, cz):
    return man.translate([-cx,0,-cz]).rotate([0,deg,0]).translate([cx,0,cz])

def pack(m, man, color):
    tm=m.manifold_to_trimesh(man)
    v=np.asarray(tm.vertices,float)
    return (dict(name='x', v=v, f=np.asarray(tm.faces,np.int32), color=color), v)

def scene(m, roof_ang=0, roof=True, pins=False):
    wb,eb,ws,es,hl,ti,pw,pe=m.build_house_and_trim()
    if hasattr(m,'build_snap_roof_halves'):
        wr,er=m.build_snap_roof_halves(pw,pe)
    items=[pack(m,ws,WALL), pack(m,es,WALL)]
    for half in ('west','east'):
        ts=[x['world_seated'] for x in ti if x['half']==half]
        if ts: items.append(pack(m,m.union_all(ts),TRIM))
    for sp in m.get_furniture_specs():
        items.append(pack(m,m.build_furniture_piece(sp,False), TRIM if sp['color']=='cream' else ACC))
    for d in hl:
        items.append(pack(m,d['leaf'], TRIM if m.__name__=='v9' else WALL))
    if roof:
        if roof_ang:
            wr=rot_y(wr, -roof_ang, m.RH_X_WEST, m.RH_Z)
            er=rot_y(er, +roof_ang, m.RH_X_EAST, m.RH_Z)
        items.append(pack(m,wr,ROOF))
        items.append(pack(m,er,ROOF))
    return items

def save(im, path):
    im.convert('RGB').save(path,'JPEG',quality=93,subsampling=0)
    print(path)

hero=dict(pos=np.array([-180.,-240.,220.]), target=np.array([v9.W_MAIN*0.5, v9.D_MAIN*0.45, 62.]), fov=32, ortho=None)
out='/workspace/polly-pocket-house/toy-v9'
im=core.render(dict(cam=hero, roof=True), 1200, 900, 1.4, items=scene(v9,0,True))
save(im, out+'/render-v9-closed-hero.jpg')
im8=core.render(dict(cam=hero, roof=True), 1200, 900, 1.4, items=scene(v8,0,True))
save(im8, out+'/checks/render-v8-closed-hero-samecam.jpg')
a=Image.open(out+'/checks/render-v8-closed-hero-samecam.jpg'); b=Image.open(out+'/render-v9-closed-hero.jpg')
comp=Image.new('RGB',(a.width+b.width+16,a.height),(247,245,240))
comp.paste(a,(0,0)); comp.paste(b,(a.width+16,0))
comp.save(out+'/render-v9-v8-vs-v9-hero.jpg','JPEG',quality=92)

cam_open=dict(pos=np.array([-210.,-260.,340.]), target=np.array([80.,110.,70.]), fov=36, ortho=None)
im=core.render(dict(cam=cam_open, roof=True), 1400, 1000, 1.4, items=scene(v9,135,True))
save(im, out+'/render-v9-roof-open.jpg')

cam_h=dict(pos=np.array([-55., 10., 120.]), target=np.array([-4., 45., 88.]), fov=32, ortho=None)
im=core.render(dict(cam=cam_h, roof=True), 1400, 1000, 1.5, items=scene(v9,0,True))
save(im, out+'/render-v9-roof-hinge-closeup.jpg')
