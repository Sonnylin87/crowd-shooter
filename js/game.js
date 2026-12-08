import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as C from './config.js?v=23';
import { sfx, vibrate, playMusic } from './audio.js?v=23';

const COL = {
  ally: new THREE.Color(0x2f7bff),
  enemy: new THREE.Color(0xe53935),
  white: new THREE.Color(0xffffff),
  gray: new THREE.Color(0x7d828c),
};
const PEOPLE_CAP = 6000;
const DECO_N = 70;          // 兩旁裝飾物數量
const DECO_FAR = -115, DECO_NEAR = 10;
const TALL_DECO = new Set(['city', 'neon']);   // 單位方塊的大樓，擺放時拉成不同高度
const tmpCol = new THREE.Color();
const SKY_RED = new THREE.Color(0xff9fb2);   // 藍天被偷時天空混進去的粉紅色
const SKY_BLUE = new THREE.Color(0x7ec4ff);  // 結局恢復的藍天
const STORY_SHOTS = {   // 劇情鏡頭：[位置, 看向]
  wide: [[0, 3.0, 9.5], [0, 1.6, -3]],
  abu:  [[-0.4, 1.75, 5.4], [-1.3, 1.1, 1.8]],
  boss: [[0.8, 2.7, 1.2], [1.3, 2.5, -6.5]],
  holo: [[0, 1.8, 7], [0, 6.5, -20]],
};
const dummy = new THREE.Object3D();
const v3 = new THREE.Vector3();
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
// 子彈碰撞用的格子：x 方向 1.2、z 方向 1.5（都大於最大敵人半徑 0.55），子彈只查附近格子
const BUCKET_W = 1.2, BUCKET_OFF = C.TRACK_HALF + 1.2, BUCKET_N = Math.ceil((C.TRACK_HALF * 2 + 2.4) / BUCKET_W);
const ZCELL = 1.5, ZOFF = 105, ZN = Math.ceil((ZOFF + 10) / ZCELL);
const zCell = z => clamp(Math.floor((z + ZOFF) / ZCELL), 0, ZN - 1);

// 費馬螺旋：第 i 個小兵相對於軍團中心的位置
const SLOTS = [];
for (let i = 0; i < C.SQUAD_CAP + 5; i++) {
  const r = C.SLOT_SPACING * Math.sqrt(i + 0.5);
  const a = i * 2.399963;
  SLOTS.push([Math.cos(a) * r, Math.sin(a) * r * 0.85]);
}

function canvasTexture(w, h, draw) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export class Game {
  constructor(canvas, labelLayer, hooks) {
    this.canvas = canvas;
    this.labelLayer = labelLayer;
    this.hooks = hooks;
    this.width = 1; this.height = 1;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(C.THEMES[0].bg);
    this.scene.fog = new THREE.Fog(C.THEMES[0].bg, 45, 100);
    this.camera = new THREE.PerspectiveCamera(60, 9 / 16, 0.1, 200);
    this.camBase = new THREE.Vector3(0, 14.5, 10.5);
    this.camLook = new THREE.Vector3(0, 0, -9);
    // 第一人稱：鏡頭貼在軍團後方、跟著左右移動；camT 0＝俯視、1＝第一人稱（切換時平滑過渡）
    this.fpv = false; this.camT = 0;
    this.camPos = new THREE.Vector3(); this.camAim = new THREE.Vector3();
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f9a, 1.3));
    const sun = new THREE.DirectionalLight(0xffffff, 1.4);
    sun.position.set(4, 12, 8);
    this.scene.add(sun);

    // 遊戲狀態
    this.units = []; this.enemies = []; this.bullets = []; this.bulletPool = [];
    this.gates = []; this.chests = []; this.corpses = [];
    this.boss = null;
    this.running = false;
    this.time = 0;
    this.shake = 0;
    this.centerX = 0; this.targetX = 0;
    this.gateId = 0;
    this.mergeI = 0;
    this.skyRed = 0; this.skyCur = 0;   // 劇情：藍天被偷的粉紅色調（0＝原色），skyCur 慢慢追 skyRed
    this.skyBlue = 0; this.skyBlueCur = 0;   // 結局：天空變成真正的藍色（1＝全藍）
    this.story = null;                  // 劇情場景進行中時：{ shot, abuTalk, bossBase }

    this.buildWorld();
  }

  // 小兵材質：Lambert ＋ 在 vertex shader 裡擺動手腳。
  // _limb：±1＝左右腿、±2＝左右手臂（模型裡標好的，膠囊沒有＝0 不動）；_pivot：關節高度；繞 X 軸前後擺
  walkMaterial() {
    if (!this.uWalkTime) this.uWalkTime = { value: 0 };
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    mat.onBeforeCompile = sh => {
      sh.uniforms.uWalkTime = this.uWalkTime;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
          attribute float _limb;
          attribute float _pivot;
          attribute vec2 aAnim;
          uniform float uWalkTime;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          {
            float stepS = sin(uWalkTime * 9.0 + aAnim.x) * aAnim.y;
            float kind = abs(_limb);
            if (kind > 0.5) {
              float ang = kind < 1.5 ? stepS * 0.55 * sign(_limb) : -stepS * 0.4 * sign(_limb);
              float c = cos(ang), s = sin(ang);
              float py = transformed.y - _pivot;
              transformed.yz = vec2(py * c - transformed.z * s + _pivot, py * s + transformed.z * c);
            }
            transformed.y += abs(stepS) * 0.025;   // 每一步身體微微起伏
          }`);
    };
    return mat;
  }

  // 載入小兵模型（glb 裡只有一個網格，頂點色 × 每隻的隊伍色），換掉 InstancedMesh 的膠囊
  loadCharacter(mesh, url, rotY) {
    new GLTFLoader().load(url, gltf => {
      let src = null;
      gltf.scene.traverse(o => { if (o.isMesh && !src) src = o; });
      if (!src) return;
      const g = src.geometry.clone();
      g.applyMatrix4(src.matrixWorld);
      if (rotY) g.rotateY(rotY);
      g.computeBoundingSphere();
      g.setAttribute('aAnim', mesh.userData.anim);
      mesh.geometry = g;
      mesh.material.vertexColors = !!g.attributes.color;
      mesh.material.flatShading = true;
      mesh.material.needsUpdate = true;
    }, undefined, err => console.warn('小兵模型載入失敗，改用膠囊：', url, err));
  }

  // ======================================================== 場景建置
  buildWorld() {
    const S = this.scene;
    const H = C.TRACK_HALF;

    // 地面
    this.groundMat = new THREE.MeshLambertMaterial({ color: C.THEMES[0].ground });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 240), this.groundMat);
    ground.rotation.x = -Math.PI / 2; ground.position.set(0, -0.02, -60);
    S.add(ground);

    // 跑道（貼圖會捲動，讓人感覺在前進）
    this.trackTex = canvasTexture(128, 128, (g, w, h) => {
      g.fillStyle = '#3a4258'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#434c64'; g.fillRect(0, 0, w, 10);
      g.fillStyle = '#4e5874'; g.fillRect(w / 2 - 3, 40, 6, 48);
    });
    this.trackTex.wrapS = this.trackTex.wrapT = THREE.RepeatWrapping;
    this.trackTile = 4;
    this.trackTex.repeat.set(1, 200 / this.trackTile);
    const track = new THREE.Mesh(new THREE.PlaneGeometry(H * 2, 200), new THREE.MeshLambertMaterial({ map: this.trackTex }));
    track.rotation.x = -Math.PI / 2; track.position.set(0, 0, -90);
    S.add(track);

    // 護欄
    const railMat = new THREE.MeshLambertMaterial({ color: 0x8b93a8 });
    for (const sx of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.35, 200), railMat);
      rail.position.set(sx * (H + 0.12), 0.17, -90);
      S.add(rail);
    }

    // 兩旁的裝飾物（每種一個 InstancedMesh，只顯示這個場景用的那種），跟跑道一起往後捲動
    this.buildDeco();
    this.layoutDeco(C.THEMES[0]);   // 主選單背後也是亮的

    // 小兵：我方、敵方各一個 InstancedMesh（屍體跟著原本陣營）。
    // 先用膠囊小人，assets/*.glb（Blender 做的，tools/blender/make_characters.py）載入後換掉；載入失敗就維持膠囊。
    const body = new THREE.CapsuleGeometry(0.16, 0.28, 3, 8); body.translate(0, 0.32, 0);
    const head = new THREE.SphereGeometry(0.14, 10, 8); head.translate(0, 0.7, 0);
    const person = mergeGeometries([body, head]);
    const mkPeople = () => {
      // 走路動畫：每隻的 aAnim＝(步伐相位, 擺動幅度)，shader 依模型的 _limb/_pivot 擺動手腳
      const anim = new THREE.InstancedBufferAttribute(new Float32Array(PEOPLE_CAP * 2), 2);
      anim.setUsage(THREE.DynamicDrawUsage);
      const g = person.clone();
      g.setAttribute('aAnim', anim);
      const m = new THREE.InstancedMesh(g, this.walkMaterial(), PEOPLE_CAP);
      m.userData.anim = anim;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.setColorAt(0, COL.ally);
      m.count = 0;
      m.frustumCulled = false;
      S.add(m);
      return m;
    };
    this.allyMesh = mkPeople();
    this.enemyMesh = mkPeople();
    this.loadCharacter(this.allyMesh, 'assets/ally.glb?v=23', Math.PI);   // 模型臉朝 +Z，我方要轉過去面向敵人
    this.loadCharacter(this.enemyMesh, 'assets/enemy.glb?v=23', 0);

    // 副官阿布（劇情用，單獨一個模型、真的顏色）
    this.abu = new THREE.Mesh(person, new THREE.MeshLambertMaterial({ color: 0x4d8dff }));
    this.abu.visible = false;
    S.add(this.abu);
    new GLTFLoader().load('assets/abu.glb?v=23', gltf => {
      gltf.scene.traverse(o => {
        if (!o.isMesh || this.abu.material.vertexColors) return;
        const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld);
        this.abu.geometry = g;
        this.abu.material = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, flatShading: true });
      });
    }, undefined, err => console.warn('阿布模型載入失敗：', err));

    // 子彈
    this.bulletMat = new THREE.MeshBasicMaterial({ color: 0xffd23f });
    this.bulletMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.09, 6, 4), this.bulletMat, C.BULLET_CAP + 50);
    this.bulletMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.bulletMesh.count = 0;
    this.bulletMesh.frustumCulled = false;
    S.add(this.bulletMesh);

    // 軍團腳下的金色光環（拿到增益後出現）
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 48),
      new THREE.MeshBasicMaterial({ color: 0xffc83d, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
    this.ring.rotation.x = -Math.PI / 2; this.ring.position.y = 0.04; this.ring.visible = false;
    S.add(this.ring);

    // Boss 跳躍預警圈
    this.warn = new THREE.Mesh(new THREE.CircleGeometry(1, 40),
      new THREE.MeshBasicMaterial({ color: 0xff2020, transparent: true, opacity: 0.35, depthWrite: false }));
    this.warn.rotation.x = -Math.PI / 2; this.warn.position.y = 0.05; this.warn.visible = false;
    S.add(this.warn);

    // Boss 模型：每關進場時依 look 重新組裝（buildBoss）
    this.bossMat = new THREE.MeshLambertMaterial({ color: 0xc62828, emissive: 0x000000, vertexColors: true, flatShading: true });
    this.bossDark = new THREE.MeshLambertMaterial({ color: 0x7a1414, vertexColors: true, flatShading: true });
    this.loadBossParts('assets/boss_parts.glb?v=23');
    this.bossEye = new THREE.MeshBasicMaterial({ color: 0xfff27a });
    const bg = new THREE.Group();
    bg.visible = false;
    S.add(bg);
    this.bossGroup = bg;

    // 門的材質依種類快取
    this.gateMats = {};
    this.gatePostMat = new THREE.MeshLambertMaterial({ color: 0xdfe6f5 });
    this.chestMat = new THREE.MeshLambertMaterial({ color: 0xd9a520, emissive: 0x000000 });
    this.chestBandMat = new THREE.MeshLambertMaterial({ color: 0x8a5a12 });
  }

  gateMaterial(op) {
    if (this.gateMats[op]) return this.gateMats[op];
    const info = C.GATE_OPS[op];
    const tex = canvasTexture(256, 140, (g, w, h) => {
      g.fillStyle = info.good ? 'rgba(60,150,255,0.45)' : 'rgba(255,60,60,0.45)';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = info.good ? 'rgba(160,210,255,0.95)' : 'rgba(255,170,170,0.95)';
      g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
      g.fillStyle = '#fff';
      g.font = `900 ${info.label.length > 3 ? 46 : 80}px sans-serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 6;
      g.fillText(info.label, w / 2, h / 2 + 4);
    });
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.gateMats[op] = mat;
    return mat;
  }

  resize(w, h) {
    this.width = w; this.height = h;
    this.renderer.setSize(w, h, false);
    const aspect = w / h;
    this.camera.aspect = aspect;
    // 比 9:16 更窄的手機：維持水平視野，跑道才不會被切掉
    const baseV = 60 * Math.PI / 180;
    const hHalf = Math.atan(Math.tan(baseV / 2) * (9 / 16));
    this.baseFov = aspect < 9 / 16 ? 2 * Math.atan(Math.tan(hHalf) / aspect) * 180 / Math.PI : 60;
    this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();
  }

  setFpv(on) { this.fpv = on; }

  // ======================================================== 關卡流程
  clear() {
    for (const g of this.gates) this.scene.remove(g.mesh);
    for (const c of this.chests) this.scene.remove(c.mesh);
    this.bulletPool.push(...this.bullets);
    this.units.length = 0; this.enemies.length = 0; this.bullets.length = 0;
    this.gates.length = 0; this.chests.length = 0; this.corpses.length = 0;
    this.labelLayer.innerHTML = '';
    this.boss = null;
    this.bossGroup.visible = false;
    this.bossGroup.rotation.set(0, 0, 0);
    this.warn.visible = false;
    this.ring.visible = false;
  }

  // 依 config 的 look 組出這一關的魔王（大小維持跟原本差不多，碰撞與血條位置不用改）
  // 魔王零件庫（Blender 做的 assets/boss_parts.glb，tools/blender/make_boss_parts.py），載入前／失敗時用原本的幾何體
  loadBossParts(url) {
    this.bossParts = new Map();
    new GLTFLoader().load(url, gltf => {
      gltf.scene.traverse(o => {
        if (!o.isMesh) return;
        const g = o.geometry.clone();
        g.applyMatrix4(o.matrixWorld);
        this.bossParts.set(o.name, g);
      });
    }, undefined, err => console.warn('魔王零件載入失敗，改用基本形狀：', url, err));
  }

  buildBoss(look, baseColor) {
    const G = this.bossGroup;
    for (const c of [...G.children]) { G.remove(c); c.geometry.dispose(); }
    const M = this.bossMat, D = this.bossDark, E = this.bossEye;
    M.color.setHex(baseColor).offsetHSL(look.hue, 0, look.light);
    D.color.copy(M.color).multiplyScalar(0.55);
    E.color.setHex(look.eyeColor);
    const add = (geo, mat, x, y, z, rz = 0, rx = 0) => {
      // 主色／深色材質有開頂點色，沒有頂點色的幾何體補白色，不然會變黑
      if (mat.vertexColors && !geo.attributes.color) {
        geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3).fill(1), 3));
      }
      const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); G.add(m); return m;
    };
    // 取零件：有 Blender 零件就用它（複製一份），沒有就用 fallback 的基本形狀；mirror 給左邊用（轉 180°）
    const part = (name, fallback, mirror = false) => {
      const src = this.bossParts && this.bossParts.get(name);
      const g = src ? src.clone() : fallback();
      if (mirror) g.rotateY(Math.PI);
      return g;
    };
    const w = look.bodyW;
    // 身體
    if (look.body === 'box') add(part('body_box', () => new THREE.BoxGeometry(1.7, 2.2, 1.3)).scale(w, 1, 1), M, 0, 1.55, 0);
    else if (look.body === 'round') add(part('body_round', () => new THREE.SphereGeometry(1.1, 16, 12)).scale(w, w, w), M, 0, 1.6, 0);
    else add(part('body_capsule', () => new THREE.CapsuleGeometry(0.9, 1.2, 4, 12)).scale(w, 1, w), M, 0, 1.5, 0);
    if (look.belt) add(part('belt', () => new THREE.CylinderGeometry(0.95, 0.95, 0.25, 16)).scale(w, 1, w), D, 0, 1.15, 0);
    // 頭
    const hs = 0.62 * look.headS, hy = 2.7 + hs * 0.55;
    if (look.head === 'box') add(part('head_box', () => new THREE.BoxGeometry(1.7, 1.5, 1.5)).scale(hs, hs, hs), M, 0, hy, 0);
    else if (look.head === 'cone') add(part('head_cone', () => new THREE.ConeGeometry(1.05, 2.1, 10)).scale(hs, hs, hs), M, 0, hy + 0.15, 0);
    else add(part('head_round', () => new THREE.SphereGeometry(1, 14, 10)).scale(hs, hs, hs), M, 0, hy, 0);
    // 眼睛
    const ex = look.eyes === 1 ? [0] : look.eyes === 2 ? [-0.22, 0.22] : [-0.28, 0, 0.28];
    const er = look.eyes === 1 ? 0.17 : 0.1;
    for (const x of ex) add(new THREE.SphereGeometry(er, 8, 6), E, x * look.headS, hy + 0.06 + (look.eyes === 3 && x === 0 ? 0.16 : 0), hs * 0.88);
    // 頭上的角／皇冠／天線
    const top = hy + hs * (look.head === 'cone' ? 1.1 : 0.85), hl = 0.5 * look.hornLen;
    if (look.horns === 'two' || look.horns === 'four') {
      const xs = look.horns === 'two' ? [-1, 1] : [-1, -0.45, 0.45, 1];
      for (const sx of xs) add(part('horn', () => new THREE.ConeGeometry(0.13, 1, 8), sx < 0).scale(1, hl, 1), D, sx * hs * 0.6, top - 0.1 + hl / 2, 0, -sx * 0.45);
    } else if (look.horns === 'crown') {
      const gold = this.gateCrownMat || (this.gateCrownMat = new THREE.MeshLambertMaterial({ color: 0xffc83d, vertexColors: true, flatShading: true }));
      if (this.bossParts && this.bossParts.has('crown')) add(part('crown').scale(hs, 1, hs), gold, 0, top, 0);
      else {
        add(new THREE.CylinderGeometry(hs * 0.75, hs * 0.75, 0.22, 12), gold, 0, top, 0);
        for (let k = 0; k < 5; k++) {
          const a = k / 5 * Math.PI * 2;
          add(new THREE.ConeGeometry(0.1, 0.38, 6), gold, Math.sin(a) * hs * 0.7, top + 0.28, Math.cos(a) * hs * 0.7);
        }
      }
    } else if (look.horns === 'antenna') {
      for (const sx of [-1, 1]) {
        add(new THREE.CylinderGeometry(0.04, 0.04, hl * 1.6, 6), D, sx * hs * 0.4, top + hl * 0.7, 0, -sx * 0.3);
        add(new THREE.SphereGeometry(0.13, 8, 6), E, sx * (hs * 0.4 + hl * 0.25), top + hl * 1.45, 0);
      }
    }
    // 大魔王：皇冠之外再加四隻角
    if (look.extraHorns === 'four') {
      for (const sx of [-1, -0.45, 0.45, 1]) add(part('horn', () => new THREE.ConeGeometry(0.13, 1, 8), sx < 0).scale(1, hl, 1), D, sx * hs * 0.75, top - 0.1 + hl / 2, 0, -sx * 0.55);
    }
    // 手臂與拳頭
    const al = 1.1 * look.armL, ax = 1.05 + 0.25 * w;
    for (const sx of [-1, 1]) {
      add(part('arm', () => new THREE.CapsuleGeometry(0.3, 1.1, 3, 8)).scale(1, (al + 0.6) / 1.7, 1), M, sx * ax, 1.75, 0, sx * 0.25);
      const fy = 1.75 - al * 0.62;
      const fx = sx * (ax + al * 0.15);
      if (look.fist === 'box') add(part('fist_box', () => new THREE.BoxGeometry(0.7, 0.7, 0.7)), D, fx, fy, 0);
      else if (look.fist === 'spike') add(part('fist_spike', () => new THREE.IcosahedronGeometry(0.46, 0)), D, fx, fy, 0);
      else add(part('fist_round', () => new THREE.SphereGeometry(0.42, 10, 8)), D, fx, fy, 0);
      if (look.pads) add(part('pad', () => new THREE.SphereGeometry(0.45, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), sx < 0), D, sx * (ax - 0.15), 2.45, 0);
    }
    // 背上的刺
    if (look.spikes) for (let k = 0; k < 3; k++) add(part('back_spike', () => new THREE.ConeGeometry(0.16, 0.55, 6)), D, 0, 1.2 + k * 0.6, -0.85 * w, 0, -0.6);
    // 尾巴
    if (look.tail) {
      add(part('tail', () => new THREE.CapsuleGeometry(0.16, 1.1, 3, 6)), M, 0, 0.6, -1.1 * w, 0, 1.1);
      add(part('tail_tip', () => new THREE.ConeGeometry(0.2, 0.4, 6)), D, 0, 0.3, -1.75 * w, 0, -1.6);
    }
  }

  buildDeco() {
    const paint = (g, hex) => {
      const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) c.toArray(a, i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(a, 3));
      return g.index ? g.toNonIndexed() : g;
    };
    const trunk = new THREE.CylinderGeometry(0.15, 0.2, 0.8, 6); trunk.translate(0, 0.4, 0);
    const leaf1 = new THREE.ConeGeometry(0.9, 1.6, 7); leaf1.translate(0, 1.5, 0);
    const leaf2 = new THREE.ConeGeometry(0.65, 1.2, 7); leaf2.translate(0, 2.2, 0);
    const box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, 0.5, 0);
    const roof = new THREE.BoxGeometry(1.06, 0.06, 1.06); roof.translate(0, 1, 0);
    const rock = new THREE.DodecahedronGeometry(0.8, 0); rock.scale(1, 0.6, 1); rock.translate(0, 0.3, 0);
    const crystal = new THREE.OctahedronGeometry(0.5, 0); crystal.scale(0.7, 2, 0.7); crystal.translate(0, 0.9, 0);
    // 載入前／失敗時的基本形狀（Blender 版在 assets/scenery.glb，tools/blender/make_scenery.py）
    const tr = mergeGeometries([paint(trunk, 0x8a5a3a), paint(leaf1, 0x4fa34a), paint(leaf2, 0x5fb85a)]);
    const bd = mergeGeometries([paint(box, 0xdde2ec), paint(roof, 0xb8bcc8)]);
    const rk = paint(rock, 0x9a8a80), cr = paint(crystal, 0xe0a0d0);
    const geos = { city: bd, cactus: rk, tree: tr, pine: tr, lava: rk, coral: cr, neon: bd, cloud: rk, ruin: bd, spire: cr };
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, flatShading: true });
    this.deco = {};
    for (const [k, g] of Object.entries(geos)) {
      const m = new THREE.InstancedMesh(g, mat, DECO_N);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      m.visible = false;
      this.scene.add(m);
      this.deco[k] = m;
    }
    this.decoItems = [];
    new GLTFLoader().load('assets/scenery.glb?v=23', gltf => {
      gltf.scene.traverse(o => {
        if (!o.isMesh || !this.deco[o.name]) return;
        const g = o.geometry.clone();
        g.applyMatrix4(o.matrixWorld);
        this.deco[o.name].geometry = g;
      });
    }, undefined, err => console.warn('場景模型載入失敗，改用基本形狀：', err));
  }

  // 換場景時重新擺兩旁的裝飾
  layoutDeco(th) {
    for (const m of Object.values(this.deco)) m.visible = false;
    const m = this.deco[th.deco];
    m.visible = true;
    const H = C.TRACK_HALF;
    this.decoMesh = m;
    this.decoItems = [];
    for (let i = 0; i < DECO_N; i++) {
      const side = i % 2 ? 1 : -1;
      const near = Math.random() < 0.6;
      const it = {
        x: side * (H + (near ? 1.2 + Math.random() * 3 : 4.5 + Math.random() * 10)),
        z: DECO_NEAR - Math.random() * (DECO_NEAR - DECO_FAR),
        s: 0.7 + Math.random() * 0.8, ry: Math.random() * 6.28,
        h: TALL_DECO.has(th.deco) ? 1.5 + Math.random() * (near ? 3 : 7) : 1,   // 大樓拉成不同高度
      };
      this.decoItems.push(it);
      m.setColorAt(i, tmpCol.setHex(th.decoCol[i % th.decoCol.length]));
    }
    m.instanceColor.needsUpdate = true;
    this.updateDeco(0);
  }

  updateDeco(dz) {
    const m = this.decoMesh;
    if (!m) return;
    const span = DECO_NEAR - DECO_FAR;
    this.decoItems.forEach((it, i) => {
      it.z += dz;
      if (it.z > DECO_NEAR) it.z -= span;
      dummy.position.set(it.x, 0, it.z);
      dummy.rotation.set(0, it.ry, 0);
      if (it.h !== 1) dummy.scale.set(it.s * 1.6, it.h, it.s * 1.6);
      else dummy.scale.setScalar(it.s);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  }

  applyTheme(th) {
    this.theme = th;
    this.groundMat.color.setHex(th.ground);
    this.layoutDeco(th);
    this.paintSky();
  }

  // 天空＝場景原本的顏色往粉紅色混 skyCur（藍天被偷的程度），保持明亮
  paintSky() {
    const th = this.theme || C.THEMES[0];
    // skyBlueCur：結局「藍天回來了」時把場景天空（魔王城本來是粉紅的）漸變成真正的藍天
    const sky = tmpCol.setHex(th.bg).lerp(SKY_BLUE, this.skyBlueCur).lerp(SKY_RED, this.skyCur);
    this.scene.background.copy(sky);
    this.scene.fog.color.copy(sky);
    // 手機以外的寬螢幕，遊戲兩旁的網頁背景也跟著場景換色
    const hex = n => '#' + n.toString(16).padStart(6, '0');
    document.body.style.background = `linear-gradient(#${sky.getHexString()} 40%, ${hex(th.ground)})`;
  }

  // instant：直接換；否則在 render 裡慢慢變（劇情拿到碎片時）
  setSkyRed(v, instant = false) {
    this.skyRed = v;
    if (instant) { this.skyCur = v; this.paintSky(); }
  }

  // ======================================================== 劇情場景
  // 場景：該區的 3D 場景，左前方站阿布＋藍軍、後方站魔王＋紅軍。opts.holo＝大魔王以「天上的影像」出現；opts.ending＝結局（沒有紅軍）
  storyScene(area, opts = {}) {
    this.clear();
    this.running = false;
    this.shake = 0;
    this.skyBlue = this.skyBlueCur = 0;
    this.applyTheme(C.THEMES[area]);
    this.setSkyRed(opts.tint ?? 0, true);
    const king = C.kingOf(area);
    const faces = {};
    // 頭像：大魔王、該區巨人王、阿布（大魔王先組一次拍照，再換成場景要用的）
    this.buildBoss(C.FINAL_BOSS.look, C.THEMES[9].boss);
    faces.demon = this.portrait(this.bossGroup, this.bossHeadY(C.FINAL_BOSS.look));
    if (opts.holo) {
      this.bossGroup.position.set(0, 4.2, -20);
      this.bossGroup.scale.setScalar(2.2);
    } else {
      if (area !== 9) this.buildBoss(king.look, king.color);
      faces.boss = this.portrait(this.bossGroup, this.bossHeadY(king.look));
      this.bossGroup.position.set(1.3, 0, opts.ending ? -4.5 : -6.5);
      this.bossGroup.scale.setScalar(1);
    }
    this.bossGroup.rotation.set(0, opts.holo ? 0 : -0.25, 0);
    this.bossGroup.visible = true;
    faces.abu = this.portrait(this.abu, 0.68, true);
    this.abu.position.set(-1.3, 0, 1.8);
    this.abu.rotation.set(0, 0.4, 0);
    this.abu.scale.setScalar(1.7);
    this.abu.visible = true;
    // 背景群眾：藍軍在左邊、紅軍在魔王旁邊（不跑模擬，只畫出來）
    let seed = area * 97 + 13;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 40; i++) this.units.push({ x: -3.6 + rnd() * 1.6, z: -1 + rnd() * 5, phase: rnd() * 6.28 });
    for (let i = 0; i < 14; i++) this.units.push({ x: 2.1 + rnd() * 1.5, z: 1.5 + rnd() * 3, phase: rnd() * 6.28 });
    if (!opts.ending) {
      for (let i = 0; i < 70; i++) this.enemies.push({ x: -1.5 + rnd() * 5.5, z: -12 + rnd() * 4.5, phase: rnd() * 6.28, scale: 1, flash: 0 });
    }
    this.story = { shot: 'wide', abuTalk: false, bossBase: this.bossGroup.position.y, holo: !!opts.holo };
    this.camPos.set(0, 4.5, 12); this.camAim.set(0, 1.6, -3);
    return { faces, kingName: king.name };
  }

  // 依說話的人換鏡頭：abu / boss / demon / narr（全景）
  storyShot(who) {
    if (!this.story) return;
    this.story.shot = who === 'abu' ? 'abu' : (who === 'boss' || who === 'demon') ? (this.story.holo ? 'holo' : 'boss') : 'wide';
    this.story.abuTalk = who === 'abu';
  }

  endStory() {
    this.story = null;
    this.abu.visible = false;
    this.skyBlue = this.skyBlueCur = 0;
    this.clear();
  }

  bossHeadY(look) { const hs = 0.62 * look.headS; return 2.7 + hs * 0.55; }

  // 把一個模型的頭部拍成頭像（另外一個小 renderer，回傳 dataURL）
  portrait(obj, headY, small = false) {
    if (!this.pr) {
      this.pr = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      this.pr.setSize(160, 160);
      this.prScene = new THREE.Scene();
      this.prScene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f9a, 1.4));
      const l = new THREE.DirectionalLight(0xffffff, 1.4); l.position.set(3, 5, 8); this.prScene.add(l);
      this.prCam = new THREE.PerspectiveCamera(30, 1, 0.05, 50);
    }
    const c = obj.clone();
    c.position.set(0, 0, 0); c.rotation.set(0, 0, 0); c.scale.setScalar(1); c.visible = true;
    this.prScene.add(c);
    const d = small ? 0.95 : 4.2;
    this.prCam.position.set(d * 0.18, headY + d * 0.08, d);
    this.prCam.lookAt(0, headY - (small ? 0.03 : 0.25), 0);
    this.pr.render(this.prScene, this.prCam);
    this.prScene.remove(c);
    return this.pr.domElement.toDataURL();
  }

  startLevel(idx, up) {
    this.clear();
    const L = C.LEVELS[idx];
    this.L = L;
    this.levelIdx = idx;
    this.endless = null;
    this.area = Math.floor(idx / 10);
    this.applyTheme(L.theme);
    const be = L.events.find(e => e.type === 'boss');
    this.buildBoss(be.look, L.theme.boss);
    this.setupSquad(up);
  }

  // 無盡模式：從第 startI 關的難度開始，一段一段即時產生，越跑越難，每隔幾段出一隻 Boss
  startEndless(up, startI) {
    this.clear();
    this.L = { endless: true, events: [], scroll: 8, gruntHp: 1, bossT: Infinity };
    this.levelIdx = startI;
    this.endless = { i: startI, seg: 0, nextT: 0, bossN: 0, inBoss: false, nextAdd: 0, addK: 0, dist: 0, coins: 0, bosses: 0, segStart: 0, segLen: 18 };
    this.area = Math.floor(startI / 10);
    this.applyTheme(C.endlessSegment(startI, 0).theme);
    this.setupSquad(up);
  }

  // 依時間順序插入事件（無盡模式會一直往後加）
  pushEvent(e) {
    const ev = this.L.events;
    let k = ev.length;
    while (k > this.evI && ev[k - 1].t > e.t) k--;
    ev.splice(k, 0, e);
  }

  endlessTick() {
    const E = this.endless, t = this.t;
    // 已經處理過的事件丟掉，跑很久也不會越來越佔記憶體
    if (this.evI > 200) { this.L.events.splice(0, this.evI); this.evI = 0; }
    if (E.inBoss) {
      // 打 Boss 期間持續有門和少量小兵
      if (t >= E.nextAdd) {
        const k = E.addK++;
        this.pushEvent({ t, type: 'gate', left: k % 2 ? 'add10' : 'sub5', right: k % 2 ? 'div2' : 'add5' });
        this.pushEvent({ t: t + 3, type: 'grunts', n: E.adds, x: k % 2 ? 1 : -1 });
        E.nextAdd = t + 7;
      }
      return;
    }
    if (t < E.nextT) return;
    if (E.seg > 0 && E.seg % C.ENDLESS.bossEvery === 0 && E.bossAt !== E.seg) {
      E.bossAt = E.seg;
      const be = C.endlessBoss(E.i, E.bossN, E.seg);
      this.buildBoss(be.look, this.theme.boss);
      E.adds = be.adds;
      E.inBoss = true;
      E.addK = 0;
      E.nextAdd = t + 1;
      this.pushEvent({ ...be, t });
      return;
    }
    if (E.seg > 0) E.coins += C.levelCoins(E.i) * C.ENDLESS.segCoin;
    const S = C.endlessSegment(E.i, E.seg);
    const area = Math.floor(E.i / 10);
    if (area !== this.area) {
      this.area = area;
      this.applyTheme(S.theme);
      playMusic('level', area);
      this.floatScreen(`進入${S.theme.name}`, 'gold');
    }
    this.L.scroll = S.scroll;
    this.L.gruntHp = S.gruntHp;
    for (const e of S.events) this.pushEvent({ ...e, t: t + e.t });
    E.segStart = t; E.segLen = S.duration;
    E.nextT = t + S.duration;
    E.seg++;
    this.levelIdx = E.i;
    E.i += C.ENDLESS.step;
  }

  setupSquad(up) {
    this.t = 0; this.evI = 0; this.kills = 0;
    this.baseDmg = (1 + 0.1 * up.atk) / C.CROWD;
    this.baseInterval = C.BASE_FIRE_INTERVAL / (1 + 0.08 * up.rate);
    this.buff = { atk: 0, rate: 0, pierce: 0, spread: 0 };
    this.overflow = 0;
    this.woundAcc = 0;
    this.centerX = 0; this.targetX = 0;
    const n = Math.min((3 + up.count) * C.CROWD, C.SQUAD_CAP);
    for (let i = 0; i < n; i++) this.units.push(this.newUnit(SLOTS[i][0], SLOTS[i][1]));
    this.ended = false; this.win = false; this.endTimer = 0;
    this.running = true;
  }

  newUnit(x, z) {
    return { x, z, cd: Math.random() * this.fireInterval(), phase: Math.random() * 6.28 };
  }
  // 打 Boss 時射程變長（Boss 很大，遠遠就打得到）；平常要等小兵走近
  bulletRange() { return this.boss && this.boss.hp > 0 ? C.BOSS_RANGE : C.BULLET_RANGE; }
  // 小兵造成的傷害先累積，滿 WOUND_PER_UNIT 才倒一個人
  wound(n) {
    this.woundAcc = (this.woundAcc || 0) + n;
    if (this.woundAcc < C.WOUND_PER_UNIT) return false;
    this.woundAcc -= C.WOUND_PER_UNIT;
    return true;
  }
  fireInterval() { return this.baseInterval / (1 + 0.3 * this.buff.rate); }
  bulletDmg() { return this.baseDmg * (1 + 0.5 * this.buff.atk) * (1 + this.overflow); }
  squadR() { return C.SLOT_SPACING * Math.sqrt(Math.max(1, this.units.length)) + 0.3; }

  setTarget(x) { this.targetX = clamp(x, -C.TRACK_HALF + 0.4, C.TRACK_HALF - 0.4); }

  finish(win) {
    if (this.ended) return;
    this.ended = true;
    this.win = win;
    this.endTimer = win ? 1.8 : 1.3;
    const L = this.L;
    let progress = 1;
    if (!win) {
      progress = Math.min(1, this.t / L.bossT) * 0.8;
      if (this.boss) progress += 0.2 * (1 - this.boss.hp / this.boss.maxHp);
    }
    const R = C.REWARD;
    if (this.endless) {
      const E = this.endless;
      const segFrac = Math.min(1, (this.t - E.segStart) / E.segLen);
      const coins = Math.round(E.coins + C.levelCoins(this.levelIdx) * C.ENDLESS.segCoin * segFrac + this.kills * R.perKill);
      this.result = { coins, kills: this.kills, progress: 1, endless: true, dist: Math.floor(E.dist), bosses: E.bosses };
      sfx.fail();
      return;
    }
    const coins = Math.round((R.base + R.perLevel * this.levelIdx) * (win ? 1 : R.failRatio * progress) + this.kills * R.perKill);
    this.result = { coins, kills: this.kills, progress };
    if (win) sfx.win(); else sfx.fail();
  }

  // ======================================================== 每一幀
  update(dt) {
    this.time += dt;
    if (!this.running) return;
    const sp = this.L.scroll;
    this.t += dt;

    if (!this.ended) {
      if (this.endless) { this.endlessTick(); this.endless.dist += sp * dt; }
      const ev = this.L.events;
      while (this.evI < ev.length && ev[this.evI].t <= this.t) this.spawnEvent(ev[this.evI++]);
    }

    this.trackTex.offset.y += sp * dt / this.trackTile;
    this.updateDeco(sp * dt);

    this.centerX += (this.targetX - this.centerX) * Math.min(1, dt * 12);

    // 先移動場景物件，再移動子彈並判定碰撞
    this.updateGates(dt, sp);
    this.updateChests(dt, sp);
    this.updateEnemies(dt, sp);
    this.updateBoss(dt);
    this.updateUnits(dt);
    this.updateBullets(dt);
    this.updateCorpses(dt);
    this.shake = Math.max(0, this.shake - dt * 1.5);

    if (!this.ended && this.units.length === 0) this.finish(false);
    if (this.ended) {
      this.endTimer -= dt;
      if (this.endTimer <= 0) {
        this.running = false;
        this.hooks.end(this.win, this.result);
      }
    }

    const b = this.boss;
    const E = this.endless;
    let progress = b ? b.hp / b.maxHp : Math.min(1, this.t / this.L.bossT);
    if (E && !b) {
      // 無盡模式：進度條 = 離下一隻 Boss 還有多遠
      const segFrac = Math.min(1, (this.t - E.segStart) / E.segLen);
      const done = E.seg === 0 ? 0 : ((E.seg - 1) % C.ENDLESS.bossEvery) + segFrac;
      progress = Math.min(1, done / C.ENDLESS.bossEvery);
    }
    this.hooks.hud({
      units: this.units.length,
      boss: !!b,
      progress,
      endless: E ? { dist: Math.floor(E.dist), bosses: E.bosses } : null,
    });
  }

  spawnEvent(e) {
    const H = C.TRACK_HALF - 0.1;
    switch (e.type) {
      case 'gate':
        this.spawnGate(e.left, -H, -0.1);
        this.spawnGate(e.right, 0.1, H);
        break;
      case 'grunts': this.spawnWall(e.n, e.x, C.SPAWN_Z); break;
      case 'big': this.spawnEnemy('big', e.x, C.SPAWN_Z, e.hp); break;
      case 'chest': this.spawnChest(e); break;
      case 'boss': this.spawnBoss(e); break;
    }
  }

  // ------------------------------------------------ 門
  spawnGate(op, x0, x1) {
    const w = x1 - x0;
    const mesh = new THREE.Group();
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, 2), this.gateMaterial(op));
    panel.position.y = 1.15;
    mesh.add(panel);
    for (const px of [x0, x1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.3, 0.12), this.gatePostMat);
      post.position.set(px - (x0 + x1) / 2, 1.15, 0);
      mesh.add(post);
    }
    mesh.position.set((x0 + x1) / 2, 0, C.SPAWN_Z);
    this.scene.add(mesh);
    this.gates.push({ id: ++this.gateId, op, x0, x1, z: C.SPAWN_Z, prevZ: C.SPAWN_Z, mesh, panel, flash: 0, used: false });
  }

  updateGates(dt, sp) {
    for (let i = this.gates.length - 1; i >= 0; i--) {
      const g = this.gates[i];
      g.prevZ = g.z;
      g.z += sp * dt;
      g.mesh.position.z = g.z;
      g.flash -= dt;
      g.panel.scale.y = g.flash > 0 ? 1.1 : 1;
      // 門經過軍團時，中心在哪一邊就吃哪一扇門
      if (!g.used && g.prevZ < 0 && g.z >= 0) {
        g.used = true;
        const inside = g.x1 <= 0 ? this.centerX < 0 : this.centerX >= 0;
        if (inside && !this.ended && this.units.length) this.applyGate(g);
      }
      if (g.z > 8) {
        this.scene.remove(g.mesh);
        g.panel.geometry.dispose();
        this.gates.splice(i, 1);
      }
    }
  }

  // ------------------------------------------------ 寶箱
  spawnChest(e) {
    const mesh = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.8, 0.8), this.chestMat);
    const band = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.14, 0.84), this.chestBandMat);
    band.position.y = 0.12;
    mesh.add(box, band);
    mesh.position.set(e.x, 0.42, C.SPAWN_Z);
    this.scene.add(mesh);
    const label = this.makeLabel('chest');
    this.chests.push({ x: e.x, z: C.SPAWN_Z, hp: e.hp, buff: e.buff, mesh, label, flash: 0, shown: -1 });
  }

  updateChests(dt, sp) {
    for (let i = this.chests.length - 1; i >= 0; i--) {
      const c = this.chests[i];
      c.z += sp * dt;
      c.mesh.position.z = c.z;
      c.flash -= dt;
      const s = c.flash > 0 ? 1.08 : 1;
      c.mesh.scale.set(s, s, s);
      if (c.hp <= 0 || c.z > 6) {
        this.scene.remove(c.mesh);
        c.label.remove();
        this.chests.splice(i, 1);
      }
    }
    this.chestMat.emissive.setHex(this.chests.some(c => c.flash > 0) ? 0x553300 : 0x000000);
  }

  openChest(c) {
    // 無盡模式寶箱開不完，每種增益最多疊 ENDLESS.buffCap 層
    if (!this.endless || this.buff[c.buff] < C.ENDLESS.buffCap) this.buff[c.buff]++;
    for (const u of this.units) u.cd = Math.min(u.cd, this.fireInterval());
    const info = C.BUFFS[c.buff];
    this.floatAt(`${info.icon} ${info.label}`, this.centerX, 1.6, 0, 'gold');
    this.floatAt('💥', c.x, 0.8, c.z, 'gold');
    sfx.chest();
    vibrate(40);
    this.shake = Math.max(this.shake, 0.25);
    // 碎片
    for (let k = 0; k < 10; k++) {
      this.corpses.push({
        x: c.x, y: 0.4, z: c.z, vx: (Math.random() - 0.5) * 8, vy: 5 + Math.random() * 5, vz: (Math.random() - 0.5) * 6,
        rot: 0, spin: (Math.random() - 0.5) * 20, t: 0, base: COL.white, scale: 0.6, life: 0.8, gold: true,
      });
    }
  }

  // ------------------------------------------------ 敵人
  spawnGroup(n, x, z) {
    const R = Math.sqrt(n) * 0.24;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * R;
      this.spawnEnemy('grunt', clamp(x + Math.cos(a) * r, -C.TRACK_HALF + 0.3, C.TRACK_HALF - 0.3), z + Math.sin(a) * r);
    }
  }

  // 一整排鋪滿跑道寬度的敵人牆（人多時往後疊很多排），x 決定哪一邊比較厚
  spawnWall(n, x, z) {
    const W = C.TRACK_HALF - 0.25, gap = 0.3;
    const cols = Math.floor(W * 2 / gap) + 1;
    // 每波最長約 45 格，人再多就排更密（不然尾巴會拖到 Boss 戰）
    const rowGap = Math.max(0.45, Math.min(0.85, 45 / Math.ceil(n / cols)));
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / cols);
      let ex = -W + (i % cols) * gap + (Math.random() - 0.5) * 0.2;
      ex += (x - ex) * 0.15 * Math.random();          // 稍微往 x 那邊集中
      this.spawnEnemy('grunt', clamp(ex, -W, W), z - row * rowGap + (Math.random() - 0.5) * 0.25);
    }
  }

  spawnEnemy(kind, x, z, hp) {
    const k = C.ENEMY[kind];
    const e = {
      kind, x, z, r: k.r, walk: k.walk * (0.9 + Math.random() * 0.2), lives: k.lives, scale: k.scale,
      hp: hp ?? this.L.gruntHp, ox: Math.random() * 2 - 1, flash: 0, phase: Math.random() * 6.28, dead: false,
      label: null, shown: -1,
    };
    e.maxHp = e.hp;
    if (kind === 'big') e.label = this.makeLabel('big');
    this.enemies.push(e);
    return e;
  }

  killEnemy(e, push = 3) {
    if (e.dead) return;
    e.dead = true;
    this.kills++;
    if (e.label) { e.label.remove(); e.label = null; }
    this.corpses.push({
      x: e.x, y: 0, z: e.z, vx: (Math.random() - 0.5) * 3, vy: 4 + Math.random() * 3, vz: -push - Math.random() * 2,
      rot: 0, spin: -6 - Math.random() * 6, t: 0, base: COL.enemy, scale: e.scale, life: 1.1,
    });
    sfx.kill();
  }

  killUnit(i, fromX = null, push = 4) {
    const u = this.units.splice(i, 1)[0];
    if (!u) return;
    const dir = fromX === null ? (Math.random() - 0.5) : Math.sign(u.x - fromX || 1);
    this.corpses.push({
      x: u.x, y: 0, z: u.z, vx: dir * (1 + Math.random() * 3), vy: 4 + Math.random() * 4, vz: push * (0.6 + Math.random() * 0.6),
      rot: 0, spin: 6 + Math.random() * 6, t: 0, base: COL.ally, scale: 1, life: 1.1,
    });
    sfx.lose();
    vibrate(15);
  }

  updateEnemies(dt, sp) {
    const R = this.squadR();
    const units = this.units;
    for (const e of this.enemies) {
      if (e.dead) continue;
      e.z += (sp + e.walk) * dt;
      e.flash -= dt;
      // 靠近時朝軍團包抄
      if (e.z > C.ENCIRCLE_Z && units.length) {
        const tx = this.centerX + e.ox * R * 0.8;
        e.x = clamp(e.x + clamp(tx - e.x, -2.6 * dt, 2.6 * dt), -C.TRACK_HALF + 0.25, C.TRACK_HALF - 0.25);
      }
      // 撞上我方：一換一（大個子 3 換 1）
      if (e.z > -R - 1.5 && units.length) {
        const rr = (e.r + 0.2) * (e.r + 0.2);
        for (let i = units.length - 1; i >= 0; i--) {
          const u = units[i];
          const dx = u.x - e.x, dz = u.z - e.z;
          if (dx * dx + dz * dz < rr) {
            if (e.kind === 'grunt') {
              // 小兵很多很弱：撞上就死，累積幾下才倒一個我方
              this.killEnemy(e, 1);
              if (this.wound(1)) this.killUnit(i, e.x);
              break;
            }
            this.killUnit(i, e.x);
            if (--e.lives <= 0) { this.killEnemy(e, 1); break; }
          }
        }
      }
      // 突破防線
      if (!e.dead && e.z > 3) {
        e.dead = true;
        if (e.label) { e.label.remove(); e.label = null; }
        if (units.length && !this.ended && (e.kind !== 'grunt' || this.wound(1))) {
          this.killUnit(Math.floor(Math.random() * units.length));
          this.floatAt('突破!', e.x, 1, 1, 'red');
        }
      }
    }
    if (this.enemies.some(e => e.dead)) this.enemies = this.enemies.filter(e => !e.dead);
  }

  // ------------------------------------------------ Boss
  spawnBoss(e) {
    const s = e.scale;
    this.bossGroup.visible = true;
    this.bossGroup.scale.setScalar(s);
    this.bossGroup.rotation.set(0, 0, 0);
    this.boss = {
      kind: e.kind, x: 0, y: 0, z: -60, hp: e.hp, maxHp: e.hp, scale: s, r: 1.25 * s,
      K: this.bossStats(e),
      state: 'walk', timer: 0, jumpT: 3, summonT: 3, flash: 0, speed: (C.BOSS_KINDS[e.kind].speed || 3.2) * e.mods.speed, dying: 0,
      label: this.makeLabel('boss', `<div class="name">${e.name}</div><div class="hp"><i></i></div>`),
    };
    this.boss.bar = this.boss.label.querySelector('i');
    sfx.boss();
    playMusic('boss', this.area);
    this.floatScreen('⚠ BOSS 來襲', 'huge');
  }

  // 種類的基本招式 × 這隻魔王自己的浮動
  bossStats(e) {
    const K = C.BOSS_KINDS[e.kind], m = e.mods;
    return {
      charge: K.charge, chargeAt: m.chargeAt,
      jump: K.jump && K.jump * m.jump,
      summon: K.summon && K.summon * m.summon,
      summonN: K.summonN && Math.max(4, K.summonN + m.summonN) * C.ENEMY_CROWD,
    };
  }

  updateBoss(dt) {
    const b = this.boss;
    if (!b) return;
    const G = this.bossGroup;

    if (b.dying > 0) {
      b.dying -= dt;
      b.y += dt * 6; b.z -= dt * 6;
      G.rotation.x -= dt * 3;
      G.position.set(b.x, b.y, b.z);
      this.bossMat.emissive.setHex(0x888888);
      if (b.dying <= 0) {
        G.visible = false; b.label.remove();
        if (this.endless) this.boss = null;   // 無盡模式：等下一隻
      }
      return;
    }
    if (b.hp <= 0) return;

    b.flash -= dt;
    const lim = C.TRACK_HALF - 0.6;
    let squash = 1;
    if (b.state === 'walk') {
      const charging = b.K.charge && b.z > b.K.chargeAt;
      const spd = charging ? 6 : b.speed;
      if (b.z < -0.4) b.z += spd * dt;
      b.x += clamp(this.centerX - b.x, -1.3 * dt, 1.3 * dt);
      b.x = clamp(b.x, -lim, lim);
      if (b.K.jump) {
        b.jumpT -= dt;
        if (b.jumpT <= 0 && b.z > -60 && b.z < -5) {
          b.state = 'tele'; b.timer = 1.1;
          b.sx = b.x; b.sz = b.z;
          b.lx = clamp(this.centerX, -lim, lim);
          b.lz = Math.min(b.z + 10, -1);
          b.slamR = 2.4 * b.scale;
          this.warn.visible = true;
          this.warn.position.set(b.lx, 0.05, b.lz);
          this.warn.scale.setScalar(b.slamR);
        }
      }
      if (b.K.summon) {
        b.summonT -= dt;
        if (b.summonT <= 0) {
          b.summonT = b.K.summon;
          this.spawnGroup(b.K.summonN, b.x, b.z + 2.5);
          this.floatAt('召喚!', b.x, 4.5, b.z, 'red');
        }
      }
    } else if (b.state === 'tele') {
      b.timer -= dt;
      squash = 0.8 + 0.2 * Math.max(0, b.timer / 1.1);
      this.warn.material.opacity = 0.25 + 0.25 * Math.abs(Math.sin(this.time * 14));
      if (b.timer <= 0) { b.state = 'air'; b.timer = 0.55; }
    } else if (b.state === 'air') {
      b.timer -= dt;
      const p = 1 - Math.max(0, b.timer) / 0.55;
      b.x = lerp(b.sx, b.lx, p);
      b.z = lerp(b.sz, b.lz, p);
      b.y = Math.sin(Math.PI * p) * 5;
      if (b.timer <= 0) {
        b.y = 0; b.state = 'walk';
        b.jumpT = b.K.jump;
        this.warn.visible = false;
        this.slam(b.lx, b.lz, b.slamR);
      }
    }

    // 身體碰到的小兵全部被撞飛
    if (b.state !== 'air') {
      const rr = (b.r + 0.25) * (b.r + 0.25);
      for (let i = this.units.length - 1; i >= 0; i--) {
        const u = this.units[i];
        const dx = u.x - b.x, dz = u.z - b.z;
        if (dx * dx + dz * dz < rr) this.killUnit(i, b.x, 9);
      }
    }

    const walkBob = b.state === 'walk' ? Math.abs(Math.sin(this.time * 6)) * 0.15 : 0;
    G.position.set(b.x, b.y + walkBob, b.z);
    G.scale.set(b.scale, b.scale * squash, b.scale);
    this.bossMat.emissive.setHex(b.flash > 0 ? 0x666666 : 0x000000);
  }

  slam(x, z, r) {
    const rr = r * r;
    for (let i = this.units.length - 1; i >= 0; i--) {
      const u = this.units[i];
      const dx = u.x - x, dz = u.z - z;
      if (dx * dx + dz * dz < rr) this.killUnit(i, x, 8);
    }
    this.shake = 0.7;
    sfx.thud();
    vibrate(90);
  }

  damageBoss(dmg) {
    const b = this.boss;
    b.hp -= dmg;
    b.flash = 0.05;
    if (b.hp <= 0) {
      b.hp = 0;
      b.dying = 1.4;
      this.warn.visible = false;
      this.kills += 10;
      sfx.chest(); sfx.thud();
      vibrate(150);
      this.shake = 0.8;
      for (const e of this.enemies) this.killEnemy(e, 6);
      const E = this.endless;
      if (E) {
        // 無盡模式：打倒 Boss 不結束，拿獎勵繼續跑
        const bonus = C.levelCoins(E.i) * C.ENDLESS.bossCoin;
        E.coins += bonus;
        E.bosses++; E.bossN++;
        E.inBoss = false;
        E.nextT = this.t + 2;
        this.floatScreen(`Boss 擊倒! +${Math.round(bonus)} 🪙`, 'gold');
        playMusic('level', this.area);
        return;
      }
      this.floatScreen('勝利!', 'gold');
      this.finish(true);
    }
  }

  // ------------------------------------------------ 我方
  updateUnits(dt) {
    const iv = this.fireInterval();
    const dmg = this.bulletDmg();
    const k = Math.min(1, dt * 10);
    const lim = C.TRACK_HALF - 0.22;
    const R = C.SLOT_SPACING * Math.sqrt(Math.max(1, this.units.length));
    const side = Math.sign(this.centerX) || 1;
    const squeeze = clamp((lim - Math.abs(this.centerX)) / R, 0.1, 1);
    let fired = false;
    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i];
      const s = SLOTS[i];
      // 靠近護欄那一側的陣型被壓扁，整團都留在路上
      const ox = Math.sign(s[0]) === side ? s[0] * squeeze : s[0];
      u.x += (this.centerX + ox - u.x) * k;
      u.z += (s[1] - u.z) * k;
      if (this.ended) continue;
      u.cd -= dt;
      if (u.cd <= 0) {
        u.cd += iv;
        if (u.cd < 0) u.cd = Math.random() * iv;
        this.fire(u, dmg);
        fired = true;
      }
    }
    if (fired) sfx.shoot();
  }

  fire(u, dmg) {
    const cnt = 1 + this.buff.spread;
    for (let k = 0; k < cnt; k++) {
      const a = (k - (cnt - 1) / 2) * 0.1;
      this.addBullet(u.x, u.z - 0.4, Math.sin(a) * C.BULLET_SPEED, -Math.cos(a) * C.BULLET_SPEED, dmg, this.buff.pierce);
    }
  }

  // 子彈滿了就把傷害併到現有子彈上，總火力不會損失
  addBullet(x, z, vx, vz, dmg, pierce) {
    if (this.bullets.length >= C.BULLET_CAP) {
      const n = this.bullets.length;
      this.bullets[(this.mergeI++) % n].dmg += dmg;
      return;
    }
    const b = this.bulletPool.pop() || {};
    b.x = x; b.z = z; b.prevZ = z; b.vx = vx; b.vz = vz;
    b.dmg = dmg; b.pierce = pierce; b.last = null;
    this.bullets.push(b);
  }

  // ------------------------------------------------ 加人門
  applyGate(g) {
    const op = C.GATE_OPS[g.op];
    const n = this.units.length;
    const target = Math.max(0, Math.round(op.apply(n)));
    g.flash = 0.25;
    if (target > n) {
      const add = Math.min(target, C.SQUAD_CAP) - n;
      for (let i = 0; i < add; i++) {
        this.units.push(this.newUnit(this.centerX + (Math.random() - 0.5) * 1.5, -0.8 - Math.random() * 0.8));
      }
      const extra = target - n - add;   // 超過上限的部分換算 ATK
      if (add > 0) this.floatAt(`+${add}`, this.centerX, 1.6, 0, 'plus');
      if (extra > 0) {
        this.overflow += extra * C.OVERFLOW_ATK;
        if (this.endless) this.overflow = Math.min(this.overflow, C.ENDLESS.overflowCap);
        this.floatAt(`ATK+${Math.round(extra * C.OVERFLOW_ATK * 100)}%`, this.centerX, 2.6, 0, 'gold');
      }
      sfx.join();
      vibrate(30);
    } else if (target < n) {
      for (let i = n - 1; i >= target; i--) this.killUnit(i, this.centerX, 2);
      this.floatAt(`-${n - target}`, this.centerX, 1.6, 0, 'red');
    }
  }

  // ------------------------------------------------ 子彈
  updateBullets(dt) {
    // 敵人很多，先依 x 分格，子彈只跟附近格子比對
    const bk = this.buckets || (this.buckets = Array.from({ length: BUCKET_N * ZN }, () => []));
    for (const q of bk) if (q.length) q.length = 0;
    for (const e of this.enemies) if (!e.dead) bk[clamp(Math.floor((e.x + BUCKET_OFF) / BUCKET_W), 0, BUCKET_N - 1) * ZN + zCell(e.z)].push(e);
    const arr = this.bullets;
    const range = this.bulletRange();
    let w = 0;
    for (let i = 0; i < arr.length; i++) {
      const b = arr[i];
      b.prevZ = b.z;
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      let alive = b.z > range && Math.abs(b.x) < C.TRACK_HALF + 0.3;
      if (alive) alive = this.bulletHits(b);
      if (alive) arr[w++] = b; else this.bulletPool.push(b);
    }
    arr.length = w;
  }

  bulletHits(b) {
    // 寶箱（會擋子彈）
    for (const c of this.chests) {
      if (c.hp <= 0) continue;
      if (Math.abs(b.x - c.x) < 0.65 && c.z + 0.45 >= b.z && c.z - 0.45 <= b.prevZ) {
        c.hp -= b.dmg;
        c.flash = 0.06;
        if (c.hp <= 0) this.openChest(c);
        return false;
      }
    }
    // 敵人（掃過整段位移，避免高速穿透）；只查子彈所在 x 格子附近的敵人
    const bi = Math.floor((b.x + BUCKET_OFF) / BUCKET_W);
    const z0 = zCell(b.z - 0.6), z1 = zCell(b.prevZ + 0.75);
    for (let q = Math.max(0, bi - 1); q <= Math.min(BUCKET_N - 1, bi + 1); q++)
    for (let zq = z0; zq <= z1; zq++)
    for (const e of this.buckets[q * ZN + zq]) {
      if (e.dead || e === b.last) continue;
      const r = e.r;
      if (Math.abs(b.x - e.x) < r && e.z + r >= b.z && e.z - r <= b.prevZ + 0.15) {
        e.flash = 0.07;
        sfx.hit();
        // 傷害有剩就繼續往後打（敵人很弱很多，一顆子彈可以連殺好幾隻）
        if (b.dmg > e.hp) {
          b.dmg -= e.hp; e.hp = 0;
          this.killEnemy(e);
          b.last = e;
          continue;
        }
        e.hp -= b.dmg;
        if (e.hp <= 0) this.killEnemy(e);
        if (b.pierce > 0) { b.pierce--; b.last = e; continue; }
        return false;
      }
    }
    // Boss
    const bo = this.boss;
    if (bo && bo.hp > 0) {
      const r = bo.r;
      if (Math.abs(b.x - bo.x) < r && bo.z + r >= b.z && bo.z - r <= b.prevZ) {
        this.damageBoss(b.dmg);
        return false;
      }
    }
    return true;
  }

  updateCorpses(dt) {
    for (let i = this.corpses.length - 1; i >= 0; i--) {
      const c = this.corpses[i];
      c.t += dt;
      c.vy -= 22 * dt;
      c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
      if (c.y < 0) { c.y = 0; c.vy *= -0.3; c.vx *= 0.6; c.vz *= 0.6; }
      c.rot += c.spin * dt;
      if (c.t > c.life) this.corpses.splice(i, 1);
    }
  }

  // ======================================================== 文字
  makeLabel(cls, html = '') {
    const el = document.createElement('div');
    el.className = 'lbl ' + cls;
    el.innerHTML = html;
    el.style.display = 'none';
    this.labelLayer.appendChild(el);
    return el;
  }

  project(x, y, z) {
    v3.set(x, y, z).project(this.camera);
    return [(v3.x + 1) / 2 * this.width, (1 - v3.y) / 2 * this.height, v3.z < 1];
  }

  placeLabel(el, x, y, z) {
    const [sx, sy, vis] = this.project(x, y, z);
    if (!vis || z < -75) { el.style.display = 'none'; return; }
    el.style.display = '';
    el.style.left = sx + 'px';
    el.style.top = sy + 'px';
  }

  floatAt(text, x, y, z, cls) {
    const [sx, sy] = this.project(x, y, z);
    this.floatEl(text, sx, sy, cls);
  }
  floatScreen(text, cls) { this.floatEl(text, this.width / 2, this.height * 0.35, cls); }
  floatEl(text, sx, sy, cls) {
    const el = document.createElement('div');
    el.className = 'float ' + cls;
    el.textContent = text;
    el.style.left = sx + 'px';
    el.style.top = sy + 'px';
    el.addEventListener('animationend', () => el.remove());
    this.labelLayer.appendChild(el);
  }

  // ======================================================== 畫面
  render() {
    // 天空色調慢慢變（劇情拿到碎片、結局天空變回藍色）
    if (Math.abs(this.skyCur - this.skyRed) > 0.001 || Math.abs(this.skyBlueCur - this.skyBlue) > 0.001) {
      this.skyCur += Math.sign(this.skyRed - this.skyCur) * Math.min(Math.abs(this.skyRed - this.skyCur), 0.004);
      this.skyBlueCur += Math.sign(this.skyBlue - this.skyBlueCur) * Math.min(Math.abs(this.skyBlue - this.skyBlueCur), 0.008);
      this.paintSky();
    }
    // 鏡頭震動
    const s = this.shake;
    const goal = this.fpv && this.running ? 1 : 0;   // 選單、結算畫面維持俯視
    this.camT += (goal - this.camT) * 0.12;
    if (Math.abs(goal - this.camT) < 0.001) this.camT = goal;
    let t = this.camT * this.camT * (3 - 2 * this.camT);   // 平滑曲線
    // 第一人稱時藏起寶箱（槍械）和大個子頭上的數字，不然擋視線（Boss 血條照常顯示）
    const fpvOn = this.camT > 0.5;
    if (fpvOn !== this.labelFpv) { this.labelFpv = fpvOn; this.labelLayer.classList.toggle('fpv', fpvOn); }
    const St = this.story;
    if (St) {
      // 劇情：鏡頭慢慢推到說話的人；阿布說話時跳動、魔王輕輕上下浮
      const [p, a] = STORY_SHOTS[St.shot];
      this.camPos.lerp(v3.set(...p), 0.05);
      this.camAim.lerp(v3.set(...a), 0.05);
      t = 0;
      this.abu.position.y = St.abuTalk ? Math.abs(Math.sin(this.time * 9)) * 0.08 : 0;
      this.bossGroup.position.y = St.bossBase + Math.sin(this.time * 2) * (St.holo ? 0.4 : 0.06);
      this.time += 1 / 60;   // 劇情時 update 沒在跑，讓動畫時間照樣前進
    } else {
      // 第一人稱位置：軍團正後方、略高於小人頭頂，看向遠方跑道
      const fx = this.centerX, fz = this.squadR() + 0.9;
      this.camPos.set(fx, 1.5, fz).lerp(this.camBase, 1 - t);
      this.camAim.set(fx * 0.6, 0.4, -30).lerp(this.camLook, 1 - t);
    }
    const ss = s * (1 - 0.5 * t);   // 第一人稱時震動減半，不然會暈
    this.camera.position.set(
      this.camPos.x + (Math.random() - 0.5) * ss,
      this.camPos.y + (Math.random() - 0.5) * ss,
      this.camPos.z);
    this.camera.lookAt(this.camAim);
    const fov = this.baseFov + 15 * t;   // 第一人稱視角開大一點，看得到整條路寬
    if (Math.abs(this.camera.fov - fov) > 0.01) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
    this.camera.updateMatrixWorld();

    const am = this.allyMesh, em = this.enemyMesh;
    let ka = 0, ke = 0;
    // walk：擺動幅度（0＝站著不動，例如屍體、劇情、選單）
    const put = (enemy, x, y, z, rx, scale, col, phase = 0, walk = 0) => {
      const m = enemy ? em : am;
      const k = enemy ? ke : ka;
      if (k >= PEOPLE_CAP) return;
      dummy.position.set(x, y, z);
      dummy.rotation.set(rx, 0, 0);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      m.setMatrixAt(k, dummy.matrix);
      m.setColorAt(k, col);
      m.userData.anim.setXY(k, phase, walk);
      if (enemy) ke++; else ka++;
    };
    this.uWalkTime.value = this.time;
    const PS = C.PERSON_SCALE;
    const walking = this.running && !this.ended ? 1 : 0;   // 劇情、選單、結算時站著
    for (const u of this.units) put(false, u.x, 0, u.z, 0, PS, COL.ally, u.phase, walking);
    for (const e of this.enemies) {
      put(true, e.x, 0, e.z, 0.12, e.scale * PS * C.ENEMY_DRAW, e.flash > 0 ? COL.white : COL.enemy, e.phase, walking);
    }
    for (const c of this.corpses) {
      let col;
      if (c.gold) col = tmpCol.setHex(0xffc83d);
      else if (c.t < 0.1) col = COL.white;          // 受擊瞬間變白
      else col = tmpCol.copy(c.base).lerp(COL.gray, Math.min(1, (c.t - 0.1) * 3));
      const fade = c.t > c.life - 0.25 ? Math.max(0.01, (c.life - c.t) / 0.25) : 1;
      const isEnemy = c.base === COL.enemy;
      put(isEnemy, c.x, c.y, c.z, c.rot, c.scale * fade * (c.gold ? 1 : PS * (isEnemy ? C.ENEMY_DRAW : 1)), col);
    }
    for (const [m, k] of [[am, ka], [em, ke]]) {
      m.count = k;
      m.instanceMatrix.needsUpdate = true;
      m.userData.anim.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }

    // 子彈
    const bm = this.bulletMesh;
    const base = this.running ? this.bulletDmg() : 1;
    const range = this.bulletRange();
    let n = 0;
    for (const b of this.bullets) {
      const fade = Math.min(1, Math.max(0.15, (b.z - range) / 5));   // 快到射程盡頭時縮小
      const sc = Math.min(2.4, Math.sqrt(b.dmg / base)) * (1 + 0.25 * Math.min(3, this.buff?.atk || 0)) * fade;
      dummy.position.set(b.x, 0.5, b.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(sc, sc, sc * 1.8);
      dummy.updateMatrix();
      bm.setMatrixAt(n++, dummy.matrix);
    }
    bm.count = n;
    bm.instanceMatrix.needsUpdate = true;
    this.bulletMat.color.setHex(this.buff && this.buff.atk > 0 ? 0xff6a1a : 0xffd23f);

    // 光環
    const anyBuff = this.buff && (this.buff.atk + this.buff.rate + this.buff.pierce + this.buff.spread) > 0;
    this.ring.visible = this.running && anyBuff && this.units.length > 0;
    if (this.ring.visible) {
      const R = this.squadR() + 0.2;
      this.ring.position.set(this.centerX, 0.04, 0);
      this.ring.scale.set(R, R, 1);
      this.ring.rotation.z = this.time;
    }

    // 場景上的數字
    for (const c of this.chests) {
      const hp = Math.ceil(c.hp);
      if (hp !== c.shown) { c.shown = hp; c.label.textContent = `${C.BUFFS[c.buff].icon} ${hp}`; }
      this.placeLabel(c.label, c.x, 1.2, c.z);
    }
    for (const e of this.enemies) {
      if (!e.label) continue;
      const hp = Math.ceil(e.hp);
      if (hp !== e.shown) { e.shown = hp; e.label.textContent = hp; }
      this.placeLabel(e.label, e.x, 1.6 * C.ENEMY_DRAW, e.z);
    }
    const b = this.boss;
    if (b && b.dying <= 0 && b.hp > 0) {
      b.bar.style.width = (b.hp / b.maxHp * 100) + '%';
      this.placeLabel(b.label, b.x, b.y + 4.4 * b.scale, b.z);
    }

    this.renderer.render(this.scene, this.camera);
  }
}
