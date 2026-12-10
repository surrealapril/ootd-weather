# 블렌더 캐릭터 만들기

`build_character.py` 가 캐릭터 몸·얼굴·머리와 대표 옷, 뼈대, 동작을 만들어 `character.glb` 로 내보낸다.
`shrink_glb.js` 가 그 파일을 웹용으로 줄인다 (법선 제거, 뼈 가중치 1바이트화, meshopt 압축. 압축기는 `lib/meshopt_encoder.js` 로 들어 있어 따로 설치하지 않는다).

## 다시 만들기

```
cd ~/SPOTV/Project/etc/ootd-weather/blender
blender -b --python build_character.py -- character.raw.glb [미리보기폴더]
node shrink_glb.js character.raw.glb ../character.glb
```

- 준비물: Blender 5.x (`brew install --cask blender`), Node.js
- 미리보기폴더를 주면 Workbench 로 6장 렌더링한다 (옷 조합 + 동작).
- 걸리는 시간: 약 1~2분.

## 들어 있는 것

- 몸: Body_*(부위별로 나뉜 뼈대 스킨: Hip·Waist·Chest·Shoulder·Collar·Neck, 팔·다리 마디별), Head·Eyes·Eyes_Happy·Eye_Shine·Mouth_Smile·Mouth_Open·Mouth_O·Cheeks(머리뼈에 붙음)
- 머리: Hair_Cap(정수리, 공통) + 앞머리 하나(Hair_Bangs 있음, Hair_BangsHalf 반쪽, Hair_BangsNone 없음. 비니·레인코트 모자를 쓰면 숨김) + 길이 하나(Hair_Bob 턱선, Hair_Long 어깨, Hair_Waist 허리). 허리 길이는 겉옷 두께별로 Hair_WaistOut(겉옷)·Hair_WaistPad(패딩)가 따로 있고, 등뼈를 따라 움직인다. 목도리를 하면 Hair_Bob 을 쓴다. 복셀 변환 없이 격자 곡면으로 만들어 가장자리가 매끈하다
- 옷: Cloth_Tee, Cloth_Long, Cloth_Turtle, Cloth_Jacket, Cloth_LongPad(+_Fur), Cloth_Raincoat(+_Hood),
  Cloth_Pants, Cloth_Shorts, Cloth_Skirt, Cloth_Sneakers(+_Sole), Cloth_Boots, Cloth_Beanie(+_Pom), Cloth_Scarf, Cloth_Scarf_Out(패딩·코트 위에 두르는 목도리), Cloth_Mask(쓰면 입·볼터치 숨김)
- 동작: Idle, Wave(안녕), Happy(웃기), Walk(걷기), Shiver(추울 때), Hot(더울 때), Umbrella(우산), Cough(너무 추울 때 콜록콜록), Headache(미세먼지로 머리 아플 때). 사진 포즈는 PoseV·PoseHip·PoseHeart·PoseCheek·PoseCheer·PoseThink (소품 Pose_V 손가락, Pose_Heart 하트, 윙크 Eyes_Wink·Shine_Wink)
- 우산: 어떤 동작이든 페이지가 오른팔만 Umbrella 자세로 고정한다. 손 위치 `UMB_HAND` 를 바꾸면 js/scene.js 의 `UHAND` 도 같이 바꾼다 (축 순서가 다름: 블렌더 (x, y, z) → 페이지 (x, z, -y)). 모자·머리 높이가 바뀌면 scene.js 의 `TOP`·`HTOP` 도 맞춘다 (빌드 로그의 TOPZ). 우산은 캐릭터 묶음에 붙고, 매 프레임 손 위치로 옮긴다

## 주의

- 오브젝트 이름이 페이지 코드(`js/data.js` 의 `BLMAP`)와 연결되어 있다. 이름을 바꾸면 페이지도 같이 고친다.
- 옷을 늘리면 파일이 커진다. 지금 약 3.2MB (압축 전 10.5MB, GitHub Pages 에서 실제로 받는 크기는 약 1.7MB). 페이지는 `js/lib/meshopt_decoder.js` 로 압축을 푼다.
- 페이지는 `character.glb` 를 같은 폴더에서 불러온다. 내 컴퓨터에서 파일을 더블클릭해 열면(file://) 불러오지 못하고 기본 캐릭터로 보인다.

## 옷 겹침 처리 (뚫림 방지)

- 옷은 가장 가까운 몸 정점의 뼈 가중치를 따라가서 몸과 같이 움직인다 (치맛단은 뼈 거리 기준, 소매는 팔뼈만).
- 바깥 옷은 같이 입을 수 있는 안쪽 옷과 몸보다 항상 바깥에 오도록 부드럽게 부풀린다 (`inflate`).
- 각 옷에 `hides` 목록(glTF extras)이 붙는다: 그 옷이 완전히 덮는 몸 부위와 안쪽 옷. 페이지는 입은 옷들의 `hides` 를 모아 숨긴다.
  예: 코트·롱패딩 → 치마·반팔·긴팔 숨김, 자켓 → 반팔·긴팔 숨김.
- 검사: `CHECK=1 blender -b --python build_character.py -- out.glb` 로 조합 × 동작별 뚫림 수를 출력한다 (참고용, 최종 확인은 그림으로).

## 추가된 옷 (2026-12-09)

- `Cloth_Tank` 나시, `Cloth_Blouse` 블라우스(퍼프 소매 + 목둘레 카라), `Cloth_Bib` 멜빵(가슴판·어깨끈, `Cloth_Shorts` 와 같이 = 멜빵바지).
- `Cloth_Mask` 는 얼굴 앞 타원면 위 매끈한 격자로 만든다 (머리보다 바깥, 위 가장자리는 입 위·눈 밑). 페이지는 마스크를 쓰면 입·볼을 숨긴다.
- 몸통은 어깨~엉덩이 폭이 같은 모서리 둥근 상자(`rbox`), 다리는 허벅지가 불룩하지 않은 곧은 기둥 (굴곡 없는 3D 캐릭터 참고).

## 겉옷 (2026-12-10)

겉옷·조끼·멜빵은 리메시 없이 곡면 식(`Torso`)으로 바로 만든다. 안에 입는 바지·치마보다 항상 바깥이 되게 단면을 자동으로 키운다. 깃·앞섶·단추·지퍼·허리끈은 같은 곡면 위에 얹어서 겹치거나 뜨지 않는다.

| 옷 | 메시 |
|---|---|
| 코트 | `Cloth_Coat` + `_Inner`(V 사이 안쪽 옷) + `_Lapel`(깃·여밈선) + `_Btn`(두 줄 단추) |
| 트렌치코트 | 코트 + `Cloth_Trench_Belt` + `Cloth_Trench_Tie` |
| 자켓 | `Cloth_Jacket` + `_Inner` + `_Lapel` + `_Btn` |
| 레더자켓 | 자켓 몸판·`_Inner`·`_Lapel` + `Cloth_Leather_Zip`(V 아래부터) |
| 짧은 트렌치 | 자켓 몸판·`_Inner`·`_Lapel` + `Cloth_ShortTrench_Belt`·`_Btn` |
| 가디건 | 자켓 몸판 + `Cloth_Cardigan_Inner`·`_Lapel`(골지 단)·`_Btn` |
| 바람막이·후드집업 | 자켓 몸판 + `Cloth_Wind_Zip` + `Cloth_Wind_Collar` |
| 숏패딩 | `Cloth_ShortPad` + `_Collar` + `_Zip` |
| 롱패딩 | `Cloth_LongPad` + `_Hood` + `_Fur` + `_Zip` |
| 레인코트 | `Cloth_Raincoat` + `_Hood` + `Cloth_Rain_Collar` + `Cloth_Rain_Btn` |
| 조끼 | `Cloth_Vest` + `_Inner` + `_Zip` |

- 깃의 V 아래 끝 높이는 `lapel_bm`·`inner_bm` 의 `zv`. 단추는 그보다 아래에 둔다 (겹치지 않게).
- 페이지 색: `_Inner` 는 입은 상의 색, `_Btn` 은 옷 색을 어둡게, `_Zip` 은 은색, `_Lapel`·`_Belt`·`_Tie` 는 옷 색보다 조금 어둡게.
- 질감: 페이지에서 모든 옷을 무광으로 칠하고 레더자켓만 광택을 준다 (`js/scene.js` 의 `applyBL`).
- 신발(`shoe`)도 부풀리지 않고 모양을 바로 만든다.

## 상의·하의 (2026-12-10)

몸을 본뜨지 않고 옷 모양으로 만든다 (몸의 굴곡이 드러나지 않게).

- 바지(`trousers`): 가랑이(`CROTCH`)까지는 골반 단면(`PEL`) 하나, 그 아래는 그 단면을 둘로 나눈 모양에서 밑단의 타원으로 서서히 바뀐다(`leg_pt`). 통 넓이는 `LEG_PANTS`·`LEG_SHORT` 에서 조절.
- `Cloth_PantsIn` 은 부츠·장화·어그에 넣어 입은 바지. 페이지(`applyBL` 의 `parts`)가 신발을 보고 고른다.
- 바지 장식: `Cloth_Denim_Waist`(허리단·벨트고리·지퍼 덮개·주머니), `Cloth_Denim_Stud`(단추·지퍼, 금색), `_Cuff`(접은 밑단, 옷 색보다 밝게).
- 상의는 `Torso` 로 만든 박스 모양. 밑단 높이 `HEM` 이 바지 허리단 윗부분을 덮는다.
- 원피스는 `Cloth_Dress` 한 벌, 멜빵바지는 `Cloth_Overalls` + `Cloth_Bib`. 겉옷·가디건·조끼를 입으면 페이지가 겉옷에 맞는 조합으로 바꿔 보여 준다.

## 소매 (2026-12-10)

- 몸판은 팔 없는 몸(`SRC_T`)이나 `Torso` 로 만들고, 어깨가 둥글게 닫힌 관(`sleeve_bm`)을 꽂는다. 그래서 어깨·겨드랑이에 잘린 자국이 없다. 상의·겉옷 모두 `outer` 를 쓴다.
- 소매 모양은 옷마다 `dict(off=두께, end=길이(1=팔꿈치, 2=손목), out=팔꿈치 바깥으로, flare=끝 벌어짐, puffy=퍼프, top=어깨 높이)` 로 조절한다.
- `inflate` 는 레깅스·목도리 등에만 쓴다 (소매와 `OUTERS` 목록은 제외).

## 머리·표정·안경·볼캡·남성 (2026-12-10)

- 여성 머리 모양: `Hair_Wave`, `Hair_HushTop`+`Hair_HushLow`, `Hair_Pixie`, `Hair_Pony`, `Hair_PonyLow`, `Hair_Side`, `Hair_Twin`, `Hair_Braid`, `Hair_Buns`, `Hair_TopBun`, `Hair_Bow`, `Hair_Drill`. 머리끈·리본·머리띠는 `Tie_*`. 목록은 `js/data.js` 의 `HSTYLE`.
- 남성: `Head_M`(귀 있는 얼굴), `Eyes_M`·`Shine_M`·`Brow_M`·`Nose_M`, 머리는 `Hair_MCap` 위에 `Hair_MBasic`·`MPart`·`MWolf`(+`MWolfBack`), 따로 쓰는 `Hair_MUp`·`MCrop`·`MCurl`. 목록은 `MSTYLE`. 넓은 상체는 모델이 아니라 페이지가 등뼈를 키워서 만든다 (`js/scene.js`).
- 표정(집 안에서 고름): `Mouth_Flat/Sad/Cry/Angry/Shock/Teeth`, `Brow_Sad/Angry/Up`, `Eyes_Shock`·`Rim_Shock`·`Pupil_Shock`, `Tears`·`Tear_Drop`. 동작은 `Sad`·`Cry`·`Angry`·`Shock` (머리 아픈·덜덜 떠는 표정은 기존 `Headache`·`Shiver`). 조합은 `js/scene.js` 의 `FACE`.
- 안경·선글라스는 `specs(...)` 한 함수로 만든다. 선글라스 알은 `_Lens`(어두움), 안경 알은 `_Glass`(투명).
- 볼캡: `Cloth_Cap`(6조각 + 챙), `_Strap`(뒤 끈), `_Stitch`(박음질 선).
- 목(`Body_Neck`)은 어떤 옷을 입어도 숨기지 않는다. 어깨 윗부분(`Body_Collar`)은 소매 있는 상의를 입으면 숨긴다.
