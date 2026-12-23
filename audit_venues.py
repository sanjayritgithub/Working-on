"""Offline consistency check for an operator's seating survey and public photo metadata."""
import datetime, json, re
from pathlib import Path
from venue_data import ROOT, load

def check_photo(record,root=ROOT):
    from PIL import Image
    path=record['file']
    if not re.fullmatch(r'/static/photos/[\w-]+\.(jpg|jpeg|webp)',path,re.I):
        raise ValueError('Expected a local seat photograph')
    file=root/path[1:]
    if file.resolve()!=file or not record['credit'].strip() or record.get('cleared') is not True:
        raise ValueError('Check file path, credit and publication clearance')
    if datetime.date.fromisoformat(record['date'])>datetime.date.today():
        raise ValueError('Check date of photograph')
    with Image.open(file) as pic:
        if pic.format not in ('JPEG','WEBP') or min(pic.size)<1080 or max(pic.size)<1920:
            raise ValueError('Supply HD JPEG or WebP')
        if pic.getexif():raise ValueError('Remove EXIF before publishing')
        pic.verify()

def audit(events,settings,halls,stadiums):
    from arena import chairs
    venues={}
    for show in events:
        key=show['city']+'|'+show['venue']
        ids=set(show['seats'])
        if show['kind']=='Concert':ids.update(chairs)
        if key in venues and venues[key]!=ids:
            raise ValueError('Multiple seating layouts share a venue name. Use distinct hall names for '+key)
        venues[key]=ids
    for key,geometry in {**halls,**stadiums}.items():
        ids=set(geometry.get('positions',geometry.get('inventory',{})))
        if not ids or ids!=venues.get(key):raise ValueError('Incomplete seat coverage for '+key)
    count=0
    for key,venue in settings.items():
        for seat,record in venue.get('seatViews',{}).items():
            if seat not in venues.get(key,set()):raise ValueError('Unknown seat '+key+' '+seat)
            check_photo(record)
            count+=1
    print('Matched layouts',len(halls)+len(stadiums),'HD photos',count)
    return count

if __name__=='__main__':
    import app
    settings=json.loads((ROOT/'static/venues.json').read_text())
    halls,stadiums=load()
    if not audit(app.events,settings,halls,stadiums) or not (halls or stadiums):
        raise SystemExit('Missing survey or photo evidence. Do not label the venue verified.')
