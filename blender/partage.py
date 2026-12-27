import json,re,sys
g=lambda f,n:json.loads(re.search(r'const '+n+r' = (\{.*\});',open(f).read(),re.S).group(1))
perm=lambda k:k.startswith('f_') or k.split('@')[0] in ('p_remplissage','p_goulot','p_bocal','p_bocalcap','p_lave','p_lavecap','o_jauge','p_bougie')
O=g('organes.js','ORGANES'); T=g(sys.argv[1]+'/outils.js','OUTILS')
O={k:v for k,v in O.items()}; O.update({k:v for k,v in T.items() if perm(k)}); T={k:v for k,v in T.items() if not perm(k)}
w=lambda f,n,D,c:open(f,'w').write(f'// {n} : {c}\nconst {n} = {json.dumps(D,separators=(",",":"))};\n')
w('organes.js','ORGANES',O,'maillages façonnés dans Blender (organes.py, outils.py), positions sur 16 bits, normales et ombrage par sommet')
w('outils.js','OUTILS',T,'outils et pièces démontables des guides, façonnés dans Blender (outils.py). Chargé au premier guide ouvert')
print(len(O),len(T))
