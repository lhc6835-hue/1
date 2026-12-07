"""AI 눈밭 배경(ref/snowfield_ai.png)을 240x160 픽셀아트로 다시 찍어요.
python3 art/survivor/pixelize_bg.py -> art/survivor/out/backgrounds/snowfield.png (1x), snowfield_x4.png

- 칸 샘플링: 원본 1536x1024를 240x160 칸으로 나눠 칸 가운데의 중앙값을 그 칸 색으로 써요
- 하늘: 줄마다 중앙값을 3차 곡선으로 맞춰서, 줄마다 다른 색의 매끄러운 세로 그라데이션으로 칠해요
  (열마다 위에서 내려오며 산 능선을 찾고, 능선 높이는 이웃 열과 맞춰 매끄럽게 보정해요. 구름·별은 따로 남겨요)
- 나머지(구름, 별, 산, 눈밭, 풀): 가장 먼 색부터 고르는 k-평균으로 16색, 외톨이 중간색 칸 정리
"""
import numpy as np, os
from PIL import Image
HERE=os.path.dirname(os.path.abspath(__file__))
SRC=os.path.join(HERE,'ref','snowfield_ai.png'); OUT=os.path.join(HERE,'out','backgrounds')+'/'

a=np.asarray(Image.open(SRC).convert('RGB')).astype(float)
H0,W0,_=a.shape; W,H=240,160; px=W0/W; py=H0/H
cell=np.zeros((H,W,3))
for r in range(H):
    for c in range(W):
        xa=int(c*px+px*.3); xb=int(c*px+px*.7)+1; ya=int(r*py+py*.3); yb=int(r*py+py*.7)+1
        cell[r,c]=np.median(a[ya:yb,xa:xb].reshape(-1,3),0)

TH=10
c=cell; H,W,_=c.shape
# 1) 하늘 그라데이션: 줄마다 중앙값 -> 매끄러운 곡선(3차)으로 맞추기
rows=np.arange(0,46); med=np.array([np.median(c[r],0) for r in rows])
lum=c.sum(2)
# 지평선(눈밭 시작) 찾기: 줄 평균 밝기가 급격히 오르는 곳
rl=lum.mean(1); horizon=int(np.argmax(np.diff(rl[40:100]))+41)
print('horizon',horizon)
coef=[np.polyfit(rows,med[:,k],3) for k in range(3)]
grad=np.array([[np.polyval(coef[k],r) for k in range(3)] for r in range(horizon)])
# 열마다 위에서 내려오며 산 능선 찾기: 그라데이션보다 확실히 어두운 칸이 3줄 이어지면 산
gl=grad.sum(1)
sky=np.zeros((H,W),bool)
tops=np.full(W,horizon)
for x in range(W):
    for r in range(horizon-2):
        if all((np.sqrt(((c[r+k,x]-grad[r+k])**2).sum())>TH*1.2 and lum[r+k,x] < gl[r+k]+6) for k in range(3)): tops[x]=r; break
from scipy.ndimage import median_filter
tops=np.minimum(tops, median_filter(tops,size=11,mode='nearest'))
for x in range(W):
    top=tops[x]
    for r in range(top):
        sky[r,x] = lum[r,x] < gl[r]+TH*2.5   # 구름·별(밝은 칸)은 하늘에서 빼요
# 2) 나머지 색 줄이기
X=c[~sky]
def km(X,k,merge,it=30):
    C=[X[np.argmin(X.sum(1))]]
    for _ in range(k-1):
        d=np.min(((X[:,None]-np.array(C)[None])**2).sum(2),1); C.append(X[d.argmax()])
    C=np.array(C,float)
    for _ in range(it):
        lab=((X[:,None]-C[None])**2).sum(2).argmin(1)
        for j in range(len(C)):
            if (lab==j).any(): C[j]=X[lab==j].mean(0)
    while True:
        D=np.sqrt(((C[:,None]-C[None])**2).sum(2)); np.fill_diagonal(D,1e9)
        i,j=np.unravel_index(D.argmin(),D.shape)
        if D[i,j]>merge: break
        C=np.delete(C,j,0)
        lab=((X[:,None]-C[None])**2).sum(2).argmin(1)
        for t in range(len(C)):
            if (lab==t).any(): C[t]=X[lab==t].mean(0)
    return C
C=km(X,22,11)
lab=np.full((H,W),-1)
idx=((c[~sky][:,None]-C[None])**2).sum(2).argmin(1); lab[~sky]=idx
# 3) 외톨이 정리 (하늘 위 별처럼 대비 큰 점은 보존)
for _ in range(2):
    l2=lab.copy()
    for y in range(H):
        for x in range(W):
            if lab[y,x]<0: continue
            nb=[lab[yy,xx] for yy in range(max(0,y-1),min(H,y+2)) for xx in range(max(0,x-1),min(W,x+2)) if (yy,xx)!=(y,x)]
            if lab[y,x] in nb: continue
            vals=[v for v in nb if v>=0]
            if len(vals)<5: continue
            mode=max(set(vals),key=vals.count)
            if np.sqrt(((C[lab[y,x]]-C[mode])**2).sum())<40: l2[y,x]=mode
    lab=l2
img=np.zeros((H,W,3))
for r in range(H):
    img[r][sky[r]]=grad[min(r,horizon-1)]
for j in range(len(C)): img[lab==j]=C[j]
img=np.round(img).clip(0,255).astype(np.uint8)
os.makedirs(OUT,exist_ok=True)
Image.fromarray(img).save(OUT+'snowfield.png'); Image.fromarray(img).resize((W*4,H*4),0).save(OUT+'snowfield_x4.png')
print('colors (non-sky)',len(C),'sky rows',horizon, 'total unique', len({tuple(p) for p in img.reshape(-1,3)}))
