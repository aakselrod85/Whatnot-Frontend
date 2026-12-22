#!/usr/bin/env python3
# Run from the repo root: python3 scripts/build_christmas_clouds.py   (needs pillow, numpy, scipy)
# Winter clouds for the Christmas scene, cut from the channel's own cloud paintings
# (public/images/rips_scene/TopCloudLayer1-4.png, MiddleCloud.png). Every separate cloud is lifted
# out, levelled (they are painted along an arc), turned white with blue-grey shading and saved on
# its own; the long middle band is unrolled from its arc into a straight bank.
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
SRC='public/images/rips_scene/'; OUT='public/images/rips_scene/christmas/'
def whiten(a):
    rgb=a[...,:3].astype(np.float32)/255; al=a[...,3]
    lum=rgb@np.array([.3,.59,.11],np.float32)
    lo,hi=np.percentile(lum[al>128],[4,92]); t=np.clip((lum-lo)/(hi-lo),0,1)**0.8
    shade=np.array([150,168,205],np.float32); lit=np.array([255,255,255],np.float32)
    return np.dstack([shade+(lit-shade)*t[...,None],al]).clip(0,255).astype(np.uint8)
def level(im):
    al=np.asarray(im)[...,3]; ys,xs=np.nonzero(al>40)
    w,v=np.linalg.eigh(np.cov(np.vstack([xs,ys]))); ax=v[:,1]
    r=im.rotate(np.degrees(np.arctan2(ax[1],ax[0])),resample=Image.BICUBIC,expand=True); r=r.crop(r.getbbox())
    al=np.asarray(r)[...,3]; top=np.argmax(al>40,axis=0).astype(np.float32); bot=np.argmax(al[::-1]>40,axis=0).astype(np.float32)
    return r if np.abs(np.diff(top,2)).mean()>=np.abs(np.diff(bot,2)).mean() else r.rotate(180)
out=[]; meta=[]
for n in ['TopCloudLayer1','TopCloudLayer2','TopCloudLayer3','TopCloudLayer4']:
    a=whiten(np.asarray(Image.open(SRC+n+'.png').convert('RGBA')))
    # layer 4 is thin streaks: keep neighbouring streaks together as one high cloud
    grow=ndi.binary_dilation(a[...,3]>40,iterations=40 if n.endswith('4') else 6)
    lab,k=ndi.label(grow)
    for i,sl in enumerate(ndi.find_objects(lab)):
        m=(lab[sl]==i+1); piece=a[sl].copy(); piece[...,3]=np.where(m,piece[...,3],0)
        if (piece[...,3]>40).sum()<60000: continue
        im=level(Image.fromarray(piece,'RGBA'))
        W=min(520,round(im.width*0.42)); im=im.resize((W,round(im.height*W/im.width)),Image.LANCZOS)
        if n.endswith('4'): continue                    # the streaks stay curved once lifted out: not used
        if len(out)<2: im=im.transpose(Image.FLIP_TOP_BOTTOM)   # these two are painted hanging: billows up
        out.append(im); meta.append(('puff',)+im.size)
# the middle band: unroll the arc (centre and radius from rips_scene/assets.ts's fit)
a=whiten(np.asarray(Image.open(SRC+'MiddleCloud.png').convert('RGBA'))); H,W=a.shape[:2]; cx,cy=1240,-4097
ys,xs=np.nonzero(a[...,3]>40); rr=np.hypot(xs-cx,ys-cy); th=np.arctan2(xs-cx,ys-cy)
r0,r1=np.percentile(rr,0.2)-6,rr.max()+6; t0,t1=th.min(),th.max(); Rm=(r0+r1)/2
ow=int((t1-t0)*Rm); oh=int(r1-r0); T,R=np.meshgrid(np.linspace(t0,t1,ow),np.linspace(r0,r1,oh))
# larger radius = lower on screen (the centre is above the picture), larger angle = further right
coords=[cy+R*np.cos(T),cx+R*np.sin(T)]
bank=np.dstack([ndi.map_coordinates(a[...,c].astype(np.float32),coords,order=1,cval=0) for c in range(4)])
al=bank[...,3]; rows=np.nonzero(al.max(1)>40)[0]; bank=bank[rows.min():rows.max()+1]
h=bank.shape[0]; fade=np.clip((h-np.arange(h))/(h*0.38),0,1)[:,None]; bank[...,3]*=fade        # soft underside
x=np.arange(bank.shape[1]); edge=np.clip(np.minimum(x,x[::-1])/60,0,1)[None,:]; bank[...,3]*=edge
bank=Image.fromarray(bank.clip(0,255).astype(np.uint8),'RGBA'); bank=bank.resize((1600,round(bank.height*1600/bank.width)),Image.LANCZOS)
for i,im in enumerate(out): im.save(OUT+f'cloud-{i+1}.webp',quality=92,method=6,alpha_quality=96)
bank.save(OUT+'cloud-bank.webp',quality=92,method=6,alpha_quality=96)
for i,m in enumerate(meta): print(f"    {{src: `${{BASE}}/cloud-{i+1}.webp`, w: {m[1]}, h: {m[2]}}},")
print('bank',bank.size)
