# -*- coding: utf-8 -*-
"""Incrusta un .xlsx como objeto adjunto (ícono, doble clic lo abre en Excel) en un .docx ya generado.

Inserta el objeto después del párrafo que contiene <marca> y, si se indica, reemplaza un texto de ese párrafo.
Uso: py -I embed_xlsx.py <docx entrada> <xlsx> <docx salida> <marca> [<texto viejo> <texto nuevo>]
"""
import io, os, re, sys, zipfile
from PIL import Image, ImageDraw, ImageFont

src, xlsx, out, marca = sys.argv[1:5]
reemplazo = sys.argv[5:7] if len(sys.argv) >= 7 else None
nombre = os.path.basename(xlsx)


def icono(texto):
    W, H = 300, 210
    im = Image.new('RGB', (W, H), 'white')
    dr = ImageDraw.Draw(im)
    fdir = os.path.join(os.environ.get('WINDIR', 'C:/Windows'), 'Fonts')
    fx = ImageFont.truetype(os.path.join(fdir, 'arialbd.ttf'), 64)
    ft = ImageFont.truetype(os.path.join(fdir, 'arial.ttf'), 17)
    x0 = (W - 110) // 2
    dr.rounded_rectangle([x0, 12, x0 + 110, 122], 12, fill='#1D6F42')
    dr.text((x0 + 55, 67), 'X', font=fx, fill='white', anchor='mm')
    # nombre del archivo en dos líneas si hace falta
    lineas, actual = [], ''
    for parte in re.split(r'(?<=_)', texto):
        if dr.textlength(actual + parte, font=ft) > W - 10 and actual:
            lineas.append(actual); actual = parte
        else:
            actual += parte
    lineas.append(actual)
    for k, ln in enumerate(lineas[:3]):
        dr.text((W // 2, 145 + k * 21), ln, font=ft, fill='#222222', anchor='mm')
    b = io.BytesIO(); im.save(b, 'PNG'); return b.getvalue()


zin = zipfile.ZipFile(src)
files = {n: zin.read(n) for n in zin.namelist()}
doc = files['word/document.xml'].decode('utf-8')
rels = files['word/_rels/document.xml.rels'].decode('utf-8')
ct = files['[Content_Types].xml'].decode('utf-8')

if 'ProgID="Excel.Sheet.12"' in doc:
    sys.exit('El documento ya tiene un Excel incrustado: ' + src)

emb = 'word/embeddings/' + nombre
ico = 'word/media/icono_' + os.path.splitext(nombre)[0] + '.png'
files[emb] = open(xlsx, 'rb').read()
files[ico] = icono(nombre)

ids = [int(i) for i in re.findall(r'Id="rId(\d+)"', rels)]
r_x, r_i = f'rId{max(ids) + 1}', f'rId{max(ids) + 2}'
rels = rels.replace('</Relationships>',
    f'<Relationship Id="{r_x}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/package" '
    f'Target="embeddings/{nombre}"/>'
    f'<Relationship Id="{r_i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" '
    f'Target="media/{os.path.basename(ico)}"/></Relationships>')
for ext, tipo in (('xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'), ('png', 'image/png')):
    if f'Extension="{ext}"' not in ct:
        ct = ct.replace('</Types>', f'<Default Extension="{ext}" ContentType="{tipo}"/></Types>')

# namespaces VML / Office en la raíz
raiz = re.search(r'<w:document[^>]*>', doc).group(0)
nueva = raiz
for p, uri in (('v', 'urn:schemas-microsoft-com:vml'), ('o', 'urn:schemas-microsoft-com:office:office'),
               ('r', 'http://schemas.openxmlformats.org/officeDocument/2006/relationships')):
    if f'xmlns:{p}=' not in nueva:
        nueva = nueva[:-1] + f' xmlns:{p}="{uri}">'
doc = doc.replace(raiz, nueva, 1)

i = doc.find(marca)
if i < 0:
    sys.exit('No se encontró la marca en ' + src)
s = doc.rfind('<w:p ', 0, i)
e = doc.find('</w:p>', i) + len('</w:p>')
par = doc[s:e]
if reemplazo:
    assert reemplazo[0] in par, 'texto a reemplazar no está en el párrafo'
    par = par.replace(reemplazo[0], reemplazo[1])

obj = ('<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="120" w:after="120"/></w:pPr><w:r>'
       '<w:object w:dxaOrig="3000" w:dyaOrig="2100">'
       '<v:shapetype id="_x0000_t75" coordsize="21600,21600" o:spt="75" o:preferrelative="t" '
       'path="m@4@5l@4@11@9@11@9@5xe" filled="f" stroked="f"><v:stroke joinstyle="miter"/><v:formulas>'
       '<v:f eqn="if lineDrawn pixelLineWidth 0"/><v:f eqn="sum @0 1 0"/><v:f eqn="sum 0 0 @1"/>'
       '<v:f eqn="prod @2 1 2"/><v:f eqn="prod @3 21600 pixelWidth"/><v:f eqn="prod @3 21600 pixelHeight"/>'
       '<v:f eqn="sum @0 0 1"/><v:f eqn="prod @6 1 2"/><v:f eqn="prod @7 21600 pixelWidth"/>'
       '<v:f eqn="sum @8 21600 0"/><v:f eqn="prod @7 21600 pixelHeight"/><v:f eqn="sum @10 21600 0"/></v:formulas>'
       '<v:path o:extrusionok="f" gradientshapeok="t" o:connecttype="rect"/><o:lock v:ext="edit" aspectratio="t"/>'
       '</v:shapetype>'
       '<v:shape id="_x0000_i1901" type="#_x0000_t75" style="width:112.5pt;height:78.75pt" o:ole="">'
       f'<v:imagedata r:id="{r_i}" o:title=""/></v:shape>'
       f'<o:OLEObject Type="Embed" ProgID="Excel.Sheet.12" ShapeID="_x0000_i1901" DrawAspect="Icon" '
       f'ObjectID="_1781901001" r:id="{r_x}"/></w:object></w:r></w:p>')
doc = doc[:s] + par + obj + doc[e:]

files['word/document.xml'] = doc.encode('utf-8')
files['word/_rels/document.xml.rels'] = rels.encode('utf-8')
files['[Content_Types].xml'] = ct.encode('utf-8')

tmp = out + '.tmp'
with zipfile.ZipFile(tmp, 'w', zipfile.ZIP_DEFLATED) as z:
    for n in ['[Content_Types].xml'] + [n for n in files if n != '[Content_Types].xml']:
        z.writestr(n, files[n])
zin.close()
os.replace(tmp, out)
print('ok', out)
