"""Compose deployment helper. No credentials are printed or bundled."""
import argparse, os, secrets, re, subprocess, json
from pathlib import Path
from dotenv import dotenv_values

def create(domain,path):
    if not re.fullmatch(r'(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}',domain):raise SystemExit('Use a hostname without https or a path')
    template=Path('production.env.sample').read_text().replace('YOUR_HOST',domain)
    for name in ('GATE_KEY','REDIS_PASSWORD','POSTGRES_PASSWORD'):
        template=template.replace(name+'=AUTO',name+'='+secrets.token_hex(32))
    with os.fdopen(os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'w') as f:f.write(template)
    (Path(path).parent/'secrets').mkdir(mode=0o700,exist_ok=True)
    print('Created private settings. Complete provider fields before deployment.')

def check(env):
    from runtime import validate
    for key in ('REDIS_PASSWORD','POSTGRES_PASSWORD'):
        if not re.fullmatch('[a-fA-F0-9]{32,}',env.get(key,'')):raise SystemExit('Use a random hexadecimal '+key)
    if not re.fullmatch(r'(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}',env.get('DOMAIN','')):raise SystemExit('Check DOMAIN')
    for name in ('TMDB_TOKEN','FOOTBALL_DATA_TOKEN','LISTINGS_URL','APPLE_PASS_ID','GOOGLE_CLASS_ID'):
        print(name,'provided' if env.get(name) else 'inactive')
    if not isinstance(json.loads(env.get('TMDB_IDS') or '{}'),dict):raise SystemExit('Expected TMDB_IDS JSON object')
    if env.get('LISTINGS_URL') and not env['LISTINGS_URL'].startswith('https://'):raise SystemExit('Use HTTPS for live listings')
    from unittest.mock import patch
    with patch.dict(os.environ,dict(env,SV_ENV='production',DATABASE_URL='postgresql://db',REDIS_URL='redis://cache',PUBLIC_ORIGIN='https://'+env['DOMAIN']),clear=True):
        validate()
    for group in ['GOOGLE_CLASS_ID GOOGLE_SIGNER WALLET_ORIGIN','APPLE_PASS_ID APPLE_TEAM_ID APPLE_CERT APPLE_KEY APPLE_WWDR APPLE_ICON APPLE_ICON2']:
        keys=group.split()
        if any(env.get(k) for k in keys):
            for k in keys:
                if not env.get(k):raise SystemExit('Missing '+k)
                if k in ('GOOGLE_SIGNER','APPLE_CERT','APPLE_KEY','APPLE_WWDR','APPLE_ICON','APPLE_ICON2'):
                    path=Path(env[k])
                    if path.parent!=Path('/run/seatverse') or not (Path(env.get('SV_SECRETS_DIR') or 'secrets')/path.name).is_file():raise SystemExit('Check wallet file '+k)
    print('Configuration checked locally. Payment mode',env['PAYMENTS'])

def probe(origin):
    from urllib.request import urlopen
    from websockets.sync.client import connect
    with urlopen(origin+'/health',timeout=10) as r:data=json.load(r)
    if data.get('database')!='PostgreSQL' or data.get('status')!='ok' or not data.get('payment_gateway'):raise SystemExit('Service health check failed')
    with connect('wss://'+origin[8:]+'/ws',origin=origin,open_timeout=10) as ws:
        if not ws.ping().wait(5):raise SystemExit('No WSS pong')
    print('HTTPS, database, Redis and WSS handshake passed')

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('action',choices=['init','check','deploy','probe'])
    parser.add_argument('--domain')
    parser.add_argument('--file',default='.env.production')
    args=parser.parse_args()
    if args.action=='init':
        create(args.domain or '',args.file)
    else:
        if not Path(args.file).is_file():raise SystemExit('Missing private environment file')
        env={k:v or '' for k,v in dotenv_values(args.file,interpolate=False).items()}
        check(env)
        if args.action=='deploy':
            cmd=['docker','compose','--env-file',args.file,'-f','compose.production.yaml']
            settings={**os.environ,**env,'SV_ENV_FILE':str(Path(args.file).resolve())}
            subprocess.run(cmd+['config','--quiet'],env=settings,check=True)
            subprocess.run(cmd+['up','-d','--build','--wait'],env=settings,check=True)
        if args.action in ('deploy','probe'):probe('https://'+env['DOMAIN'])
