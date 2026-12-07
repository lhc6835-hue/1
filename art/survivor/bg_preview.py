"""배경마다 그 지역 보스와 잡몹 10마리를 실제 크기로 올려서 튀는지 확인하는 미리보기.
python3 art/survivor/bg_preview.py -> out/backgrounds/preview_<지역>.png, preview.png(모아보기)"""
import os, json, glob, random
from PIL import Image
HERE=os.path.dirname(os.path.abspath(__file__)); OUT=os.path.join(HERE,'out','backgrounds')+'/'
TAG={'slime_horror':'slime','rock_golem':'rock','dark_knight':'dark','fire_demon':'fire','abyss_spawn':'abyss','aqua_mech':'mech','gold_demon':'gold','ice_golem':'ice'}
meta=json.load(open(OUT+'backgrounds.json'))
if 'snowfield' not in meta and os.path.exists(OUT+'snowfield.png'):
    meta['snowfield']=dict(name='서리 묘원',boss='ice_golem',file='snowfield.png',horizon=71)
tiles=[]
for key,m in meta.items():
    bg=Image.open(OUT+m['file']).convert('RGBA'); W,H=bg.size
    boss=Image.open(glob.glob(os.path.join(HERE,'out','bosses_pixel','png',f"*_{m['boss']}.png"))[0]).convert('RGBA')
    mins=sorted(glob.glob(os.path.join(HERE,'out','minions','png',f"*_{TAG[m['boss']]}_*.png")))
    rnd=random.Random(1); gy=m['horizon']+6
    bg.alpha_composite(boss,(W//2-boss.width//2, gy+(H-gy)//2-boss.height//2))
    pts=[]
    for i,p in enumerate(mins):
        s=Image.open(p).convert('RGBA')
        for _ in range(50):
            x=rnd.randint(4,W-20); y=rnd.randint(gy,H-18)
            if abs(x-W//2)<34 and abs(y-(gy+(H-gy)//2))<30: continue
            if all(abs(x-a)>18 or abs(y-b)>18 for a,b in pts): break
        pts.append((x,y)); bg.alpha_composite(s,(x,y))
    bg=bg.convert('RGB'); bg.resize((W*3,H*3),0).save(OUT+f'preview_{key}.png'); tiles.append(bg.resize((W*2,H*2),0))
cols=2; tw,th=tiles[0].size; th=max(t.size[1] for t in tiles)
sheet=Image.new('RGB',(tw*cols,th*((len(tiles)+1)//2)),(20,16,18))
for i,t in enumerate(tiles): sheet.paste(t,((i%cols)*tw,(i//cols)*th))
sheet.save(OUT+'preview.png')
