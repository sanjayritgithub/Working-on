"""Offline migration to a fresh, same-mode destination. Default is rollback."""
from pathlib import Path
import argparse,os,sqlite3,time

TABLES={
 'programs':'code city title venue starts plan base published',
 'users':'contact uid password epoch',
 'tickets':'token batch owner show seat price state until',
 'extras':'token description amount parking',
 'closed':'show',
 'orders':'batch oid amount pid created checked',
 'refunds':'ref pid amount token status retry',
 'gifted':'token',
}

def transfer(source,tx,commit=False):
    src=sqlite3.connect(Path(source).resolve(strict=True).as_uri()+'?mode=ro',uri=True)
    try:
        src.execute('begin')
        tables={r[0] for r in src.execute("select name from sqlite_master where type='table'")}
        if 'tickets' not in tables:raise ValueError('Missing tickets table')
        mode=src.execute('select mode from config where id=1').fetchone()[0] if 'config' in tables else 'demo'
        counts={}
        with tx() as dst:
            if dst.execute('select mode from config where id=1').fetchone()[0]!=mode:
                raise ValueError('Source and destination payment modes differ')
            for table in TABLES:
                if dst.execute('select count(*) from '+table).fetchone()[0]:
                    raise ValueError('Use an empty destination: '+table)
            from catalog import by_id,stable_id
            from datetime import datetime
            known=set(by_id)
            for table,fields in TABLES.items():
                if table not in tables:continue
                names=fields.replace(' ',',')
                sql='insert into '+table+'('+names+') values('+','.join('?' for _ in fields.split())+')'
                count=0
                for row in src.execute('select '+names+' from '+table+' order by rowid'):
                    if table=='programs' and row[-1]:
                        dt=datetime.fromisoformat(row[4])
                        known.add(stable_id(dict(kind='Movie',city=row[1],title=row[2],venue=row[3],
                            when=dt.strftime('%d %b %Y')+' · '+dt.strftime('%I:%M %p').lstrip('0'))))
                    if table=='tickets':
                        if row[3] not in known:raise ValueError('Unmapped show ID '+str(row[3]))
                        if row[6]=='held':
                            if row[7]>time.time():raise ValueError('Wait for active holds to expire')
                            row=(*row[:6],'expired',row[7])
                    dst.execute(sql,row)
                    count+=1
                if dst.execute('select count(*) from '+table).fetchone()[0]!=count:
                    raise ValueError('Count mismatch: '+table)
                counts[table]=count
            if not commit:dst.rollback()
        return counts
    finally:src.close()

if __name__=='__main__':
    args=argparse.ArgumentParser()
    args.add_argument('source',type=Path)
    args.add_argument('--commit',action='store_true')
    a=args.parse_args()
    from dotenv import load_dotenv
    load_dotenv()
    if not os.getenv('DATABASE_URL') and (not os.getenv('SEAT_DB') or Path(os.environ['SEAT_DB']).resolve()==a.source.resolve()):
        args.error('Choose a separate SEAT_DB or DATABASE_URL')
    a.source.resolve(strict=True)
    from app import transaction
    print('Committed' if a.commit else 'Dry run, rows rolled back',transfer(a.source,transaction,a.commit))
