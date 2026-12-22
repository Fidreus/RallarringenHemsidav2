# Steg 2 av 2: lägger barrkorten från bygg_barr.py i två texturer med snö. Kräver numpy och Pillow: python3 src/varld/jul/bygg_atlas.py
import numpy as np, os
from PIL import Image, ImageFilter
HAR=os.path.dirname(os.path.abspath(__file__)); IN=os.path.join(HAR,'../../../.foto/jul/barr'); UT=os.path.join(HAR,'../../../public/tillgangar/jul')
rng=np.random.default_rng(7)
def G(a,s):  # gauss via fft-fri separabel faltning
    r=int(s*3)+1; k=np.exp(-.5*(np.arange(-r,r+1)/s)**2); k/=k.sum()
    p=np.pad(a,((r,r),(r,r)),mode='edge'); p=np.apply_along_axis(lambda m:np.convolve(m,k,'valid'),0,p); return np.apply_along_axis(lambda m:np.convolve(m,k,'valid'),1,p)
W,H=2048,1024
farg=np.zeros((H,W,4),'f'); norm=np.zeros((H,W,3),'f'); norm[...]=[.5,.5,0]
rutor={'s0':(0,0),'s1':(0,512),'s2':(1024,0),'t0':(1024,512),'t1':(1024,768)}
for n,(x,y) in rutor.items():
    d=np.load(f'{IN}/{n}.npz'); f,no,hj,ao=(d[k] for k in ('farg','normal','hojd','ao')); h,w=f.shape[:2]
    a=np.clip(f[...,3],0,1); A=np.maximum(a,1e-4)[...,None]
    c=f[...,:3]*(0.45+0.55*np.clip(ao[...,:1]/A,0,1)); N=no[...,:3]
    # breda ut färg och normal utanför barren så att kanterna inte får ljusa eller mörka fransar
    for s in (2,6,20):
        wv=G(a,s)+1e-5; B=np.stack([G(c[...,i],s) for i in range(3)],-1)/wv[...,None]; M=np.stack([G(N[...,i],s) for i in range(3)],-1)/wv[...,None]
        if s==2: C,Q=c/A,N/A; ma=a>.5; C=np.where(ma[...,None],C,B); Q=np.where(ma[...,None],Q,M); tack=wv>.05
        else: C=np.where((ma|tack)[...,None],C,B); Q=np.where((ma|tack)[...,None],Q,M); tack=tack|(wv>.02)
    # snö: ligger där barren är täta, i mjuka klumpar med ojämn kant
    skala=1024/ .56 if n[0]=='s' else 1024/.28
    tat=G(a,.0055*skala); br=lambda m:(lambda q:(q-q.mean())/q.std())(G(rng.normal(size=(h,w)),m*skala))
    sn=np.minimum(tat,.62)*1.25+(.13*br(.021)+.085*br(.0085)+.045*br(.003))*np.clip(tat/.3,0,1)
    sn=np.clip((sn-.05)/1.05,0,1)*np.clip(tat/.12-.3,0,1)
    fin=np.clip(np.where(C<=.0031308,C*12.92,1.055*np.clip(C,1e-6,None)**(1/2.4)-.055),0,1)
    farg[y:y+h,x:x+w,:3]=fin; farg[y:y+h,x:x+w,3]=a; norm[y:y+h,x:x+w,:2]=Q[...,:2]; norm[y:y+h,x:x+w,2]=sn
F=Image.fromarray((farg*255+.5).astype('u1'),'RGBA'); N=Image.fromarray((np.clip(norm,0,1)*255+.5).astype('u1'))
F.save(f'{UT}/barr_farg.webp',quality=90,exact=True,method=6); N.save(f'{UT}/barr_form.webp',quality=90,method=6)
