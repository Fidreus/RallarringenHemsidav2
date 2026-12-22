# Steg 1 av 2 (sedan bygg_atlas.py). Kräver bpy och numpy: python3 src/varld/jul/bygg_barr.py
# Egna barrkort: gran (Picea abies) modellerad barr för barr, renderad rakt uppifrån. Ger diffus, normal och höjd.
import bpy, numpy as np, math, os
rng=np.random.default_rng(66)
UT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../../.foto/jul/barr'); os.makedirs(UT,exist_ok=True)
def norm(v): return v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-9)
class Nat:
    def __init__(s): s.v=[];s.f=[];s.c=[];s.n=0
    def add(s,v,f,c):
        s.v.append(v); s.f.append(f+s.n); s.c.append(c); s.n+=len(v)
def barr(nat,bas,rikt,L,B,farg):
    """bas,rikt: Nx3. Barr som smal fyrkantig nål med lätt böj."""
    N=len(bas); r=norm(rikt); hj=np.where(np.abs(r[:,2:3])>.9,[[1,0,0]],[[0,0,1]])
    s=norm(np.cross(r,hj)); t=norm(np.cross(s,r)); a=rng.uniform(0,6.28,(N,1)); s,t=s*np.cos(a)+t*np.sin(a),-s*np.sin(a)+t*np.cos(a)
    boj=rng.normal(0,.10,(N,1))*L[:,None]
    ringar=[(0,.55),(.35,1.0),(.78,.85),(1,.12)]
    V=[]
    for u,w in ringar:
        p=bas+r*L[:,None]*u+s*boj*u*u*1.2
        for k,(cs,sn,b) in enumerate([(1,0,1),(0,1,.6),(-1,0,1),(0,-1,.6)]): V.append(p+(s*cs+t*sn)*(B[:,None]*.5*w*b))
    V=np.stack(V,1).reshape(-1,3); F=[]
    for i in range(3):
        for k in range(4): F.append([i*4+k,i*4+(k+1)%4,(i+1)*4+(k+1)%4,(i+1)*4+k])
    F=(np.array(F)[None]+np.arange(N)[:,None,None]*16).reshape(-1,4)
    C=np.repeat(farg,16,axis=0).reshape(-1,3).copy()
    k=np.tile(np.repeat([.72,.95,1.05,1.25],4),N)[:,None]; C*=k
    nat.add(V,F,C)
def stam(nat,P,R,farg,sid=7):
    P=np.array(P);T=norm(np.gradient(P,axis=0)); z=np.array([0,0,1.]); V=[]
    for p,t,r in zip(P,T,R):
        s=norm(np.cross(t,z)); q=np.cross(s,t)
        for k in range(sid):
            a=k/sid*2*math.pi; V.append(p+(s*math.cos(a)+q*math.sin(a))*r)
    n=len(P); F=[[i*sid+k,i*sid+(k+1)%sid,(i+1)*sid+(k+1)%sid,(i+1)*sid+k] for i in range(n-1) for k in range(sid)]
    V=np.array(V); nat.add(V,np.array(F),np.tile(farg,(len(V),1))*rng.uniform(.75,1.25,(len(V),1)))
def srgb(*c): return (np.array(c)/255.)**2.2
GRON=[srgb(41,62,42),srgb(53,76,46),srgb(35,57,45),srgb(65,88,54)]
def kvist(nat,P,tat=1500,L=.0165,ton=0,platt=.35,tunn=1.):
    """P: punkter längs kvisten. tat = barr per meter."""
    P=np.array(P); d=np.linalg.norm(np.diff(P,axis=0),axis=1); s=np.r_[0,np.cumsum(d)]; T=s[-1]
    stam(nat,P,np.linspace(.0016,.0010,len(P))*tunn,srgb(118,82,50))
    N=int(T*tat); u=np.sort(rng.uniform(.0,1,N)); 
    p=np.stack([np.interp(u*T,s,P[:,i]) for i in range(3)],1); e=.004
    q=np.stack([np.interp(np.clip(u*T+e,0,T),s,P[:,i])-np.interp(np.clip(u*T-e,0,T),s,P[:,i]) for i in range(3)],1); t=norm(q)
    sd=norm(np.cross(t,[0,0,1.])); up=np.cross(sd,t)
    a=rng.uniform(0,2*np.pi,N); rad=sd*np.cos(a)[:,None]+up*(np.sin(a)*(1-platt)+.12)[:,None]; rad=norm(rad)
    v=np.radians(rng.normal(52,9,N)-22*np.clip((u-.86)/.14,0,1)*1.)[:,None]
    # toppen: en tofs framåt
    r=t*np.cos(v)+rad*np.sin(v)+rng.normal(0,.07,(N,3))
    l=L*rng.uniform(.72,1.15,N)*(1-.25*u**6); b=rng.uniform(.00105,.0015,N)
    g=np.array(GRON)[rng.integers(0,4,N)]*rng.uniform(.75,1.25,(N,1))*(1+ton); g=g*(1+.35*u[:,None]**4)
    barr(nat,p+rad*.0012,r,l,b,g)
    m=22; tt=np.repeat(t[-1:],m,0)+rng.normal(0,.42,(m,3)); barr(nat,np.repeat(P[-1:],m,0),tt,L*rng.uniform(.55,.95,m),np.full(m,.0013),np.array(GRON)[rng.integers(0,4,m)]*1.35)
def linje(p0,rikt,L,boj,n=9,vag=.0):
    p=[np.array(p0,float)]; r=np.array(rikt,float); r/=np.linalg.norm(r)
    for i in range(n):
        r=r+np.array(boj)/n+rng.normal(0,vag,3)*[1,1,.5]; r/=np.linalg.norm(r); p.append(p[-1]+r*L/n)
    return p
def spray(nat,L=.5,B=.125,fro=0,sned=0.):
    huv=linje((.008,0,0),(1,sned,0),L,(0,-sned*1.4,-.05),16,.018); H=np.array(huv); kvist(nat,H,1350,.0165)
    n=int(L/.0235); 
    for i in range(n):
        u=(i+.8+rng.uniform(-.25,.25))/(n+.6); si=1 if i%2 else -1
        for si in ([si] if rng.random()<.35 else [1,-1]):
            prof=(min(1,(u+.12)/.34))*(1-u)**.72*1.18+.10
            l=B*prof*rng.uniform(.78,1.14)
            if l<.018: continue
            j=u*(len(H)-1); k=int(j); p=H[k]+(H[min(k+1,len(H)-1)]-H[k])*(j-k)
            v=math.radians(rng.normal(52,5)-10*u); r=(math.cos(v),si*math.sin(v),rng.normal(-.05,.10))
            P=linje(p,r,l*1.08,(.35,-si*.10,-.12),8,.03); kvist(nat,P,1400,.0155*rng.uniform(.9,1.08),rng.uniform(-.1,.12),tunn=.8)
            P=np.array(P)
            if l>.075:
                for q in range(int(l/.03)):
                    w=.3+.5*(q+rng.uniform(0,.8))/max(1,int(l/.03)); k=int(w*8); s2=si*(1 if q%2 else -1)
                    d=norm(P[min(k+1,8)]-P[k]); sd=np.array([-d[1],d[0],0])*s2; kvist(nat,linje(P[k],d*.7+sd*.72+[0,0,-.05],l*(.36-.2*w)*rng.uniform(.8,1.2)+.012,d*.2,5,.03),1450,.0145,.08,tunn=.6)
def rendera(nat,namn,bx,by,w,h):
    bpy.ops.wm.read_factory_settings(use_empty=True); s=bpy.context.scene
    V=np.concatenate(nat.v);F=np.concatenate(nat.f);C=np.concatenate(nat.c)
    me=bpy.data.meshes.new('m'); me.from_pydata(V.tolist(),[],F.tolist()); me.shade_smooth()
    at=me.color_attributes.new('farg','FLOAT_COLOR','POINT'); at.data.foreach_set('color',np.c_[C,np.ones(len(C))].astype('f').ravel())
    o=bpy.data.objects.new('o',me); s.collection.objects.link(o)
    cam=bpy.data.cameras.new('k'); cam.type='ORTHO'; cam.ortho_scale=bx; k=bpy.data.objects.new('k',cam); k.location=(bx/2,0,1); s.collection.objects.link(k); s.camera=k; cam.clip_end=3
    s.render.engine='CYCLES'; s.cycles.device='CPU'; s.cycles.use_denoising=False; s.render.film_transparent=True; s.cycles.max_bounces=0
    s.render.resolution_x=w; s.render.resolution_y=h; s.render.image_settings.file_format='OPEN_EXR'; s.render.image_settings.color_depth='32'; s.render.image_settings.color_mode='RGBA'
    ut={}
    for lage in ('farg','normal','hojd','ao'):
        m=bpy.data.materials.new(lage); m.use_nodes=True; nt=m.node_tree; nt.nodes.clear(); O=nt.nodes.new('ShaderNodeOutputMaterial'); E=nt.nodes.new('ShaderNodeEmission'); nt.links.new(E.outputs[0],O.inputs[0])
        s.cycles.samples=24
        if lage=='farg': a=nt.nodes.new('ShaderNodeAttribute'); a.attribute_name='farg'; nt.links.new(a.outputs['Color'],E.inputs[0])
        elif lage=='ao': a=nt.nodes.new('ShaderNodeAmbientOcclusion'); a.samples=4; a.inputs['Distance'].default_value=.03; nt.links.new(a.outputs['AO'],E.inputs[0])
        else:
            g=nt.nodes.new('ShaderNodeNewGeometry'); mm=nt.nodes.new('ShaderNodeVectorMath'); mm.operation='MULTIPLY_ADD'
            if lage=='normal': mm.inputs[1].default_value=(.5,.5,.5); mm.inputs[2].default_value=(.5,.5,.5); nt.links.new(g.outputs['Normal'],mm.inputs[0]); nt.links.new(mm.outputs[0],E.inputs[0])
            else:
                sx=nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(g.outputs['Position'],sx.inputs[0]); ma=nt.nodes.new('ShaderNodeMath'); ma.operation='MULTIPLY_ADD'; ma.inputs[1].default_value=5; ma.inputs[2].default_value=.5; nt.links.new(sx.outputs[2],ma.inputs[0]); nt.links.new(ma.outputs[0],E.inputs[0])
        me.materials.clear(); me.materials.append(m); s.render.filepath=f'{UT}/tmp.exr'; bpy.ops.render.render(write_still=True)
        im=bpy.data.images.load(f'{UT}/tmp.exr',check_existing=False); a=np.empty(w*h*4,'f'); im.pixels.foreach_get(a); ut[lage]=a.reshape(h,w,4)[::-1]; bpy.data.images.remove(im)
    np.savez_compressed(f'{UT}/{namn}.npz',**ut); print(namn,len(F))
if __name__=='__main__':
    for i,(L,B,sn) in enumerate([(.53,.118,.0),(.51,.105,.14),(.52,.125,-.10)]):
        n=Nat(); spray(n,L,B,i,sn); rendera(n,f's{i}',.56,.28,1024,512)
    for i in range(2):
        n=Nat(); P=linje((.004,0,0),(1,0,0),.258,(0,.04*(1-2*i),0),14,.02); kvist(n,P,3300,.0172,platt=.1,tunn=.8)
        if i: 
            for u,sd in ((.38,1),(.55,-1)): k=int(u*14); kvist(n,linje(P[k],(.86,.42*sd,.05),.055,(.3,0,0),6,.02),2600,.0145,.1,tunn=.7)
        rendera(n,f't{i}',.28,.07,1024,256)
