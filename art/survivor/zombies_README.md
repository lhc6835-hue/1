# 좀비 200종 스프라이트 팩

어스름 황야 픽셀 스타일(외곽선 없는 치비, 레퍼런스 팔레트)로 만든 좀비 200종이에요.
모든 이미지는 **1배 크기, 투명 배경 PNG**예요. 게임에서 정수배로 키우고 **최근접(nearest) 필터**로 그려야 선명해요.

## 폴더
| 파일 | 내용 |
|---|---|
| `png/NNN_id.png` | 종마다 기본 프레임 1장 (아이콘, 도감용) |
| `strips/NNN_id.png` | 종마다 모든 프레임을 가로로 이어 붙인 시트 |
| `strips/NNN_id.json` | 그 시트의 프레임 크기, 기준점, 동작별 프레임 순서와 시간 |
| `zombies_atlas.png` / `.json` | 200종 전체를 한 장에 담은 아틀라스. **PixiJS / Phaser의 JSON Hash 형식**이고 `animations`도 들어 있어요 |
| `zombies.json` | 전체 카탈로그 (이름, 분류, 크기, 설명, 동작 정보) |
| `preview.png` | 전체 미리보기 (4배, 이름 포함) |

## 동작
모든 종에 `idle`, `walk`, `hit` 세 동작이 있어요. `hit`의 첫 프레임은 흰색 플래시예요.
`ms`는 프레임마다의 표시 시간(밀리초)이에요.

```json
"animations": {
  "idle": { "frames": [0, 1], "ms": [420, 420] },
  "walk": { "frames": [2, 0, 3, 0], "ms": [120, 120, 120, 120] },
  "hit":  { "frames": [4, 0], "ms": [70, 130] }
}
```
- 모든 스프라이트는 **오른쪽을 보는 기준**이에요. 왼쪽으로 갈 땐 좌우 반전해요.
- 기준점(`anchor`)은 발밑 그림자 위치예요 (`x = 폭/2`, `y = 높이-2`). 이 점을 캐릭터의 바닥 좌표에 맞추면 크기가 다른 종도 같은 땅을 밟아요.
- 프레임 크기는 종마다 달라요. 보통 16×12 안팎, 아이·동물은 더 작고, 비대·거인은 더 커요.

## 엔진별 사용 예

**Phaser 3**
```js
this.load.atlas('zombies', 'zombies_atlas.png', 'zombies_atlas.json');
// 동작 만들기: 프레임 이름은 `${id}_${번호}`
this.anims.create({ key: 'police_walk', frames: [2,0,3,0].map(i => ({ key: 'zombies', frame: `police_${i}` })), frameRate: 8, repeat: -1 });
```

**PixiJS**
```js
const sheet = await PIXI.Assets.load('zombies_atlas.json');
const z = new PIXI.AnimatedSprite(sheet.animations['police_walk']);
z.texture.baseTexture.scaleMode = PIXI.SCALE_MODES.NEAREST;
```

**Godot / Unity**
`strips/` 시트를 쓰면 편해요. 가로 프레임 수 = `frameCount`, 한 칸 크기 = `frameWidth` × `frameHeight`.
Godot은 `SpriteFrames`에 Hframes로, Unity는 Sprite Editor의 Grid By Cell Size로 자르면 돼요. 필터는 Point(최근접)로 두세요.

## 분류
- 기본 6 · 원소 30 · 직업 76 · 역사·판타지 45 · 이벤트 10 · 변이체 27 · 동물 6
- 101~200번 정의는 `zombies2.py`에 있어요. 새 형태: 고깃덩어리(blob), 키다리(tall), 고양이(cat), 곰(bear, 20px 폭), 뱀(snake)
- `size`: `small`(아이, 머리, 동물), `normal`, `large`(비대, 거인)

다시 만들기: `python3 art/survivor/zombies.py`
