# 板目: 芯がななめに通る丸太を縦に切った面。年輪が山形(たけのこ)に流れる
import os
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter1d
N=2048
def G(a,s):return gaussian_filter1d(gaussian_filter1d(a,s[0],axis=0,mode='wrap'),s[1],axis=1,mode='wrap')
def nz(g,cx,cy,o=1):
    t=0;amp=1
    for k in range(o):
        h,w=max(2,cy*2**k),max(2,cx*2**k);a=np.pad(g.standard_normal((h,w)),3,mode='wrap').astype('f4')
        t=t+amp*np.asarray(Image.fromarray(a).resize((N,N),Image.BICUBIC,box=(3,3,3+w,3+h)));amp*=.5
    return t/t.std()
H=lambda h:np.array([int(h[i:i+2],16)for i in(1,3,5)],'f4')/255
def make(seed,light,mid,dark,rings,x0,slope,k,fib=.03,warp=1.):
    g=np.random.default_rng(seed);v,u=np.mgrid[0:N,0:N].astype('f4')/N
    X=u-x0+(.035*nz(g,1,2,3)+.007*nz(g,4,5,2))*warp
    D=.02+slope*v+(.035*nz(g,1,3,3)+.006*nz(g,5,4,2))*warp       # 芯までの深さが、上から下へ変わる → 山形
    r=np.sqrt(X*X*1.0+D*D)
    # 年ごとに幅がちがう: 半径→年の対応をゆがめる
    w=g.gamma(4,.25,900)+.18;w=w/w.mean();cum=np.concatenate([[0],np.cumsum(w)])/rings
    i=np.clip(np.searchsorted(cum,r.ravel(),side='right')-1,0,899);ph=((r.ravel()-cum[i])/(cum[i+1]-cum[i])).reshape(r.shape);i=i.reshape(r.shape)
    st=g.uniform(.3,1,901)[i];wd=g.uniform(2.,6.,901)[i]
    late=np.clip(ph,0,1)**wd*(1-np.clip((ph-.95)/.05,0,1))
    edge=.65+.35*np.clip(nz(g,6,3,3)*.5+.6,0,1)          # 線は所々うすくなる
    f1=G(g.standard_normal((N,N)).astype('f4'),(30,.8));f1/=f1.std();f2=G(g.standard_normal((N,N)).astype('f4'),(90,3));f2/=f2.std()
    a=np.clip(k*late*st*edge+fib*(.6*f1+.5*f2),0,1)[...,None];b=np.clip(.35+.22*nz(g,2,3,3)+.18*np.clip(ph,0,1)*st,0,1)[...,None]
    c=(H(light)*(1-b)+H(mid)*b)*(1-a)+H(dark)*a
    return Image.fromarray((np.clip(c,0,1)*255).astype('u1'))
if __name__=='__main__':
    os.chdir(os.path.dirname(os.path.abspath(__file__))); os.makedirs('wood',exist_ok=True)
    ka=make(4,'#f0cf94','#e2b46c','#a8682c',118,.47,.36,1.15,warp=.34);ka.save('wood/kaya.webp',quality=95)
    ts=make(9,'#f7e4b2','#efd292','#c08e48',56,.42,.3,.55,warp=.3);ts.save('wood/tsuge.webp',quality=95)
    wa=make(23,'#a87a57','#8a5f42','#3f2416',120,.55,.34,.8,.045,warp=.36);wa.save('wood/walnut.webp',quality=95)
    ro=make(31,'#8f4a33','#74392a','#35170f',60,.45,.34,.8,.045,warp=.34);ro.save('wood/rosewood.webp',quality=95)
    ma=make(41,'#f3dfb8','#e8cb97','#bf9156',60,.52,.32,.6,.03,warp=.34);ma.save('wood/maple.webp',quality=95)
