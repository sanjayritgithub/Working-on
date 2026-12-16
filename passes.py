"""Optional signed test passes. Credentials stay outside the static directory."""
import os, time, json, hashlib, io, zipfile, subprocess, tempfile
from pathlib import Path
from flask import session, abort, redirect, Response

def register_passes(app, transaction, shows):
    @app.get('/pass/<platform>/<token>')
    def wallet_pass(platform, token):
        with transaction() as c:
            t=c.execute("select * from tickets where token=? and owner=? and state='paid'",(token,session['uid'])).fetchone()
        if not t or platform not in ('google','apple'): abort(404)
        e=shows[t['show']]
        from commerce import live
        title=('' if live() else 'DEMO · ')+e['title']
        details=f"{e['venue']} · {e['city']} · {e['when']}"
        seat=t['seat'].split('#')[0]
        env=os.environ
        if platform=='google':
            if not all(env.get(k) for k in ('GOOGLE_SIGNER','GOOGLE_CLASS_ID','WALLET_ORIGIN')):
                return 'Google Wallet requires a configured demo issuer and class. Use your in-app QR.',503
            import jwt
            key=json.loads(Path(env['GOOGLE_SIGNER']).read_text())
            cid=env['GOOGLE_CLASS_ID']
            def text(s): return dict(defaultValue=dict(language='en-US',value=s))
            obj=dict(id=cid.split('.')[0]+'.sv'+token,classId=cid,state='ACTIVE',
                     cardTitle=text(title),header=text(seat),subheader=text(details),
                     barcode=dict(type='QR_CODE',value=token))
            payload=dict(iss=key['client_email'],aud='google',typ='savetowallet',iat=int(time.time()),
                         origins=[env['WALLET_ORIGIN']],payload=dict(genericObjects=[obj]))
            return redirect('https://pay.google.com/gp/v/save/'+jwt.encode(payload,key['private_key'],algorithm='RS256'))
        if not all(env.get(k) for k in ('APPLE_PASS_ID','APPLE_TEAM_ID','APPLE_CERT','APPLE_KEY','APPLE_WWDR','APPLE_ICON','APPLE_ICON2')):
            return 'Apple Wallet requires a Pass Type ID and signing certificate. Use your in-app QR.',503
        def field(k,l,value):return dict(key=k,label=l,value=value)
        data=dict(formatVersion=1,passTypeIdentifier=env['APPLE_PASS_ID'],teamIdentifier=env['APPLE_TEAM_ID'],
            serialNumber=token,organizationName='SeatVerse' if live() else 'SeatVerse Demo',description=title,
            eventTicket=dict(primaryFields=[field('event','EVENT' if live() else 'DEMO',title)],secondaryFields=[field('seat','SEAT',seat)],
            auxiliaryFields=[field('venue','VENUE',details)]),barcodes=[dict(format='PKBarcodeFormatQR',message=token,messageEncoding='iso-8859-1')])
        files={'pass.json':json.dumps(data).encode(),'icon.png':Path(env['APPLE_ICON']).read_bytes(),'icon@2x.png':Path(env['APPLE_ICON2']).read_bytes()}
        manifest=json.dumps({name:hashlib.sha1(b).hexdigest() for name,b in files.items()}).encode()
        files['manifest.json']=manifest
        files['signature']=subprocess.run(['openssl','smime','-binary','-sign','-signer',env['APPLE_CERT'],'-inkey',env['APPLE_KEY'],'-certfile',env['APPLE_WWDR'],'-outform','DER'],input=manifest,capture_output=True,timeout=10,check=True).stdout
        out=io.BytesIO()
        with zipfile.ZipFile(out,'w') as z:
            for name,b in files.items():z.writestr(name,b)
        return Response(out.getvalue(),mimetype='application/vnd.apple.pkpass',headers={'Content-Disposition':'attachment; filename=SeatVerse.pkpass'})

def platforms():
    import shutil
    def files(*keys):
        return all(os.getenv(k) and Path(os.environ[k]).is_file() for k in keys)
    available=[]
    if files('GOOGLE_SIGNER') and os.getenv('GOOGLE_CLASS_ID') and os.getenv('WALLET_ORIGIN'):
        available.append('google')
    if files('APPLE_CERT','APPLE_KEY','APPLE_WWDR','APPLE_ICON','APPLE_ICON2') and os.getenv('APPLE_PASS_ID') and os.getenv('APPLE_TEAM_ID') and shutil.which('openssl'):
        available.append('apple')
    return available
