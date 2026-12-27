// exporte, par pièce et par matière principale, la géométrie du modèle pour Blender
const fs=require('fs'),vm=require('vm'),D=process.argv[2],O=process.argv[3];
const ctx2d=new Proxy({}, {get:(t,k)=>k==='createLinearGradient'||k==='createRadialGradient'?()=>({addColorStop(){}}):(typeof t[k]!=='undefined'?t[k]:()=>({width:0})),set:(t,k,v)=>(t[k]=v,true)});
const c={console,document:{createElement:()=>({getContext:()=>ctx2d,width:0,height:0}),createElementNS:()=>({})},Math,Float32Array,Uint16Array,Uint32Array}; c.window=c.self=c; vm.createContext(c);
vm.runInContext(fs.readFileSync(__dirname+'/three.js','utf8'),c);
vm.runInContext(['data','model','carrosserie','pieces','moteur'].map(f=>fs.readFileSync(D+'/'+f+'.js','utf8')).join('\n')+';this.X={BUILD,M,THREE,spin}',c);
const {BUILD,M,spin}=c.X, name=new Map(Object.entries(M).map(([k,m])=>[m,k])), want=JSON.parse(process.argv[4]), out={};
for(const [id,mk] of want){ const n0=spin.length,g=BUILD[id](); g.updateMatrixWorld(true); const mov=new Set(spin.slice(n0).map(s=>s[0])); const parts=[];
  const walk=o=>{ if(mov.has(o))return; if(o.isMesh&&name.get(o.material)===mk){ const q=(o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone()).applyMatrix4(o.matrixWorld); parts.push(Array.from(q.attributes.position.array,v=>+v.toFixed(6))); } o.children.forEach(walk); }; walk(g); out[id]={mat:mk,parts}; console.log(id,mk,parts.length,parts.reduce((s,p)=>s+p.length/9,0)); }
fs.writeFileSync(O,JSON.stringify(out));
