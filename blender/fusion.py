# fusion.py script dst.js NOM : réunit les lots en un seul fichier
import json,glob,sys,re
s,dst,nom=sys.argv[1:4]; D={}
try: D=json.loads(re.search(r'= (\{.*\});',open(dst).read(),re.S).group(1))
except Exception: pass
for f in sorted(glob.glob(f'lots/{s}-*.json'),key=lambda f:__import__('os').path.getmtime(f)): D.update(json.load(open(f)))
t=sum(len(d['f'])*3//4//6 for d in D.values()); b=json.dumps(D,separators=(',',':'))
open(dst,'w').write(f'// {nom} : maillages façonnés dans Blender ({s}.py), positions sur 16 bits, normales et ombrage par sommet\nconst {nom} = {b};\n'); print(nom,len(D),'pièces',t,'triangles',round(len(b)/1e6,2),'Mo')
