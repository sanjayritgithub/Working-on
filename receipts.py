from flask import session,abort,Response
from io import BytesIO
import qrcode
from reportlab.pdfgen.canvas import Canvas

def register_receipts(app,tx,shows):
    @app.get('/receipt/<token>')
    def receipt(token):
        with tx() as c:
            t=c.execute("""select t.*,x.description,x.amount from tickets t
                left join extras x on t.token=x.token where t.token=? and t.owner=?
                and t.state in ('paid','used','refunded','refunding')""",(token,session['uid'])).fetchone()
        if not t:abort(404)
        show=shows.get(t['show'],{})
        out=BytesIO()
        pdf=Canvas(out,pagesize=(410,550))
        pdf.setFillColorRGB(.065,.075,.14)
        pdf.rect(0,0,410,550,fill=1,stroke=0)
        pdf.setFillColorRGB(.32,.95,.73)
        pdf.setFont("Helvetica-Bold",18)
        pdf.drawString(26,502,"SEATVERSE   /   PILOT")
        pdf.setFillColorRGB(1,1,1)
        pdf.setFont("Helvetica",12)
        lines=[show.get('title','Archived event'),show.get('venue',''),show.get('when',''),
               'Seat or zone   '+t['seat'].split('#')[0],t['description'] or 'No extras',
               'INR '+str(t['price']+(t['amount'] or 0))+'   /   '+t['state'].upper(),
               'Booking '+t['batch'],'Sandbox receipt only. Check live status at entry.']
        for i,line in enumerate(lines):pdf.drawString(26,463-i*25,str(line)[:55])
        if t['state']=='paid':
            qr=qrcode.QRCode(border=4)
            qr.add_data(token)
            matrix=qr.get_matrix()
            step=200/len(matrix)
            pdf.rect(105,40,200,200,fill=1,stroke=0)
            pdf.setFillColorRGB(0,0,0)
            for y,row in enumerate(matrix):
                for x,dark in enumerate(row):
                    if dark:pdf.rect(105+x*step,240-(y+1)*step,step+.03,step+.03,fill=1,stroke=0)
        pdf.save()
        return Response(out.getvalue(),mimetype='application/pdf',headers={'Content-Disposition':'attachment; filename="SeatVerse-ticket.pdf"'})
