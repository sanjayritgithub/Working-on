"""Optional geometry rebuild. Install trimesh and numpy separately."""
import json,math,trimesh as t,numpy as np
from pathlib import Path
p=Path('static/venues.json')
cfg=json.loads(p.read_text())
for name,rx,rz,count,height,tint,file in [
 ('South End Stadium',77,55,48,25,[76,217,176,255],'south'),
 ('Garden City Oval',49,41,64,24,[254,181,82,255],'garden'),
 ('Metro Arena',21,15,32,22,[164,128,250,255],'metro')]:
 parts=[]
 def beam(a,b,width,color):
  a,b=np.array(a),np.array(b)
  mat=t.geometry.align_vectors([0,0,1],b-a)
  mat[:3,3]=(a+b)/2
  piece=t.creation.box([width,width,np.linalg.norm(b-a)],transform=mat)
  piece.visual.face_colors=color
  parts.append(piece)
 def pt(i,h,k=39):
  a=i*math.tau/count
  return [(rx+k)*math.cos(a),h,(rz+k)*math.sin(a)]
 steel=[73,89,119,255]
 for i in range(count):
  h=height+2*math.cos(i*math.tau/count*4)
  hh=height+2*math.cos((i+1)*math.tau/count*4)
  beam(pt(i,0),pt(i,h),.53,steel)
  beam(pt(i,h),pt(i+1,hh),.57,tint)
  beam(pt(i,14),pt(i+1,14),.51,steel)
  beam(pt(i,14),pt(i+1,hh),.23,steel)
  beam(pt(i,h),pt(i,h-1,30),.31,steel)
  beam(pt(i,h-1,30),pt(i+1,hh-1,30),.26,tint)
 t.util.concatenate(parts).export('static/models/'+file+'.glb')
 cfg.setdefault(name,{}).update(demo=True,radius=[rx,rz],glb='/static/models/'+file+'.glb')
p.write_text(json.dumps(cfg,indent=2))
