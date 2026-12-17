import os,smtplib,ssl,base64
from email.message import EmailMessage
from urllib.request import Request,urlopen
from urllib.parse import urlencode

def deliver(contact,code):
    text=f'SeatVerse verification code {code}. Valid for 5 minutes.'
    return send_message(contact,'SeatVerse verification',text)

def send_message(contact,subject,text):
    if os.getenv('DELIVERY','terminal')=='terminal':
        print(contact,text,flush=True)
        return
    if '@' in contact:
        msg=EmailMessage()
        msg['From']=os.environ['SMTP_USER']
        msg['To']=contact
        msg['Subject']=subject
        msg.set_content(text)
        port=int(os.getenv('SMTP_PORT','465'))
        ctx=ssl.create_default_context()
        host=os.environ['SMTP_HOST']
        with (smtplib.SMTP_SSL(host,port,timeout=8,context=ctx) if port==465 else smtplib.SMTP(host,port,timeout=8)) as mail:
            if port!=465:mail.starttls(context=ctx)
            mail.login(msg['From'],os.environ['SMTP_PASSWORD'])
            mail.send_message(msg)
    else:
        sid=os.environ['TWILIO_ACCOUNT_SID']
        cred=base64.b64encode((sid+':'+os.environ['TWILIO_AUTH_TOKEN']).encode()).decode()
        data=urlencode(dict(To=contact,From=os.environ['TWILIO_FROM'],Body=text)).encode()
        url='https://api.twilio.com/2010-04-01/Accounts/'+sid+'/Messages.json'
        with urlopen(Request(url,data,{'Authorization':'Basic '+cred}),timeout=8) as response:
            response.read()
