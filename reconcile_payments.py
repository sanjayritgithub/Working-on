"""Compare two normalized exports locally. No API calls or database writes."""
import csv
from pathlib import Path

def read(path):
    rows={}
    with Path(path).open(encoding='utf-8-sig',newline='') as stream:
        for i,row in enumerate(csv.DictReader(stream),2):
            pid=row['payment_id'].strip()
            paid,refund=int(row['captured_paise']),int(row['refunded_paise'])
            if not pid or pid in rows or not 0<=refund<=paid or not paid or row['currency']!='INR':
                raise ValueError(f'Invalid or duplicate payment at row {i}')
            rows[pid]=(paid,refund)
    if not rows:raise ValueError('No captured payments in export')
    return rows

def compare(a,b):
    return dict(local_only=len(a.keys()-b.keys()),provider_only=len(b.keys()-a.keys()),
                amount_mismatch=sum(a[k]!=b[k] for k in a.keys()&b.keys()))

if __name__=='__main__':
    import argparse
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('local')
    p.add_argument('provider')
    args=p.parse_args()
    result=compare(read(args.local),read(args.provider))
    print(result)
    raise SystemExit(int(any(result.values())))
