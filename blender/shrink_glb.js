// GLB 크기 줄이기 (따로 설치할 것 없음. 압축기는 lib/meshopt_encoder.js, MIT)
// 사용: node shrink_glb.js 입력.glb 출력.glb
// - NORMAL 속성 제거 (페이지에서 computeVertexNormals 로 다시 계산)
// - WEIGHTS_0 를 float → unsigned byte(normalized) 로 변환 (glTF 2.0 기본 규격 허용)
// - 위치를 0.00003 격자로 맞추고, 정점·면 순서를 정리한 뒤 meshopt 로 압축 (EXT_meshopt_compression)
//   페이지는 js/lib/meshopt_decoder.js 로 풀고, 풀면 보통 float 위치가 나온다 (페이지 코드는 그대로)
const fs = require('fs');
const MO = require('./lib/meshopt_encoder.js');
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

// ---- meshopt 압축
const raw = Buffer.concat(chunks), CT = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 };
const GRID = -15;  // 위치 격자 2^-15. 모든 조각이 같은 격자를 써야 몸 부위 이음매가 맞는다
const read = i => {  // 접근자 하나를 빈틈없는 배열로
  const a = newAcc[i], v = newViews[a.bufferView], es = CT[a.componentType] * SIZE[a.type], st = v.byteStride || es, b0 = v.byteOffset + (a.byteOffset || 0);
  const o = new Uint8Array(a.count * es);
  for (let k = 0; k < a.count; k++) o.set(raw.subarray(b0 + k * st, b0 + k * st + es), k * es);
  return o;
};
const outB = [], outV = []; let outOff = 0, rawOff = 0;
const put = (i, bytes, count, stride, mode, filter) => {
  const enc = Buffer.from(MO.encodeGltfBuffer(bytes, count, stride, mode));
  const ext = { buffer: 0, byteOffset: outOff, byteLength: enc.length, byteStride: stride, count, mode };
  if (filter) ext.filter = filter;
  outB.push(enc); outOff += enc.length; const pad = (4 - outOff % 4) % 4; if (pad) { outB.push(Buffer.alloc(pad)); outOff += pad; }
  const len = count * stride;
  const v = { buffer: 1, byteOffset: rawOff, byteLength: len, extensions: { EXT_meshopt_compression: ext } };
  if (mode === 'ATTRIBUTES' && newAcc[i].target !== 0) v.target = 34962;
  rawOff += len + (4 - len % 4) % 4;
  outV.push(v); newAcc[i].bufferView = outV.length - 1; delete newAcc[i].byteOffset;
};
MO.ready.then(() => {
  const done = new Set(), used = new Set();
  const own = i => { if (used.has(i)) { newAcc.push({ ...newAcc[i] }); i = newAcc.length - 1; } used.add(i); return i; };  // 같이 쓰는 데이터는 메시마다 따로
  for (const m of j.meshes) for (const p of m.primitives) { for (const k in p.attributes) p.attributes[k] = own(p.attributes[k]); p.indices = own(p.indices); }
  for (const m of j.meshes) for (const p of m.primitives) {
    const I = newAcc[p.indices], ib = read(p.indices);
    const src = I.componentType === 5123 ? new Uint16Array(ib.buffer) : I.componentType === 5125 ? new Uint32Array(ib.buffer) : ib;
    const idx = Uint32Array.from(src);
    const [remapT, uniq] = MO.reorderMesh(idx, true, true);  // idx 도 새 번호로 바뀜
    for (const [name, a] of Object.entries(p.attributes)) {
      const A = newAcc[a], d = read(a), es = d.length / A.count, o = new Uint8Array(uniq * es);
      for (let k = 0; k < A.count; k++) if (remapT[k] !== 0xffffffff) o.set(d.subarray(k * es, k * es + es), remapT[k] * es);
      A.count = uniq; done.add(a);
      if (name === 'POSITION') {
        const f = new Float32Array(o.buffer), q = new Int32Array(f.length), mn = [9, 9, 9], mx = [-9, -9, -9];
        for (let k = 0; k < f.length; k++) {
          const g = Math.round(f[k] * 2 ** -GRID), x = g * 2 ** GRID;
          if (Math.abs(g) >= 1 << 23) throw new Error('격자 범위를 벗어남');
          q[k] = (GRID << 24) | (g & 0xffffff); mn[k % 3] = Math.min(mn[k % 3], x); mx[k % 3] = Math.max(mx[k % 3], x);
        }
        A.min = mn; A.max = mx;
        put(a, new Uint8Array(q.buffer), uniq, es, 'ATTRIBUTES', 'EXPONENTIAL');
      } else put(a, o, uniq, es, 'ATTRIBUTES');
    }
    const small = uniq <= 65535, ix = small ? Uint16Array.from(idx) : idx;
    I.componentType = small ? 5123 : 5125; done.add(p.indices);
    put(p.indices, new Uint8Array(ix.buffer), idx.length, small ? 2 : 4, 'TRIANGLES');
  }
  newAcc.forEach((a, i) => {  // 동작·뼈대
    if (done.has(i)) return;
    const d = read(i), es = d.length / a.count; a.target = 0;
    put(i, d, a.count, es, 'ATTRIBUTES'); delete a.target;
  });
  if ((j.images || []).length) throw new Error('이미지가 든 GLB 는 지원하지 않음');
  j.accessors = newAcc; j.bufferViews = outV;
  j.buffers = [{ byteLength: outOff }, { byteLength: rawOff, extensions: { EXT_meshopt_compression: { fallback: true } } }];
  for (const k of ['extensionsUsed', 'extensionsRequired']) j[k] = [...new Set([...(j[k] || []), 'EXT_meshopt_compression'])];
  let js = Buffer.from(JSON.stringify(j)); js = Buffer.concat([js, Buffer.alloc((4 - js.length % 4) % 4, 0x20)]);
  const body = Buffer.concat(outB), head = Buffer.alloc(12);
  head.writeUInt32LE(0x46546C67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + body.length, 8);
  const ch = (len, type) => { const b = Buffer.alloc(8); b.writeUInt32LE(len, 0); b.writeUInt32LE(type, 4); return b; };
  fs.writeFileSync(out, Buffer.concat([head, ch(js.length, 0x4E4F534A), js, ch(body.length, 0x004E4942), body]));
  console.log(inp, glb.length, '->', out, fs.statSync(out).size);
}).catch(e => { console.error(e); process.exit(1); });
