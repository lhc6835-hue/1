"""어스름 황야 빌드: 스프라이트(art/survivor/out/anim) + 폰트(Galmuri11, 쓰는 글자만) + game.js -> dist/index.html 한 파일.
python3 survivor/build.py   (fonttools, brotli 필요: pip install fonttools brotli)
"""
import base64, glob, io, json, os, re, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HERE = os.path.join(ROOT, 'survivor')
ANIM = os.path.join(ROOT, 'art', 'survivor', 'out', 'anim')

def b64(data): return base64.b64encode(data).decode()

def subset_font(path, text):
    from fontTools import subset
    from fontTools.ttLib import TTFont
    font = TTFont(path)
    opts = subset.Options(); opts.flavor = 'woff2'; opts.layout_features = ['*']
    sub = subset.Subsetter(opts); sub.populate(text=text); sub.subset(font)
    buf = io.BytesIO(); font.flavor = 'woff2'; font.save(buf)
    return buf.getvalue()

def main():
    # 스프라이트가 최신인지 먼저 다시 생성
    subprocess.run([sys.executable, 'sprites.py'], cwd=os.path.join(ROOT, 'art', 'survivor'), check=True)
    subprocess.run([sys.executable, 'anim.py'], cwd=os.path.join(ROOT, 'art', 'survivor'), check=True, stdout=subprocess.DEVNULL)
    sprites = {}
    for png in sorted(glob.glob(os.path.join(ANIM, '*.png'))):
        key = os.path.basename(png)[:-4]
        meta = json.load(open(png[:-4] + '.json', encoding='utf-8'))
        sprites[key] = {'src': 'data:image/png;base64,' + b64(open(png, 'rb').read()), 'meta': meta}
    html = open(os.path.join(HERE, 'index.html'), encoding='utf-8').read()
    game = open(os.path.join(HERE, 'game.js'), encoding='utf-8').read()
    text = ''.join(sorted(set(html + game + ''.join(m['meta']['name'] for m in sprites.values())
                              + ''.join(chr(c) for c in range(32, 127)) + '…→·')))
    fonts = os.path.join(ROOT, 'assets', 'fonts')
    reg = subset_font(os.path.join(fonts, 'Galmuri11.woff2'), text)
    bold = subset_font(os.path.join(fonts, 'Galmuri11-Bold.woff2'), text)
    assets = 'window.ASSETS=' + json.dumps({'sprites': sprites}, ensure_ascii=False) + ';'
    html = (html.replace('/*FONT_REG*/', 'data:font/woff2;base64,' + b64(reg))
                .replace('/*FONT_BOLD*/', 'data:font/woff2;base64,' + b64(bold))
                .replace('/*ASSETS*/', assets)
                .replace('/*GAME*/', game.replace('</script', '<\\/script')))
    os.makedirs(os.path.join(HERE, 'dist'), exist_ok=True)
    out = os.path.join(HERE, 'dist', 'index.html')
    open(out, 'w', encoding='utf-8').write(html)
    print(f'{out}: {len(html)//1024} KB (폰트 {len(reg)//1024}+{len(bold)//1024} KB, 글자 {len(text)}자)')

if __name__ == '__main__':
    main()
