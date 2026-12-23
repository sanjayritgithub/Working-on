"""Aggregate anonymous observation sheets. One row per participant per task."""
import csv,statistics,sys,collections,math

def report(rows):
    summary=collections.defaultdict(list)
    seen=set()
    for row in rows:
        key=(row['participant_code'],row['task'])
        if key in seen or not all(key):raise ValueError('Check duplicate or missing task codes')
        seen.add(key)
        success,t,ease=int(row['completed']),float(row['seconds']),int(row['ease_1_to_5'])
        if success not in (0,1) or not math.isfinite(t) or t<0 or not 1<=ease<=5:raise ValueError('Invalid observation')
        summary[(row['device'],row['task'])].append((success,t,ease))
    for key,items in sorted(summary.items()):
        ok,seconds,ease=zip(*items)
        yield (*key,len(items),round(100*sum(ok)/len(items),1),statistics.median(seconds),statistics.median(ease))

if __name__=='__main__':
    with open(sys.argv[1],newline='') as file:
        out=csv.writer(sys.stdout)
        out.writerow(['device','task','attempts','completion_pct','median_seconds','median_ease'])
        out.writerows(report(csv.DictReader(file)))
