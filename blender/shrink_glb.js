// GLB 크기 줄이기 (외부 패키지 없음)
// 사용: node shrink_glb.js 입력.glb 출력.glb
// - NORMAL 속성 제거 (페이지에서 computeVertexNormals 로 다시 계산)
// - WEIGHTS_0 를 float → unsigned byte(normalized) 로 변환 (glTF 2.0 기본 규격 허용)
const fs = require('fs');
const [, , inp, out] = process.argv;
const glb = fs.readFileSync(inp);
const jsonLen = glb.readUInt32LE(12);
const j = JSON.parse(glb.slice(20, 20 + jsonLen).toString());
const binStart = 20 + jsonLen + 8;
const bin = glb.slice(binStart, binStart + glb.readUInt32LE(20 + jsonLen));

const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const view = i => { const v = j.bufferViews[i]; return bin.slice(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength); };

const drop = new Set(), conv = new Set();
for (const m of j.meshes) for (const p of m.primitives) {
  if (p.attributes.NORMAL != null) { drop.add(p.attributes.NORMAL); delete p.attributes.NORMAL; }
  if (p.attributes.WEIGHTS_0 != null) conv.add(p.attributes.WEIGHTS_0);
}

const chunks = []; let off = 0;
const push = buf => { const o = off; chunks.push(buf); off += buf.length; const pad = (4 - off % 4) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); off += pad; } return o; };
const newViews = [], viewMap = new Map(), newAcc = [], accMap = new Map();

j.accessors.forEach((a, i) => {
  if (drop.has(i)) return;
  const na = { ...a };
  if (conv.has(i)) {
    const src = view(a.bufferView), n = a.count, dst = Buffer.alloc(n * 4);
    const stride = j.bufferViews[a.bufferView].byteStride || 16, base = a.byteOffset || 0;
    for (let k = 0; k < n; k++) {
      const w = [0, 1, 2, 3].map(c => src.readFloatLE(base + k * stride + c * 4));
      const q = w.map(x => Math.round(x * 255));
      const diff = 255 - q.reduce((s, x) => s + x, 0);
      q[q.indexOf(Math.max(...q))] += diff;
      q.forEach((x, c) => dst[k * 4 + c] = Math.max(0, Math.min(255, x)));
    }
    newViews.push({ buffer: 0, byteOffset: push(dst), byteLength: dst.length, target: 34962 });
    Object.assign(na, { bufferView: newViews.length - 1, byteOffset: 0, componentType: 5121, normalized: true });
    delete na.min; delete na.max;
  } else if (a.bufferView != null) {
    if (!viewMap.has(a.bufferView)) {
      const v = j.bufferViews[a.bufferView];
      newViews.push({ ...v, byteOffset: push(view(a.bufferView)) });
      viewMap.set(a.bufferView, newViews.length - 1);
    }
    na.bufferView = viewMap.get(a.bufferView);
  }
  accMap.set(i, newAcc.length); newAcc.push(na);
});
// 접근자를 쓰지 않는 bufferView (이미지 등) 복사
(j.images || []).forEach(im => { if (im.bufferView != null) { if (!viewMap.has(im.bufferView)) { newViews.push({ ...j.bufferViews[im.bufferView], byteOffset: push(view(im.bufferView)) }); viewMap.set(im.bufferView, newViews.length - 1); } im.bufferView = viewMap.get(im.bufferView); } });

const remap = i => accMap.get(i);
for (const m of j.meshes) for (const p of m.primitives) {
  for (const k in p.attributes) p.attributes[k] = remap(p.attributes[k]);
  if (p.indices != null) p.indices = remap(p.indices);
}
for (const s of j.skins || []) if (s.inverseBindMatrices != null) s.inverseBindMatrices = remap(s.inverseBindMatrices);
for (const a of j.animations || []) for (const s of a.samplers) { s.input = remap(s.input); s.output = remap(s.output); }

j.accessors = newAcc; j.bufferViews = newViews; j.buffers = [{ byteLength: off }];
let js = Buffer.from(JSON.stringify(j)); const jp = (4 - js.length % 4) % 4; js = Buffer.concat([js, Buffer.alloc(jp, 0x20)]);
const body = Buffer.concat(chunks);
const head = Buffer.alloc(12); head.writeUInt32LE(0x46546C67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + body.length, 8);
const ch = (len, type) => { const b = Buffer.alloc(8); b.writeUInt32LE(len, 0); b.writeUInt32LE(type, 4); return b; };
fs.writeFileSync(out, Buffer.concat([head, ch(js.length, 0x4E4F534A), js, ch(body.length, 0x004E4942), body]));
console.log(inp, glb.length, '->', out, fs.statSync(out).size);
