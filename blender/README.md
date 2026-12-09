# 블렌더 캐릭터 만들기

`build_character.py` 가 캐릭터 몸·얼굴·머리와 대표 옷, 뼈대, 동작을 만들어 `character.glb` 로 내보낸다.
`shrink_glb.js` 가 그 파일을 웹용으로 줄인다 (법선 제거, 뼈 가중치 1바이트화).

## 다시 만들기

```
cd ~/weather-outfit-3d/blender
blender -b --python build_character.py -- character.raw.glb [미리보기폴더]
node shrink_glb.js character.raw.glb ../character.glb
```

- 준비물: Blender 5.x (`brew install --cask blender`), Node.js
- 미리보기폴더를 주면 Workbench 로 6장 렌더링한다 (옷 조합 + 동작).
- 걸리는 시간: 약 1~2분.

## 들어 있는 것

- 몸: Body_*(부위별로 나뉜 뼈대 스킨: Hip·Waist·Chest·Shoulder·Collar·Neck, 팔·다리 마디별), Head·Eyes·Eyes_Happy·Eye_Shine·Mouth_Smile·Mouth_Open·Mouth_O·Cheeks(머리뼈에 붙음)
- 머리: Hair_Cap(정수리, 공통), Hair_Bangs(앞머리, 모자·레인코트 모자를 쓰면 숨김), Hair_Long(여성), Hair_Short(남성), Hair_Bob(중성)
- 옷: Cloth_Tee, Cloth_Long, Cloth_Turtle, Cloth_Jacket, Cloth_LongPad(+_Fur), Cloth_Raincoat(+_Hood),
  Cloth_Pants, Cloth_Shorts, Cloth_Skirt, Cloth_Sneakers(+_Sole), Cloth_Boots, Cloth_Beanie(+_Pom), Cloth_Scarf, Cloth_Scarf_Out(패딩·코트 위에 두르는 목도리), Cloth_Mask(쓰면 입·볼터치 숨김)
- 동작: Idle, Wave(안녕), Happy(웃기), Walk(걷기), Shiver(추울 때), Hot(더울 때), Umbrella(우산)

## 주의

- 오브젝트 이름이 페이지 코드(`index.html` 의 `BLMAP`)와 연결되어 있다. 이름을 바꾸면 페이지도 같이 고친다.
- 옷을 늘리면 파일이 커진다. 지금 약 2.7MB.
- 페이지는 `character.glb` 를 같은 폴더에서 불러온다. 내 컴퓨터에서 파일을 더블클릭해 열면(file://) 불러오지 못하고 기본 캐릭터로 보인다.

## 옷 겹침 처리 (뚫림 방지)

- 옷은 가장 가까운 몸 정점의 뼈 가중치를 따라가서 몸과 같이 움직인다 (소매·치맛단은 뼈 거리 기준).
- 바깥 옷은 같이 입을 수 있는 안쪽 옷과 몸보다 항상 바깥에 오도록 부드럽게 부풀린다 (`inflate`).
- 각 옷에 `hides` 목록(glTF extras)이 붙는다: 그 옷이 완전히 덮는 몸 부위와 안쪽 옷. 페이지는 입은 옷들의 `hides` 를 모아 숨긴다.
  예: 코트·롱패딩 → 치마·반팔·긴팔 숨김, 자켓 → 반팔·긴팔 숨김.
- 검사: `CHECK=1 blender -b --python build_character.py -- out.glb` 로 조합 × 동작별 뚫림 수를 출력한다 (참고용, 최종 확인은 그림으로).

## 추가된 옷 (2026-12-09)

- `Cloth_Tank` 나시, `Cloth_Blouse` 블라우스(퍼프 소매 + 목둘레 카라), `Cloth_Bib` 멜빵(가슴판·어깨끈, `Cloth_Shorts` 와 같이 = 멜빵바지).
- `Cloth_Mask` 는 얼굴 앞 타원면 위 매끈한 격자로 만든다 (머리보다 바깥, 위 가장자리는 입 위·눈 밑). 페이지는 마스크를 쓰면 입·볼을 숨긴다.
- 몸통은 어깨~엉덩이 폭이 같은 모서리 둥근 상자(`rbox`), 다리는 허벅지가 불룩하지 않은 곧은 기둥 (굴곡 없는 3D 캐릭터 참고).

## 겉옷 (2026-12-09)

겉옷마다 몸판과 장식을 따로 만든다. 장식은 겉옷을 부풀린 뒤 그 표면 위에 얹는다 (`decal`·`buttons`·`strip`·`belt`).

| 겉옷 | 메시 |
|---|---|
| 코트 | `Cloth_Coat` + `Cloth_Coat_Lapel`(깃) + `Cloth_Coat_Btn`(두 줄 단추) |
| 트렌치코트 | 코트 + `Cloth_Trench_Belt`(허리끈) + `Cloth_Trench_Tie`(매듭·늘어진 끈) |
| 숏패딩 | `Cloth_ShortPad`(엉덩이 길이, 촘촘한 누빔, 높은 칼라) + `Cloth_ShortPad_Zip` |
| 롱패딩 | `Cloth_LongPad` + `Cloth_LongPad_Fur` + `Cloth_LongPad_Zip` |
| 자켓 | `Cloth_Jacket` + `Cloth_Jacket_Lapel` + `Cloth_Jacket_Btn` |
| 가디건 | `Cloth_Jacket` + `Cloth_Cardigan_Btn`(단추 다섯 개), 페이지에서 니트 질감 |
| 바람막이 | `Cloth_Jacket` + `Cloth_Wind_Zip` + `Cloth_Wind_Collar`(칼라·접힌 후드), 페이지에서 반짝이는 질감 |
| 레인코트 | `Cloth_Raincoat` + `Cloth_Raincoat_Hood` + `Cloth_Rain_Btn` |

페이지 색: `_Btn` 은 옷 색을 어둡게, `_Zip` 은 은색, `_Lapel`·`_Belt`·`_Tie` 는 옷 색보다 조금 어둡게.
