"""Local scanner. Accept a keyboard wedge scanner or a pasted ticket token."""
from dotenv import load_dotenv
from urllib.request import Request,urlopen
from urllib.error import HTTPError,URLError

import json,os
load_dotenv()
key=os.getenv('GATE_KEY','')
if len(key)<20:raise SystemExit('Set a random GATE_KEY in .env and restart app.py')
origin=os.getenv('PUBLIC_ORIGIN','http://127.0.0.1:8095')
if origin!='http://127.0.0.1:8095' and not origin.startswith('https://'):raise SystemExit('Use HTTPS')
with urlopen(origin+'/events',timeout=8) as res:events=json.load(res)['events']
q=input('Event title or city: ').lower().strip()
matches=[e for e in events if q in (e['title']+' '+e['city']).lower()]
for e in matches[:80]:print(e['id'],e['city'],e['title'],e['venue'],e['when'])
show=int(input('Show ID: '))
if not any(e['id']==show for e in matches):raise SystemExit('Unknown show')
while True:
    token=input('Scan ticket or press Enter to close: ').strip()
    if not token:break
    try:
        req=Request(origin+'/ticket/scan',json.dumps(dict(show=show,token=token)).encode(),{'Content-Type':'application/json','X-Gate-Key':key})
        with urlopen(req,timeout=5) as res:print('ADMIT ONE' if json.load(res).get('ok') else 'DENY')
    except HTTPError as ex:print('DENY',ex.code,'Check gate key, show and ticket status')
    except (URLError,TimeoutError):print('OFFLINE • Verify manually before admission')
