"""AI로 만든 보스 그림(ref/bosses_ai_*.webp)을 진짜 픽셀아트로 다시 찍어요.
python3 art/survivor/pixelize.py -> art/survivor/out/bosses_pixel/

1) 칸 간격 찾기: 경계선 기울기가 가장 잘 맞는 간격(약 15.2px)과 시작점을 보스마다 찾아요
2) 칸 샘플링: 칸 가운데 40% 영역의 중앙값 = 그 칸의 색 (테두리 번짐 무시)
3) 색 정리: 가장 먼 색부터 고르는 k-평균 + 비슷한 색 합치기, 거의 검정은 팩 최암색 #261b1d
4) 뭉개진 픽셀 정리: 같은 색 이웃이 없는 중간색 외톨이 칸은 주변 최빈색으로 (눈처럼 대비 큰 칸은 보존)
5) 워터마크 제거, 그림자는 팩 규칙(발밑 2줄, #5d4249)으로 새로 깔기
6) 손질: FIX 표의 색 바꾸기
"""
import numpy as np, json, os, shutil, zipfile
from PIL import Image, ImageDraw
from scipy import ndimage
HERE=os.path.dirname(os.path.abspath(__file__))
R=os.path.join(HERE,'ref')+'/'
OUT=os.path.join(HERE,'out','bosses_pixel')+'/'
TMP=OUT+'_work/'
os.makedirs(TMP,exist_ok=True)

# ---- 1) 칸 간격 ----
names=[['ice_golem','slime_horror','rock_golem','dark_knight'],['fire_demon','abyss_spawn','aqua_mech','gold_demon']]
res={}
for fi,f in enumerate(['bosses_ai_1.webp','bosses_ai_2.webp']):
    a=np.asarray(Image.open(R+f).convert('RGB')).astype(float)
    H,W,_=a.shape
    bg=np.median(a[5:40,5:40].reshape(-1,3),axis=0)
    diff=np.abs(a-bg).sum(2)
    for q in range(4):
        x0=(q%2)*W//2; y0=(q//2)*H//2
        sub=diff[y0:y0+H//2, x0:x0+W//2].copy()
        sub[-120:, -200:] = 0 if q in (1,3) else sub[-120:, -200:]  # 워터마크 제거
        m=sub>40
        ys,xs=np.where(m)
        bx0,bx1,by0,by1=xs.min(),xs.max(),ys.min(),ys.max()
        crop=a[y0+by0-20:y0+by1+20, x0+bx0-20:x0+bx1+20]
        def fit(axis):
            g=np.abs(np.diff(crop,axis=axis)).sum(2).sum(axis=1-axis)
            best=(0,0,0)
            for p in np.arange(14.0,16.5,0.02):
                for o in np.arange(0,p,0.5):
                    idx=np.round(o+np.arange(0,len(g)/p)*p).astype(int); idx=idx[idx<len(g)]
                    s=g[idx].mean()
                    if s>best[0]: best=(s,p,o)
            return best
        bx=fit(1); by=fit(0)
        p=(bx[1]+by[1])/2
        n=names[fi][q]
        res[n]=dict(file=f, ox=x0+bx0-20, oy=y0+by0-20, w=crop.shape[1], h=crop.shape[0], px=bx[1], py=by[1], offx=bx[2], offy=by[2])
        
json.dump(res,open(TMP+'grid.json','w'),indent=1,default=float)

# ---- 2) 샘플링 ----
G=json.load(open(TMP+'grid.json'))
imgs={f:np.asarray(Image.open(R+f).convert('RGB')).astype(float) for f in ['bosses_ai_1.webp','bosses_ai_2.webp']}
def kmeans(X,k,it=30):
    rng=np.random.default_rng(0)
    # 결정적 초기화: 밝기 분위수
    L=X.sum(1); C=np.array([X[np.argsort(L)[int(i*(len(X)-1)/(k-1))]] for i in range(k)])
    for _ in range(it):
        d=((X[:,None]-C[None])**2).sum(2); lab=d.argmin(1)
        for j in range(k):
            if (lab==j).any(): C[j]=X[lab==j].mean(0)
    return C,lab
out={}
for n,g in G.items():
    a=imgs[g['file']]; bg=np.median(a[5:40,5:40].reshape(-1,3),axis=0)
    px,py=g['px'],g['py']; x0=g['ox']+g['offx']; y0=g['oy']+g['offy']
    cols=int((g['w']-g['offx'])//px); rows=int((g['h']-g['offy'])//py)
    cell=np.zeros((rows,cols,3)); alpha=np.zeros((rows,cols),bool); var=np.zeros((rows,cols))
    for r in range(rows):
        for c in range(cols):
            xa=int(round(x0+c*px+px*.3)); xb=int(round(x0+c*px+px*.7))
            ya=int(round(y0+r*py+py*.3)); yb=int(round(y0+r*py+py*.7))
            blk=a[ya:yb,xa:xb].reshape(-1,3)
            m=np.median(blk,0); cell[r,c]=m; var[r,c]=blk.std(0).sum()
            alpha[r,c]=np.abs(m-bg).sum()>36
    # 잘라내기
    ys,xs=np.where(alpha); cell=cell[ys.min():ys.max()+1, xs.min():xs.max()+1]; alpha=alpha[ys.min():ys.max()+1, xs.min():xs.max()+1]
    np.save(TMP+n+'_cell.npy',cell); np.save(TMP+n+'_alpha.npy',alpha)
    im=np.zeros(alpha.shape+(4,),np.uint8); im[...,:3]=cell.clip(0,255); im[...,3]=alpha*255
    Image.fromarray(im).save(TMP+n+'_raw.png')
    

# ---- 3~5) 색 정리 ----
K={'ice_golem':14,'slime_horror':14,'rock_golem':14,'dark_knight':14,'fire_demon':14,'abyss_spawn':14,'aqua_mech':14,'gold_demon':14}
SH=np.array([0x5d,0x42,0x49],float)
def kmeans(X,k,it=40,merge=22):
    # 가장 먼 점부터 고르는 초기화: 눈처럼 작은 포인트 색이 살아남아요
    C=[X[np.argmin(X@[.3,.59,.11])]]
    for _ in range(k-1):
        d=np.min(((X[:,None]-np.array(C)[None])**2).sum(2),1); C.append(X[d.argmax()])
    C=np.array(C,float)
    for _ in range(it):
        lab=((X[:,None]-C[None])**2).sum(2).argmin(1)
        for j in range(len(C)):
            if (lab==j).any(): C[j]=X[lab==j].mean(0)
    # 비슷한 색 합치기
    while True:
        D=np.sqrt(((C[:,None]-C[None])**2).sum(2)); np.fill_diagonal(D,1e9)
        i,j=np.unravel_index(D.argmin(),D.shape)
        if D[i,j]>merge: break
        C=np.delete(C,j,0)
        lab=((X[:,None]-C[None])**2).sum(2).argmin(1)
        for t in range(len(C)):
            if (lab==t).any(): C[t]=X[lab==t].mean(0)
    lab=((X[:,None]-C[None])**2).sum(2).argmin(1)
    # 거의 검정은 팩 최암색으로
    for t in range(len(C)):
        if C[t]@[.3,.59,.11]<28: C[t]=[0x26,0x1b,0x1d]
    return C,lab
for n,k in K.items():
    cell=np.load(TMP+n+'_cell.npy'); al=np.load(TMP+n+'_alpha.npy')
    # 1) 가장 큰 덩어리 + 가까운 조각만 남기기 (워터마크 제거)
    lab,nl=ndimage.label(ndimage.binary_dilation(al,iterations=2))
    sizes=ndimage.sum(al,lab,range(1,nl+1)); keep=1+np.argmax(sizes)
    al=al&(lab==keep)
    H,W=al.shape
    lum=cell@[.3,.59,.11]
    # 2) 그림자: 맨 아래 3줄의 아주 어두운 칸 (몸 아래)
    shadow=np.zeros_like(al)
    for y in range(H-6,H):
        dk=al[y]&(lum[y]<45); x=0
        while x<W:
            if dk[x]:
                e=x
                while e<W and dk[e]: e+=1
                if e-x>=5 or y>=H-2: shadow[y,x:e]=True
                x=e
            else: x+=1
    # 위에 아무것도 없는 어두운 칸(그림자 끝자락)도 그림자
    for _ in range(3):
        for y in range(H-6,H):
            for x in range(W):
                if al[y,x] and not shadow[y,x] and lum[y,x]<45 and (y==0 or not al[y-1,x] or shadow[y-1,x]):
                    shadow[y,x]=True
    body=al&~shadow
    X=cell[body]; C,lb=kmeans(X,k)
    q=np.full((H,W),-1); q[body]=lb
    # 3) 외톨이 중간색 정리: 같은 색 8이웃이 없고, 이웃 최빈색과 밝기 차가 작으면 최빈색으로
    for _ in range(2):
        q2=q.copy()
        for y in range(H):
            for x in range(W):
                if q[y,x]<0: continue
                nb=[q[yy,xx] for yy in range(max(0,y-1),min(H,y+2)) for xx in range(max(0,x-1),min(W,x+2)) if (yy,xx)!=(y,x)]
                if q[y,x] in nb: continue
                vals=[v for v in nb if v>=0]
                if len(vals)<3: q2[y,x]=-1 if len(vals)<2 else q[y,x]; continue
                mode=max(set(vals),key=vals.count)
                if np.sqrt(((C[q[y,x]]-C[mode])**2).sum())<90: q2[y,x]=mode
        q=q2
    # 그림자 행: 팩 규칙대로 한 색, 몸 바로 아래 줄로 정리
    img=np.zeros((H,W,4),np.uint8)
    for j in range(len(C)):
        img[q==j,:3]=C[j]; img[q==j,3]=255
    # 그림자 새로 깔기: 발 너비 +2칸, 아래 줄은 양쪽 1칸씩 좁게 (팩 규칙)
    bodym=img[...,3]>0
    Lb=max(y for y in range(H) if bodym[y].any())
    fx=np.where(bodym[Lb-1:Lb+1].any(0))[0]
    img=np.concatenate([img,np.zeros((3,W,4),np.uint8)],0)
    for y,(a,b) in ((Lb+1,(fx.min()-2,fx.max()+2)),(Lb+2,(fx.min(),fx.max()))):
        for x in range(max(0,a),min(W,b+1)):
            if img[y,x,3]==0: img[y,x,:3]=SH; img[y,x,3]=255
    # 발 줄 양옆 빈칸도 그림자 (발이 그림자 위에 서 있게)
    for x in range(max(0,fx.min()-3),min(W,fx.max()+4)):
        if img[Lb,x,3]==0 and fx.min()-3<=x<=fx.max()+3 and (x<fx.min() or x>fx.max()): pass
    ys,xs=np.where(img[...,3]>0)
    img=img[ys.min():ys.max()+1, xs.min():xs.max()+1]
    Image.fromarray(img).save(TMP+n+'_q.png')
    np.save(TMP+n+'_pal.npy',C)
    

# ---- 6) 손질 + 내보내기 ----
FIX = {  # 보스: {원래색: 바꿀색}
    'fire_demon': {'54222c': '730e1f'},
    'rock_golem': {'34241c': '52270f', '553923': '52270f'},
    'slime_horror': {'4d6764': '598762', '3a835a': '198b4e'},
    'abyss_spawn': {'6a2893': '4f1675', 'b649c4': 'c856da'},
    'aqua_mech': {'18a3bc': '1283a8'},
}
NAMES = {'ice_golem': ('얼음 골렘', '가시 돋친 얼음 덩어리 거인'), 'slime_horror': ('점액 공포체', '보라 촉수가 섞인 녹색 점액 괴물'),
         'rock_golem': ('용암 바위 골렘', '갈라진 틈으로 용암이 흐르는 바위 거인'), 'dark_knight': ('암흑 기사', '그림자가 흩날리는 뿔 투구의 기사'),
         'fire_demon': ('화염 마신', '불길에 휩싸인 근육질 악마'), 'abyss_spawn': ('심연의 눈알 괴수', '눈이 여럿 달린 보라 촉수 괴수'),
         'aqua_mech': ('청색 강철 거신', '집게 손의 중장갑 로봇'), 'gold_demon': ('황금 마왕', '날개와 큰 뿔, 황금 검의 마왕')}
ORDER = ['ice_golem', 'slime_horror', 'rock_golem', 'dark_knight', 'fire_demon', 'abyss_spawn', 'aqua_mech', 'gold_demon']
os.makedirs(OUT + 'png', exist_ok=True); os.makedirs(OUT + 'png_x4', exist_ok=True)
cat = []
for i, n in enumerate(ORDER, 1):
    a = np.asarray(Image.open(TMP + n + '_q.png')).copy()
    for src_c, dst_c in FIX.get(n, {}).items():
        sc = [int(src_c[k:k + 2], 16) for k in (0, 2, 4)]; dc = [int(dst_c[k:k + 2], 16) for k in (0, 2, 4)]
        m = (a[..., 0] == sc[0]) & (a[..., 1] == sc[1]) & (a[..., 2] == sc[2]) & (a[..., 3] > 0)
        a[m, :3] = dc
    im = Image.fromarray(a); fn = f'{i:02d}_{n}.png'
    im.save(OUT + 'png/' + fn); im.resize((im.width * 4, im.height * 4), Image.NEAREST).save(OUT + 'png_x4/' + fn)
    pal = sorted({'#%02x%02x%02x' % tuple(p[:3]) for p in a.reshape(-1, 4) if p[3]})
    cat.append({'no': i, 'id': n, 'name': NAMES[n][0], 'description': NAMES[n][1], 'width': im.width, 'height': im.height,
                'png': 'png/' + fn, 'anchor': {'x': 0.5, 'y': round((im.height - 1.5) / im.height, 4)}, 'palette': pal})
json.dump({'count': len(cat), 'bosses': cat}, open(OUT + 'bosses_pixel.json', 'w'), ensure_ascii=False, indent=1)
# 미리보기: 원본(축소) | 변환 결과
from zombies import font
S = 6; f = font(11); cw = 60 * S; chh = 46 * S + 24
pv = Image.new('RGBA', (cw * 4, chh * 2), (128, 107, 116, 255)); d = ImageDraw.Draw(pv)
for k, c in enumerate(cat):
    im = Image.open(OUT + c['png']); im = im.resize((im.width * S, im.height * S), Image.NEAREST)
    x = (k % 4) * cw; y = (k // 4) * chh
    pv.paste(im, (x + (cw - im.width) // 2, y + chh - 24 - im.height), im)
    d.text((x + 8, y + chh - 20), f"{c['no']:02d} {c['name']}  {c['width']}x{c['height']}", font=f, fill=(242, 230, 232, 255))
pv.save(OUT + 'preview.png')
shutil.rmtree(TMP)
print('변환 완료 ->', OUT)
