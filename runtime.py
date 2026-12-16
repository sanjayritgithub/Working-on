"""Validate service configuration before opening any database."""
import os
import re

def validate():
    env = os.environ
    public = env.get('SV_ENV', 'local') == 'production'
    live = env.get('PAYMENTS') == 'razorpay_live'
    if env.get('SV_ENV','local') not in ('production','local'):
        raise RuntimeError('Invalid SV_ENV')
    if live and (not public or env.get('ALLOW_LIVE') != 'YES'):
        raise RuntimeError('Live payments require production and ALLOW_LIVE=YES')
    if env.get('DELIVERY','terminal') not in ('terminal','provider'):
        raise RuntimeError('Invalid DELIVERY')
    required = []
    if public:
        if not re.fullmatch(r'https://[a-zA-Z0-9.-]+',env.get('PUBLIC_ORIGIN','')):
            raise RuntimeError('Set PUBLIC_ORIGIN to https://your-domain without a trailing slash')
        if not env.get('DATABASE_URL','').startswith(('postgres://','postgresql://')) or not env.get('REDIS_URL','').startswith(('redis://','rediss://')):
            raise RuntimeError('Production requires PostgreSQL and Redis')
        if env.get('DELIVERY') != 'provider' or len(env.get('GATE_KEY','')) < 32:
            raise RuntimeError('Configure provider and a random GATE_KEY of at least 32 characters')
        if env.get('PAYMENTS') not in ('razorpay_test','razorpay_live'):
            raise RuntimeError('Select an explicit gateway mode')
    if env.get('DELIVERY') == 'provider':
        required += 'SMTP_HOST SMTP_USER SMTP_PASSWORD TWILIO_ACCOUNT_SID TWILIO_AUTH_TOKEN TWILIO_FROM'.split()
    if env.get('PAYMENTS','demo') != 'demo':
        required += ['RZP_SECRET','RZP_WEBHOOK']
        if not env.get('RZP_ID','').startswith('rzp_live_' if live else 'rzp_test_'):
            raise RuntimeError('Razorpay key does not match payment mode')
    missing = [k for k in required if not env.get(k,'').strip()]
    if missing:
        raise RuntimeError('Missing settings: '+', '.join(missing))
    return public

if __name__ == '__main__':
    from dotenv import load_dotenv
    load_dotenv()
    print('Validated configuration:', 'production' if validate() else 'local')
