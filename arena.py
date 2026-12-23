"""Reserved demo blocks alongside the existing standing floor inventory."""
from flask import abort
sections=[dict(number=base+i,tier=t,index=i,price=price,rows=10,cols=14)
          for t,base,price in [(0,111,3499),(1,201,1999)] for i in range(12)]
chairs={f"{s['number']} · {chr(65+r)}{c+1}":dict(price=s['price'])
        for s in sections for r in range(s['rows']) for c in range(s['cols'])}

def register(app,shows,samples):
    @app.get('/arena/<int:number>')
    def arena(number):
        x=shows.get(number)
        if number not in samples or not x or x['kind']!='Concert' or x['model']!=0:abort(404)
        return dict(city=x['city'],title=x['title'],venue=x['venue'],when=x['when'],floor=x['seats'],sections=sections)
