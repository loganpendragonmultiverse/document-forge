from pathlib import Path as P
import re, json,html,collections
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.colors import HexColor
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.lib.utils import simpleSplit
from bs4 import BeautifulSoup as B
def slug(t):return re.sub('[^a-z0-9]+','-',t.lower()).strip('-')
def longform(group):return group in {'Business letters','Job search letters','Client conversations','Household messages','Planning worksheets','Reading and reflection'}
def catalog():
 groups=[]
 for line in [ln for file in sorted(P().glob('group?.txt')) for ln in file.read_text(encoding='utf8').splitlines()]:
  title,fields,desc,hint=line.split('|')
  if title.startswith('#'):
   forms=[];groups.append((title[1:],fields.split(','),desc,hint,forms))
  else: forms.append((title,fields.split(','),desc,hint))
 assert len(groups)in (6,12,18,24,30) and all(len(g[-1])==10 for g in groups)
 return groups
def create(file,group,heads,foot,title,cols,desc,hint):
 c=Canvas(str(file),pagesize=(612,792),invariant=True)
 c.setTitle(title+' | Document Forge');c.setAuthor('Document Forge');c.setSubject(desc)
 ink=HexColor('#152f2e');green=HexColor('#185348');line=HexColor('#86a89c');white=HexColor('#ffffff')
 def label(x,y,txt,size=10,font='Helvetica',color=ink,limit=530):
  assert stringWidth(txt,font,size)<limit,(txt,limit)
  c.setFillColor(color);c.setFont(font,size);c.drawString(x,y,txt)
 def field(name,x,y,w,h,tip,multi=False):
  c.acroForm.textfield(name=name,tooltip=tip,x=x,y=y,width=w,height=h,fontSize=10,fontName='Helvetica',textColor=ink,borderColor=line,borderWidth=.65,fillColor=white,forceBorder=True,maxlen=(260 if multi else int((w-8)/5.8)),fieldFlags='multiline' if multi else '')
 c.setFillColor(green);c.rect(38,747,536,4,fill=1,stroke=0)
 label(38,724,'DOCUMENT FORGE    /    '+group.upper(),9,'Helvetica-Bold',green)
 label(38,684,title,25,'Times-Bold')
 label(38,662,desc,11)
 for i,t in enumerate(heads+['Date prepared']):
  x=[38,240,442][i];label(x,629,t,10,'Helvetica-Bold',green);field('head_'+slug(t),x,595,[190,190,132][i],26,t)
 if longform(group):
  assert len(cols)==4
  for i,t in enumerate(cols):
   label(38,570-90*i,str(i+1)+'   '+t,11,'Helvetica-Bold',green)
   field('prompt_'+str(i+1),38,498-90*i,536,64,t,True)
 else:
  c.setFillColor(green);c.rect(38,543,536,30,fill=1,stroke=0)
  weights=[max(10,len(col)+4) for col in cols];weights[0]+=4
  x=38
  for i,t in enumerate(cols):
   w=536*weights[i]/sum(weights)
   label(x+6,554,t,9,'Helvetica-Bold',white,w-8)
   x+=w
  for j in range(10):
   x=38
   for i,t in enumerate(cols):
    w=536*weights[i]/sum(weights)
    field(slug(t)+'_'+str(j+1),x,543-32*(j+1),w,32,t+', row '+str(j+1))
    x+=w
 label(38,200,foot,11,'Helvetica-Bold',green)
 field('notes',38,121,536,69,foot,True)
 for i,txt in enumerate(simpleSplit(hint,'Helvetica',10,529)):label(38,98-13*i,txt)
 c.setStrokeColor(line);c.line(38,63,574,63)
 label(38,44,'Document Forge     /     '+title,9,'Helvetica',green)
 label(501,44,'1 of 1',9,'Helvetica',green)
 c.showPage();c.save()
