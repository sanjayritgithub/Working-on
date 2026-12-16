import csv,io
from flask import Response,abort,render_template_string

def reports(console,tx,shows):
    @console.get('/sales.csv')
    def sales():
        out=io.StringIO()
        writer=csv.writer(out)
        writer.writerow(['Show ID','State','Tickets','Value INR'])
        with tx() as c:
            for row in c.execute("""select show,state,count(*),sum(price+coalesce(amount,0))
                    from tickets left join extras using(token)
                    where state in ('paid','used','held','refunded','refunding') group by show,state order by show"""):
                writer.writerow([row[i] for i in range(4)])
        return Response(out.getvalue(),mimetype='text/csv',headers={'Content-Disposition':'attachment; filename="sales.csv"'})

    @console.get('/map/<int:uid>')
    def heatmap(uid):
        if uid not in shows:abort(404)
        event=shows[uid]
        with tx() as c:
            active={r[0]:r[1] for r in c.execute("select seat,state from tickets where show=? and state in ('held','paid','used','refunding')",(uid,))}
        rows={}
        for name,seat in event['seats'].items():
            if event['model']==0:
                count=sum(k.startswith(name+'#') for k in active)
                rows[name]=[(0,str(count)+' / '+str(seat['capacity']),'held' if count else 'free')]
            else:
                row=seat.get('r',name.split('-')[0])
                rows.setdefault(row,[]).append((seat.get('c',len(rows[row])),name,active.get(name,'free')))
        capacity=sum(t['capacity'] for t in event['seats'].values()) if event['model']==0 else len(event['seats'])
        return render_template_string("""<!doctype html><meta http-equiv="refresh" content="30">
        <style>body{background:#10121e;color:white;font:14px system-ui;margin:4%}p{display:flex;gap:4px}span{padding:6px;border:1px solid #62e1ac;border-radius:6px}.held{background:#824519}.paid,.used{background:#8e1747}.refunding{background:#554597}a{color:#74ead0}</style>
        <a href="/">Organizer</a><h1>{{event.title}} · {{event.venue}}</h1>
        <h2>{{count}} / {{capacity}} unavailable · {{pct}}%</h2>
        Green outline available · Amber held · Pink paid or used · Purple refund pending
        {% for row,items in rows.items() %}<p><b>{{row}}</b>{% for col,name,state in items|sort %}<span class="{{state}}" title="{{state}}">{{name}}</span>{% endfor %}</p>{% endfor %}""",
        event=event,rows=rows,count=len(active),capacity=capacity,pct=round(100*len(active)/max(1,capacity),1))
