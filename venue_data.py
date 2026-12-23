"""Load operator-supplied geometry, with no external GLB resource URLs."""
import json,math,os,re,struct
from pathlib import Path
ROOT=Path(__file__).resolve().parent
BOUNDS=dict(seatPitch=(.82,1.1),rise=(.12,.32),rowDepth=(1,1.8),firstRow=(2,12),eyeHeight=(1,1.6),screenWidth=(6,22))

def number(v,lo,hi):
    if type(v) not in (int,float) or not math.isfinite(v) or not lo<=v<=hi:
        raise ValueError(f'Expected a number between {lo} and {hi}')

def model(path):
    if not re.fullmatch(r'/static/models/[a-zA-Z0-9_-]+\.glb',path):
        raise ValueError('Use a local /static/models/name.glb file')
    f=ROOT/path[1:]
    if f.resolve()!=f or not f.is_file() or not 20<f.stat().st_size<=50000000:raise ValueError('Invalid model file or size')
    with f.open('rb') as stream:
        magic,v,size,n,kind=struct.unpack('<4sIII4s',stream.read(20))
        if (magic,v,size,kind)!=(b'glTF',2,f.stat().st_size,b'JSON') or n>4000000:raise ValueError('Invalid GLB header')
        doc=json.loads(stream.read(n))
    if not doc.get('meshes') or not doc.get('scenes') or any('uri' in x for k in ('buffers','images') for x in doc.get(k,[])):
        raise ValueError('Export a self-contained GLB with meshes and scenes')

def validate(data):
    cinemas,stadiums={},{}
    for record in data:
        if not record.get('source','').strip():raise ValueError('Supply a survey reference')
        key=record['city'].strip()+'|'+record['venue'].strip()
        if key in cinemas or key in stadiums:raise ValueError('Duplicate venue')
        if not all(key.split('|')) or key.count('|')!=1:raise ValueError('Check city and venue')
        g=record['geometry']
        if record['type']=='cinema':
            for k,bounds in BOUNDS.items():number(g[k],*bounds)
            cinemas[key]={k:g[k] for k in BOUNDS}
            blocks=g.get("obstacles",[])
            if not isinstance(blocks,list) or len(blocks)>100:raise ValueError("Check obstacle count")
            for box in blocks:
                if len(box)!=6:raise ValueError("Expected centre and dimensions")
                for val in box[:3]:number(val,-200,200)
                for val in box[3:]:number(val,.01,200)
            cinemas[key]['obstacles']=blocks
            for name,point in g.get('positions',{}).items():
                if not re.fullmatch('[A-Z]{1,2}[0-9]{1,3}',name) or len(point)!=3:raise ValueError('Check seat coordinates')
                for val in point:number(val,-200,200)
            cinemas[key]['positions']=g.get('positions',{})
        elif record['type']=='stadium':
            if len(g['radius'])!=2 or len(g['offset'])!=3:raise ValueError('Check stadium axes')
            for x in g['radius']:number(x,5,300)
            for x in g['offset']:number(x,-500,500)
            for k,b in dict(depth=(.4,3),rise=(.05,2),rotation=(-6.29,6.29),scale=(.001,1000)).items():number(g[k],*b)
            model(g['glb'])
            stadiums[key]={k:g[k] for k in ('glb','radius','offset','scale','rotation','rise','depth')}
            inventory=g.get('inventory',{})
            if any(type(p)!=int or not 1<=p<=100000 for p in inventory.values()):raise ValueError('Check inventory prices')
            if inventory:stadiums[key]['inventory']=inventory
            for field in ('stepFreeRows','obstructed','gates'):
                items=g.get(field,[])
                if not isinstance(items,list) or any(not isinstance(v,str) or len(v)>60 for v in items):raise ValueError('Check stadium labels')
                stadiums[key][field]=items
            for gate,coords in g.get('entrances',{}).items():
                if gate not in stadiums[key]['gates'] or len(coords)!=2:raise ValueError('Check gate coordinates')
                number(coords[0],-90,90)
                number(coords[1],-180,180)
            stadiums[key]['entrances']=g.get('entrances',{})
        else:raise ValueError('Unknown venue type')
    return cinemas,stadiums

def load():
    path=os.getenv('VENUE_FILE')
    return validate(json.loads(Path(path).read_text())) if path else ({},{})

if __name__=='__main__':
    import sys
    from catalog import events
    if sys.argv[1]=='list':
        print(*sorted({e['city']+'|'+e['venue'] for e in events if e['model']==1 or e['model']>=3}),sep='\n')
    else:
        a,b=validate(json.loads(Path(sys.argv[1]).read_text()))
        print('Validated cinemas',len(a),'stadiums',len(b))
        for group,cinema in [(a,True),(b,False)]:
            for key in group:
                if not any(e['city']+'|'+e['venue']==key and (e['model']==1 if cinema else e['model']>=3) for e in events):
                    print('Check custom catalogue mapping for',key)
