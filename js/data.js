// 옷·날씨·색 등 고정 데이터


export const ITEMS=[
['cap','볼캡','hat','#8e3b46','17℃ 이상 · 햇빛','햇빛을 가려 얼굴이 덜 타요'],
['bucket','버킷햇','hat','#ffd54f','28℃ 이상','챙이 넓어 목 뒤까지 그늘이 져요'],
['beanie','털모자','hat','#ef5350','0℃ 미만 · 눈','머리로 빠져나가는 열을 막아요'],
['earmuff','귀도리','ear','#f8bbd0','4℃ 이하','찬바람에 귀가 시리지 않게'],
['scarf','목도리','neck','#e53935','8℃ 이하','목만 감싸도 훨씬 따뜻해요'],
['sunglass','선글라스','eyes','#5d4037','맑고 더운 날','강한 햇빛에서 눈을 지켜요'],
['sunsq','네모 선글라스','eyes','#222222','맑고 더운 날','또렷해 보이는 네모난 선글라스'],
['sunbig','왕동그라미 선글라스','eyes','#222222','맑고 더운 날','얼굴이 작아 보이는 큰 선글라스'],
['suncat','캣아이 선글라스','eyes','#ef5350','맑고 더운 날','끝이 살짝 올라간 선글라스'],
['sunavi','보잉 선글라스','eyes','#ffd54f','맑고 더운 날','얇은 금속 테의 선글라스'],
['glsq','네모 안경','eyes','#37474f','언제나','단정한 네모 안경'],
['glround','동그란 안경','eyes','#8d6e63','언제나','얇은 테의 동그란 안경'],
['glbig','왕눈이 안경','eyes','#222222','언제나','알이 아주 큰 안경'],
['glless','무테 안경','eyes','#9e9e9e','언제나','테 없이 가벼운 안경'],
['glhorn','뿔테 안경','eyes','#222222','언제나','두꺼운 테의 안경'],
['mask','마스크','mouth','#ffffff','미세먼지 · 한파','먼지와 찬 공기를 걸러 줘요'],
['gloves','장갑','hands','#8d6e63','4℃ 이하 · 눈','손이 트지 않게'],
['bag','가방','bag','#a1887f','언제나','가볍게 메는 크로스백'],
['umbrella','투톤 우산','held','#ffca28','비 · 장마','두 가지 색이 번갈아 있는 우산'],
['umbsolid','단색 우산','held','#3f5f8f','비 · 장마','깔끔한 한 가지 색 우산'],
['umbclear','투명 우산','held','#ffffff','비 · 장마','앞이 훤히 보이는 깊은 비닐우산'],
['umbdot','물방울 우산','held','#ef5350','비 · 장마','동글동글 물방울무늬 우산'],
['umbline','테두리 우산','held','#80cbc4','비 · 장마','끝에 흰 줄을 두른 우산'],
['parasol','양산','held','#f8bbd0','28℃ 이상 · 맑음','뜨거운 햇빛을 가려 줘요'],
['tee','반팔','top','#ffffff','23℃ 이상','시원하게 한 장'],
['tank','나시','top','#ffffff','28℃ 이상','팔이 드러나 가장 시원해요'],
['blouse','블라우스','top','#fff8e1','23℃ 이상','얇고 하늘하늘한 퍼프 소매'],
['longtee','긴팔티','top','#90caf9','20~22℃','가볍게 팔까지 덮어요'],
['shirt','셔츠','top','#e3f2fd','9~22℃','단정하고 겉옷 안에도 좋아요'],
['sweat','맨투맨','top','#b39ddb','17~19℃','도톰한 면으로 포근하게'],
['hoodie','후드티','top','#9e9e9e','0~16℃','모자가 달려 목까지 따뜻해요'],
['knit','니트','top','#ffe0b2','16℃ 이하','털실이 공기를 품어 따뜻해요'],
['dress','원피스','top','#f48fb1','23℃ 이상','한 벌로 시원하게'],
['cardigan','가디건','mid','#c5e1a5','17~19℃','더우면 벗기 쉬운 겉옷'],
['vest','조끼','mid','#5c6bc0','12~16℃','몸통만 따뜻하게, 팔은 가볍게'],
['jacket','자켓','outer','#6d4c41','12~16℃','봄가을 대표 겉옷'],
['windbreaker','바람막이','outer','#4db6ac','17~19℃ · 바람','얇지만 바람을 막아요'],
['trench','트렌치코트','outer','#d7b98e','9~11℃','허리끈으로 바람을 막는 코트'],
['coat','코트','outer','#455a64','0~8℃','두툼한 울 코트'],
['shortpad','숏패딩','outer','#ffb74d','0~8℃','가볍고 움직이기 편한 패딩'],
['longpad','롱패딩','outer','#263238','0℃ 미만','무릎 아래까지 덮는 한파용'],
['raincoat','레인코트','outer','#ffd54f','비 · 장마','모자 달린 방수 겉옷'],
['hoodzip','후드집업','outer','#9e9e9e','12~19℃','지퍼로 여닫는 모자 달린 겉옷'],
['leather','레더자켓','outer','#2b2b2b','12~16℃','바람을 막는 멋스러운 가죽 자켓'],
['shorttrench','짧은 트렌치','outer','#c9a878','9~14℃','엉덩이 길이의 허리끈 트렌치'],
['shorts','반바지','bottom','#7fa7d9','28℃ 이상','다리가 시원하게'],
['overalls','멜빵바지','bottom','#7fa7d9','23℃ 이상','멜빵 달린 반바지, 귀엽고 시원하게'],
['pants','바지','bottom','#3f5f8f','27℃ 이하','사계절 기본 하의'],
['skirt','치마','bottom','#f06292','언제나','추운 날엔 레깅스와 함께'],
['leggings','레깅스(히트텍)','leg','#37474f','11℃ 이하','안에 입는 얇은 보온층'],
['socks','양말','socks','#ffffff','사계절','땀을 흡수해요'],
['thicksocks','두꺼운 양말','socks','#ef9a9a','4℃ 이하','발끝까지 따뜻하게'],
['sandals','샌들','shoes','#a1887f','28℃ 이상','발이 시원하게'],
['sneakers','운동화','shoes','#f5f5f5','5~27℃','어디든 편하게'],
['slippers','슬리퍼','shoes','#90caf9','28℃ 이상','가볍게 신고 벗어요'],
['loafers','구두','shoes','#3e2723','9~27℃','단정한 단화'],
['ugg','어그','shoes','#c8a27a','4℃ 이하','털이 들어 있어 발이 따뜻해요'],
['boots','부츠','shoes','#6d4c41','8℃ 이하 · 눈','눈길에도 따뜻하게'],
['rainboots','장화','shoes','#ef5350','비 · 장마','물웅덩이도 걱정 없이']
].map(([k,n,s,c,t,w])=>({k,n,s,c,t,w}));
export const IT=Object.fromEntries(ITEMS.map(i=>[i.k,i]));
export const ORDER=['hat','ear','eyes','mouth','neck','top','mid','outer','hands','bag','held','bottom','leg','socks','shoes'];
export const BANDS=[
{min:28,rep:31,n:'푹푹 찌는 날',r:'28℃ 이상',tip:'통풍 잘되는 얇은 옷에 모자나 양산으로 햇빛을 막아요.',A:['tee','shorts','sandals','bucket','sunglass'],B:['dress','sandals','cap','bag'],C:['blouse','shorts','slippers','cap','sunglass'],D:['blouse','overalls','sandals','bucket'],E:['tee','overalls','slippers','cap']},
{min:23,rep:25,n:'더운 날',r:'23~27℃',tip:'반팔에 얇은 바지나 치마. 에어컨이 센 곳엔 얇은 겉옷 하나.',A:['tee','pants','sneakers','cap'],B:['tee','skirt','sandals','bag'],C:['blouse','skirt','loafers','bag'],D:['tee','overalls','sneakers','cap'],E:['blouse','pants','loafers']},
{min:20,rep:21,n:'따뜻한 날',r:'20~22℃',tip:'긴팔 한 장이면 충분해요. 아침저녁엔 살짝 쌀쌀해요.',A:['longtee','pants','sneakers'],B:['shirt','skirt','loafers','bag'],C:['blouse','pants','loafers'],D:['longtee','overalls','sneakers']},
{min:17,rep:18,n:'선선한 날',r:'17~19℃',tip:'맨투맨이나 셔츠에 가벼운 겉옷을 걸쳐요.',A:['sweat','windbreaker','pants','sneakers'],B:['shirt','cardigan','skirt','loafers'],C:['longtee','hoodzip','pants','sneakers'],D:['shirt','vest','pants','loafers']},
{min:12,rep:14,n:'쌀쌀한 날',r:'12~16℃',tip:'니트나 후드티에 자켓이나 조끼로 한 겹 더.',A:['knit','jacket','pants','sneakers'],B:['hoodie','vest','pants','sneakers'],C:['longtee','leather','pants','boots'],D:['sweat','hoodzip','skirt','leggings','sneakers'],E:['shirt','shorttrench','pants','loafers']},
{min:9,rep:10,n:'찬바람 부는 날',r:'9~11℃',tip:'트렌치코트처럼 바람을 막는 겉옷이 필요해요.',A:['shirt','trench','pants','loafers'],B:['knit','trench','skirt','leggings','boots'],C:['knit','shorttrench','pants','sneakers'],D:['hoodie','leather','pants','boots']},
{min:5,rep:7,n:'추운 날',r:'5~8℃',tip:'코트와 목도리. 안에 히트텍을 입으면 든든해요.',A:['knit','coat','pants','boots','scarf'],B:['sweat','shortpad','pants','sneakers'],C:['knit','coat','skirt','leggings','loafers','scarf'],D:['hoodie','shortpad','pants','ugg']},
{min:0,rep:2,n:'많이 추운 날',r:'0~4℃',tip:'패딩에 목도리, 장갑, 귀도리로 꽁꽁 감싸요.',A:['knit','shortpad','pants','ugg','scarf','gloves','earmuff'],B:['hoodie','coat','skirt','leggings','boots','scarf','gloves','beanie'],C:['knit','longpad','pants','ugg','gloves']},
{min:-99,rep:-5,n:'꽁꽁 언 날',r:'0℃ 미만',tip:'롱패딩과 털모자, 장갑까지 단단히 챙겨요.',A:['knit','longpad','pants','boots','scarf','gloves','beanie'],B:['hoodie','longpad','pants','ugg','scarf','gloves','earmuff','mask'],C:['knit','shortpad','pants','ugg','scarf','gloves','beanie']}
];
export const SEASONS=[['spring','봄',15,'sun'],['summer','여름',30,'sun'],['fall','가을',13,'wind'],['winter','겨울',-3,'snow']];
export const WX=[['sun','맑음'],['cloud','흐림'],['wind','바람'],['rain','비'],['storm','폭우·장마'],['snow','눈'],['dust','미세먼지']];
export const WTIP={sun:'',cloud:'해가 없어 실제보다 조금 더 쌀쌀하게 느껴져요.',wind:'바람이 불면 체감 온도가 떨어져요. 날아가는 모자는 두고 가요.',rain:'우산과 젖어도 되는 장화를 챙겨요.',storm:'장마철엔 레인코트와 장화, 빨리 마르는 얇은 옷이 좋아요.',snow:'미끄럽지 않은 부츠와 장갑, 털모자를 챙겨요.',dust:'미세먼지가 많은 날엔 KF94 마스크를 써요.'};
export const SKY={sun:'#8fd3ff',cloud:'#b6c2ce',wind:'#a3dbee',rain:'#8c99a8',storm:'#5d6977',snow:'#cbd8e8',dust:'#d8c69a'};
export const PAL=[['#ffffff','흰색'],['#f3e3c3','베이지'],['#ffd54f','노랑'],['#ffab91','살구'],['#ef5350','빨강'],['#f48fb1','분홍'],['#ce93d8','보라'],['#90caf9','하늘'],['#3f5f8f','남색'],['#80cbc4','민트'],['#8d6e63','갈색'],['#37474f','먹색'],['#a3ad7b','카키'],['#9e9e9e','회색'],['#8e3b46','와인'],['#ffb74d','주황'],['#222222','검정']];
export const SKIN=[['#ffe0c7','밝은 피부'],['#f1c09a','중간 피부'],['#c98c62','갈색 피부'],['#8d5a3b','짙은 피부']];
export const HAIR=[['#3b2a20','흑갈색'],['#6b4226','갈색'],['#c98b4a','밝은 갈색'],['#1d1d24','검정'],['#d9d2c5','은발'],['#e8c27a','금발'],['#b5532f','오렌지 브라운'],['#7d2b3a','와인'],['#e79ab5','핑크'],['#9a86c4','라벤더'],['#5f7fae','애쉬 블루'],['#7fb8a4','민트']];
const ICON={sun:'<g stroke="none">'+[0,45,90,135,180,225,270,315].map(a=>`<path transform="rotate(${a} 12 12)" d="M10.2 5.2Q12 .6 13.8 5.2z" fill="${a%90?'#ffb74d':'#ff9800'}"/>`).join('')+'<circle cx="12" cy="12" r="6.2" fill="#ffd54a"/><circle cx="9" cy="13.6" r="1" fill="#ff8a80"/><circle cx="15" cy="13.6" r="1" fill="#ff8a80"/></g><path d="M8.6 11q1-1.2 2 0M13.4 11q1-1.2 2 0M10.4 13.8q1.6 1.4 3.2 0" stroke="#7a4a12" stroke-width="1.1"/>',cloud:'<path d="M7 18.5h10.5a4 4 0 0 0 .3-8 5.5 5.5 0 0 0-10.6 1.2A3.4 3.4 0 0 0 7 18.5z"/>',wind:'<path d="M3 9h11.5a2.8 2.8 0 1 0-2.8-2.8M3 13h16a2.8 2.8 0 1 1-2.8 2.8M3 17h7"/>',rain:'<path d="M7 14.5h10.5a3.6 3.6 0 0 0 .3-7.2 5 5 0 0 0-9.7 1.1A3.1 3.1 0 0 0 7 14.5z"/><path d="M8 17.5l-1 3M12 17.5l-1 3M16 17.5l-1 3"/>',storm:'<path d="M7 12h10.5a3.6 3.6 0 0 0 .3-7.2 5 5 0 0 0-9.7 1.1A3.1 3.1 0 0 0 7 12z"/><path d="M6 14.5l-1.2 3M9.5 14.5l-1.2 3M13 14.5l-1.2 3M16.5 14.5l-1.2 3M8 19l-.9 2.4M12 19l-.9 2.4M15.5 19l-.9 2.4"/>',snow:'<path d="M7 13.5h10.5a3.6 3.6 0 0 0 .3-7.2 5 5 0 0 0-9.7 1.1A3.1 3.1 0 0 0 7 13.5z"/><path d="M8 17v.01M12 17.5v.01M16 17v.01M10 20.5v.01M14 20.5v.01" stroke-width="2.8"/>',dust:'<path d="M3 8h13M6 12h15M3 16h12"/><path d="M19 8v.01M18 16v.01M3.5 12v.01" stroke-width="2.8"/>'};
export const ico=k=>`<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;
export const BLMAP={parasol:[],sandals:['Cloth_Sandals'],slippers:['Cloth_Slippers'],loafers:['Cloth_Loafers'],ugg:['Cloth_Ugg','Cloth_Ugg_Fur'],hoodzip:['Cloth_Jacket','Cloth_Wind_Zip','Cloth_Wind_Collar'],leather:['Cloth_Jacket','Cloth_Jacket_Inner','Cloth_Jacket_Lapel','Cloth_Leather_Zip'],shorttrench:['Cloth_Jacket','Cloth_Jacket_Inner','Cloth_Jacket_Lapel','Cloth_ShortTrench_Belt','Cloth_ShortTrench_Btn'],cap:['Cloth_Cap','Cloth_Cap_Strap','Cloth_Cap_Stitch'],sunsq:['Cloth_SunSquare','Cloth_SunSquare_Lens'],sunbig:['Cloth_SunBig','Cloth_SunBig_Lens'],suncat:['Cloth_SunCat','Cloth_SunCat_Lens'],sunavi:['Cloth_SunAviator','Cloth_SunAviator_Lens'],glsq:['Cloth_GlassSquare','Cloth_GlassSquare_Glass'],glround:['Cloth_GlassRound','Cloth_GlassRound_Glass'],glbig:['Cloth_GlassBig','Cloth_GlassBig_Glass'],glless:['Cloth_GlassRimless','Cloth_GlassRimless_Glass'],glhorn:['Cloth_GlassHorn','Cloth_GlassHorn_Glass'],bucket:['Cloth_Bucket','Cloth_Bucket_Band'],earmuff:['Cloth_Earmuff'],sunglass:['Cloth_Sunglass','Cloth_Sunglass_Lens'],gloves:['Cloth_Gloves'],vest:['Cloth_Vest','Cloth_Vest_Inner','Cloth_Vest_Zip'],leggings:['Cloth_Leggings'],socks:['Cloth_Socks'],thicksocks:['Cloth_Socks'],tee:['Cloth_Tee','Cloth_Tee_Collar'],tank:['Cloth_Tank'],blouse:['Cloth_Blouse','Cloth_Blouse_Collar'],overalls:['Cloth_Overalls','Cloth_Overalls_Waist','Cloth_Shorts_Cuff','Cloth_Bib','Cloth_Bib_Stud'],dress:['Cloth_Dress','Cloth_Tee_Collar'],longtee:['Cloth_Long','Cloth_Long_Collar'],shirt:['Cloth_Long','Cloth_Shirt_Collar','Cloth_Shirt_Btn'],sweat:['Cloth_Long','Cloth_Long_Collar'],hoodie:['Cloth_Long','Cloth_Long_Collar'],knit:['Cloth_Long','Cloth_Turtle'],cardigan:['Cloth_Jacket','Cloth_Cardigan_Inner','Cloth_Cardigan_Lapel','Cloth_Cardigan_Btn'],jacket:['Cloth_Jacket','Cloth_Jacket_Inner','Cloth_Jacket_Lapel','Cloth_Jacket_Btn'],windbreaker:['Cloth_Jacket','Cloth_Wind_Zip','Cloth_Wind_Collar'],trench:['Cloth_Coat','Cloth_Coat_Inner','Cloth_Coat_Lapel','Cloth_Coat_Btn','Cloth_Trench_Belt','Cloth_Trench_Tie'],coat:['Cloth_Coat','Cloth_Coat_Inner','Cloth_Coat_Lapel','Cloth_Coat_Btn'],shortpad:['Cloth_ShortPad','Cloth_ShortPad_Collar','Cloth_ShortPad_Zip'],longpad:['Cloth_LongPad','Cloth_LongPad_Hood','Cloth_LongPad_Fur','Cloth_LongPad_Zip'],raincoat:['Cloth_Raincoat','Cloth_Raincoat_Hood','Cloth_Rain_Collar','Cloth_Rain_Btn'],pants:['Cloth_Pants','Cloth_Pants_Cuff','Cloth_Denim_Waist','Cloth_Denim_Stud'],shorts:['Cloth_Shorts','Cloth_Shorts_Cuff','Cloth_Denim_Waist','Cloth_Denim_Stud'],skirt:['Cloth_Skirt','Cloth_Skirt_Waist'],sneakers:['Cloth_Sneakers','Cloth_Sneakers_Sole'],boots:['Cloth_Boots'],rainboots:['Cloth_Boots'],beanie:['Cloth_Beanie','Cloth_Beanie_Pom'],scarf:['Cloth_Scarf'],mask:['Cloth_Mask'],umbrella:[],umbsolid:[],umbclear:[],umbdot:[],umbline:[]};
export const WARM={cap:.5,bucket:.5,beanie:2,earmuff:1,scarf:2,sunglass:0,sunsq:0,sunbig:0,suncat:0,sunavi:0,glsq:0,glround:0,glbig:0,glless:0,glhorn:0,mask:.5,gloves:1,bag:0,umbrella:0,umbsolid:0,umbclear:0,umbdot:0,umbline:0,parasol:0,hoodzip:2.5,leather:3,shorttrench:3.5,slippers:0,loafers:1,ugg:2.5,tee:1,tank:.5,blouse:1,longtee:2,shirt:2,sweat:3,hoodie:3.5,knit:4,dress:1,cardigan:2,vest:2,jacket:3,windbreaker:2,trench:4,coat:6,shortpad:7,longpad:9,raincoat:2.5,shorts:.5,overalls:.8,pants:2,skirt:1,leggings:1.5,socks:.5,thicksocks:1,sandals:0,sneakers:1,boots:2,rainboots:1.5};
export const MOOD={good:['딱 좋아요!','날씨에 딱 맞게 입었어요.'],cold:['추워요… 덜덜','옷이 얇아요. 겉옷이나 목도리를 더해 보세요.'],cough:['콜록콜록… 추워요','너무 얇게 입어서 감기 걸리겠어요. 두꺼운 겉옷과 목도리를 챙겨요.'],hot:['더워요… 헥헥','너무 두껍게 입었어요. 한 겹 벗어 보세요.'],wet:['비 맞았어요 ㅠㅠ','우산이나 레인코트가 필요해요.'],dust:['머리 아파요…','미세먼지가 많아요. 마스크를 써 보세요.']};
export const CITIES=[['서울','대한민국',37.5665,126.978],['부산','대한민국',35.1796,129.0756],['제주','대한민국',33.4996,126.5312],['도쿄','일본',35.6762,139.6503],['방콕','태국',13.7563,100.5018],['런던','영국',51.5072,-0.1276],['파리','프랑스',48.8566,2.3522],['뉴욕','미국',40.7128,-74.006],['시드니','오스트레일리아',-33.8688,151.2093],['모스크바','러시아',55.7558,37.6173]];
export const WXN=Object.fromEntries(WX);
/* 머리 모양. 여성은 묶은 머리 등 + 길이·앞머리, 남성은 짧은 머리 */
export const HSTYLE=[['down','푼 머리'],['wave','웨이브'],['hush','허쉬컷'],['pixie','숏컷'],['pony','높은 포니테일'],['ponylow','낮은 포니테일'],['side','옆 포니테일'],['twin','양갈래'],['braid','땋은 머리'],['buns','양쪽 만두머리'],['topbun','똥머리'],['bow','리본 머리'],['drill','롤 머리 + 머리띠']];
export const MSTYLE=[['basic','기본 컷'],['part','가르마 펌'],['up','올린 머리'],['crop','스포츠 컷'],['curl','곱슬 펌'],['wolf','울프컷']];
export const FACES=[['smile','웃는'],['blank','무표정'],['sad','슬픈'],['cry','우는'],['angry','화난'],['pain','머리 아픈'],['cold','덜덜 떠는'],['shock','충격받은']];
export const FONLY=['dress','blouse','skirt'];  // 남성 옷장에는 나오지 않는 옷
export const HLEN=[['chin','턱선'],['mid','어깨'],['waist','허리']],HBANG=[['full','있음'],['half','반쪽'],['none','없음']],BLUSH=[['pink','핑크','#ff8fa8'],['orange','주황','#ff8647']];
/* 랜덤 추천: 옷마다 어울리는 기온 [최저, 최고] 과 자주 나올 색 (없으면 전체 색에서) */
const DENIM=['#3f5f8f','#7fa7d9','#37474f','#f3e3c3','#ffffff','#8d6e63','#a3ad7b','#9e9e9e'],SHOE=['#ffffff','#f3e3c3','#8d6e63','#37474f','#9e9e9e','#8e3b46','#f48fb1','#90caf9'],COATC=['#37474f','#f3e3c3','#8d6e63','#9e9e9e','#3f5f8f','#a3ad7b','#8e3b46','#ffab91','#ffffff'];
export const RANGE={tee:[18,40],tank:[27,40],blouse:[21,40],longtee:[10,23],shirt:[8,24],sweat:[3,19],hoodie:[-20,17],knit:[-20,17],dress:[22,40],cardigan:[12,21],vest:[4,18],
  jacket:[9,18],windbreaker:[11,21],trench:[6,14],coat:[-6,9],shortpad:[-12,8],longpad:[-30,3],hoodzip:[10,20],leather:[8,17],shorttrench:[7,16],raincoat:[9,30],
  shorts:[23,40],overalls:[20,40],pants:[-30,27],skirt:[3,40],sandals:[25,40],slippers:[26,40],sneakers:[3,40],loafers:[7,30],ugg:[-30,6],boots:[-30,13],cap:[17,40],bucket:[22,40],beanie:[-30,4],earmuff:[-30,5],scarf:[-30,8],gloves:[-30,4],...Object.fromEntries(['sunglass','sunsq','sunbig','suncat','sunavi'].map(k=>[k,[22,40]]))};
export const RCOL={pants:DENIM,shorts:DENIM,overalls:DENIM,jacket:COATC,trench:COATC,coat:COATC,shorttrench:COATC,longpad:COATC,leather:['#2b2b2b','#8d6e63','#8e3b46','#37474f'],sneakers:SHOE,loafers:['#3e2723','#37474f','#8d6e63','#8e3b46','#f3e3c3'],boots:['#6d4c41','#37474f','#8d6e63','#f3e3c3'],ugg:['#c8a27a','#8d6e63','#9e9e9e','#f48fb1'],leggings:['#37474f','#9e9e9e','#8d6e63'],mask:['#ffffff','#37474f','#f3e3c3','#f48fb1'],cap:['#8e3b46','#222222','#ffffff','#f3e3c3','#3f5f8f','#ef5350','#a3ad7b','#90caf9','#ffb74d'],...Object.fromEntries(['sunglass','sunsq','sunbig','suncat','sunavi','glsq','glround','glbig','glless','glhorn'].map(k=>[k,['#222222','#ef5350','#ffd54f','#9e9e9e','#5d4037','#8e3b46','#ffffff','#3f5f8f']])),umbclear:['#ffffff','#90caf9','#f48fb1','#ce93d8']};
