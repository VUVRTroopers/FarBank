// The pixel-art pipeline: draw the 3D scene at low resolution, trace outlines from depth and normals,
// grade the colour, then scale it up with hard pixel edges.

import THREE from './three.js';

// How the reeds lean (reeds.js): a clump at height y goes over by `bend` (world x, z), more and more
// towards its top. It is here because the stamp below must follow them exactly.
export const REED_TALL = 0.8;            // a full-grown cattail, before its own size
export const BEND = /* glsl */`
  {
    vec3 b = vec3(bend.x, 0.0, bend.y);
    vec2 l = vec2(dot(normalize(instanceMatrix[0].xyz), b), dot(normalize(instanceMatrix[2].xyz), b));
    float u = max(0.0, position.y / ${REED_TALL.toFixed(2)}), k = pow(u, 1.7) * ${REED_TALL.toFixed(2)};
    p.x += l.x * k; p.z += l.y * k; p.y -= dot(l, l) * k * 0.42;
  }`;

const FULLSCREEN_VERT = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

// The stamp's shape: a thing where it stands, one of many (the reeds) where that one does, bent as it is.
const STAMP_VERT = /* glsl */`
  #ifdef USE_INSTANCING
    attribute vec2 bend;
  #endif
  void main() {
    vec4 p = vec4(position, 1.0);
    #ifdef USE_INSTANCING
      ${BEND}
      p = instanceMatrix * p;
    #endif
    gl_Position = projectionMatrix * modelViewMatrix * p;
  }
`;

// Outline + grade, at art resolution.
const POST_FRAG = /* glsl */`
  uniform sampler2D tColor;
  uniform sampler2D tDepth;
  uniform sampler2D tNormal;
  uniform vec2 texel;
  uniform float near;
  uniform float far;
  uniform float outline;      // 0 = off
  uniform vec3 grade;         // (saturation, contrast, warmth)
  uniform vec3 shadowTint;
  uniform float vignette;
  // The gorge being laid out afresh for a new board (raise.js): the picture as it was gives way to the new
  // one in six-sided patches of ground, lying the way the board's own cells do, from the river outwards.
  uniform sampler2D tWas;
  uniform float laid;         // how far along it is; 1 = all of it, and the old picture is not looked at
  uniform vec4 was;           // where a spot of this picture was in the old one: uv * xy + zw
  uniform vec4 ends;          // and where it will be once the camera has come to rest
  uniform vec2 ground, groundX, groundY;   // the ground under the picture's bottom left corner, and across and up it
  uniform vec3 patches;       // a patch's width, how far off the furthest ground is, and dice for this time
  varying vec2 vUv;

  float dice(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7)) + patches.z) * 43758.5453); }
  float inside(vec2 uv) { vec2 m = min(uv, 1.0 - uv); return min(m.x, m.y); }   // from the nearest edge of a picture
  // The patch over a spot: how open it is (0 to 1), and how far out in it the spot lies (1 at its sides).
  vec2 patchAt(vec2 uv) {
    vec2 at = ground + groundX * uv.x + groundY * uv.y, g = at / patches.x;
    float c = g.x / 1.7320508 - g.y, r = g.x / 1.7320508 + g.y, s = -c - r;
    vec3 k = floor(vec3(c, r, s) + 0.5), e = abs(k - vec3(c, r, s));
    if (e.x > e.y && e.x > e.z) k.x = -k.y - k.z; else if (e.y > e.z) k.y = -k.x - k.z;
    vec2 mid = vec2((k.x + k.y) * 0.8660254, (k.y - k.x) * 0.5), p = g - mid;
    float out_ = 2.0 * max(abs(p.y), max(abs(dot(p, vec2(0.8660254, 0.5))), abs(dot(p, vec2(0.8660254, -0.5)))));
    mid *= patches.x;
    // the river runs along (0.87, 0.5): the ground goes down from its middle out, a little sooner along it than across
    float far = length(vec2(dot(mid, vec2(0.8660254, 0.5)) * 0.6, dot(mid, vec2(-0.5, 0.8660254)))) / patches.y;
    float open = clamp((laid * 1.3 - far * 0.92 - dice(k.xy) * 0.08) / 0.3, 0.0, 1.0);
    vec2 centre = uv + inverse(mat2(groundX, groundY)) * (mid - at);
    float size = patches.x * 0.6 / max(length(groundX), length(groundY));     // about half a patch, as a share of the picture
    // as the view draws back, the old picture's edges come in: the patches along them open as they do
    float left = inside(centre * was.xy + was.zw) / was.x, come = inside(centre) - left;
    open = max(open, clamp(2.0 - left / size, 0.0, 1.0) * clamp(come / size * 2.0, 0.0, 1.0));
    // as it closes in, what is on its way out of sight is left as it was
    if (inside(centre * ends.xy + ends.zw) < -size * ends.x) open = 0.0;
    return vec2(open, out_);
  }

  float viewDepth(vec2 uv) {
    float d = texture2D(tDepth, uv).x;
    return near + d * (far - near);   // orthographic: depth is linear
  }
  vec3 normalAt(vec2 uv) { return texture2D(tNormal, uv).xyz * 2.0 - 1.0; }

  void main() {
    vec4 base = texture2D(tColor, vUv);
    vec3 col = base.rgb;

    if (outline > 0.0) {
      float dc = viewDepth(vUv);
      vec3 nc = normalAt(vUv);
      float dN = viewDepth(vUv + vec2(0.0, texel.y));
      float dS = viewDepth(vUv - vec2(0.0, texel.y));
      float dE = viewDepth(vUv + vec2(texel.x, 0.0));
      float dW = viewDepth(vUv - vec2(texel.x, 0.0));
      // A pixel on the near side of a depth step gets the dark outline.
      float gap = max(max(dN - dc, dS - dc), max(dE - dc, dW - dc));
      // Normal-pass alpha marks the surface: 1 solid, 0.5 smooth (water, falls), 0 soft (cloud).
      float aC = texture2D(tNormal, vUv).a;
      float depthEdge = smoothstep(0.18, 0.32, gap) * step(0.25, aC);   // soft surfaces carry no outline
      // Creases facing up/left catch a light edge (only where depth is continuous).
      // No creases on or against smooth and soft surfaces, so the shapes of whatever lies beneath a
      // surface never show through it.
      vec4 tN = texture2D(tNormal, vUv + vec2(0.0, texel.y));
      vec4 tW = texture2D(tNormal, vUv - vec2(texel.x, 0.0));
      vec3 nN = tN.xyz * 2.0 - 1.0, nW = tW.xyz * 2.0 - 1.0;
      float crease = (1.0 - dot(nc, nN)) * step(abs(dN - dc), 0.12) * step(0.75, tN.a) + (1.0 - dot(nc, nW)) * step(abs(dW - dc), 0.12) * step(0.75, tW.a);
      float bright = step(0.35, crease) * (1.0 - depthEdge) * step(0.75, aC);
      bool sky = texture2D(tDepth, vUv).x > 0.9999;
      if (!sky) {
        col = mix(col, col * 0.42 + shadowTint * 0.05, depthEdge * outline);
        col = mix(col, col * 1.22 + 0.015, bright * outline * 0.8);
      }
    }

    // Grade: saturation, contrast around mid-grey, warmth.
    float l = dot(col, vec3(0.299, 0.587, 0.114));
    col = mix(vec3(l), col, grade.x);
    col = (col - 0.18) * grade.y + 0.18;
    col *= vec3(1.0 + grade.z, 1.0, 1.0 - grade.z);
    vec2 c = vUv - 0.5;
    col *= 1.0 - vignette * dot(c, c) * 1.6;
    if (laid < 1.0) {
      vec2 it = patchAt(vUv);
      if (it.y >= it.x * 1.01) col = texture2D(tWas, clamp(vUv * was.xy + was.zw, 0.001, 0.999)).rgb;
      else if (it.x < 1.0 && it.y > it.x - 0.14) col = col * (1.0 + 0.3 * (1.0 - it.x)) + 0.05 * (1.0 - it.x);   // the rim of the opening catches the light
    }
    gl_FragColor = vec4(max(col, 0.0), 1.0);
  }
`;

// Scale up to the canvas with nearest sampling, shifting by a sub-art-pixel offset for smooth pans.
const BLIT_FRAG = /* glsl */`
  uniform sampler2D tPost;
  uniform vec2 scale;     // fraction of the low-res target the canvas shows
  uniform vec2 offset;    // in low-res uv
  varying vec2 vUv;
  void main() {
    vec2 uv = vUv * scale + offset;
    gl_FragColor = texture2D(tPost, uv);
    #include <colorspace_fragment>
  }
`;

// The same, for a picture that is to leave the graphics card (snap): the bytes are made here as a screen would show
// them, so that nothing hangs on what a card does with colours it keeps in its own way.
const PRINT_FRAG = /* glsl */`
  uniform sampler2D tPost;
  varying vec2 vUv;
  void main() {
    vec3 c = clamp(texture2D(tPost, vUv).rgb, 0.0, 1.0);
    gl_FragColor = vec4(mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)), 1.0);
  }
`;

export class PixelRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    r.setPixelRatio(1);
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.NoToneMapping;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.autoClear = true;

    this.artW = 2; this.artH = 2; this.pixel = 3;
    this.outlineWidth = 1;                   // in art pixels: how far the outline pass looks for an edge
    const nearest = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false };
    this.depthTex = new THREE.DepthTexture(2, 2);
    this.depthTex.type = THREE.UnsignedIntType;
    this.rtColor = new THREE.WebGLRenderTarget(2, 2, { ...nearest, colorSpace: THREE.SRGBColorSpace, depthTexture: this.depthTex, depthBuffer: true });
    this.rtNormal = new THREE.WebGLRenderTarget(2, 2, { ...nearest, depthBuffer: true });
    const picture = () => new THREE.WebGLRenderTarget(2, 2, { ...nearest, colorSpace: THREE.SRGBColorSpace, depthBuffer: false });
    this.rtPost = picture();
    this.rtWas = picture();                  // a finished picture put by, see keepPicture()

    this.normalMat = new THREE.MeshNormalMaterial();
    // Smooth surfaces (layer 2: water, falls) are stamped into the normal pass as "no crease here",
    // soft ones (layer 3: cloud) as "no crease and no outline".
    const stamp = a => new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      vertexShader: STAMP_VERT,
      fragmentShader: `void main() { gl_FragColor = vec4(0.5, 0.5, 1.0, ${a.toFixed(1)}); }`,
    });
    this.smoothMat = stamp(0.5);
    this.softMat = stamp(0);
    this.post = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT, fragmentShader: POST_FRAG, depthTest: false, depthWrite: false,
      uniforms: {
        tColor: { value: this.rtColor.texture }, tDepth: { value: this.depthTex }, tNormal: { value: this.rtNormal.texture },
        texel: { value: new THREE.Vector2(0.5, 0.5) }, near: { value: 1 }, far: { value: 100 },
        outline: { value: 1 }, grade: { value: new THREE.Vector3(1.12, 1.06, 0.02) },
        shadowTint: { value: new THREE.Color(0x1a1030) }, vignette: { value: 0.35 },
        tWas: { value: null }, laid: { value: 1 }, was: { value: new THREE.Vector4(1, 1, 0, 0) }, ends: { value: new THREE.Vector4(1, 1, 0, 0) },
        ground: { value: new THREE.Vector2() }, groundX: { value: new THREE.Vector2() }, groundY: { value: new THREE.Vector2() },
        patches: { value: new THREE.Vector3(1, 1, 0) },
      },
    });
    this.blit = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT, fragmentShader: BLIT_FRAG, depthTest: false, depthWrite: false,
      uniforms: { tPost: { value: this.rtPost.texture }, scale: { value: new THREE.Vector2(1, 1) }, offset: { value: new THREE.Vector2(0, 0) } },
    });
    this.quadScene = new THREE.Scene();
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.post);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
    this.normalPass = true;
  }

  // Size the canvas to its CSS box and pick the art-pixel size (device pixels per art pixel).
  setSize(cssW, cssH, dpr, pixel) {
    const w = Math.max(1, Math.round(cssW * dpr)), h = Math.max(1, Math.round(cssH * dpr));
    this.pixel = Math.max(1, Math.round(pixel));
    this.renderer.setSize(w, h, false);
    this.devW = w; this.devH = h;
    this.artW = Math.ceil(w / this.pixel); this.artH = Math.ceil(h / this.pixel);
    for (const rt of [this.rtColor, this.rtNormal, this.rtPost]) rt.setSize(this.artW, this.artH);
    this.post.uniforms.texel.value.set(this.outlineWidth / this.artW, this.outlineWidth / this.artH);
    // The canvas shows exactly w/pixel art pixels across.
    this.blit.uniforms.scale.value.set(w / (this.artW * this.pixel), h / (this.artH * this.pixel));
  }

  // Put the last picture by, for the next ones to take over from patch by patch (`laid`, 0 to 1).
  keepPicture() {
    [this.rtWas, this.rtPost] = [this.rtPost, this.rtWas];
    this.rtPost.setSize(this.artW, this.artH);
    this.blit.uniforms.tPost.value = this.rtPost.texture;
    this.post.uniforms.tWas.value = this.rtWas.texture;
    this.post.uniforms.laid.value = 0;
  }
  dropPicture() {
    if (!this.post.uniforms.tWas.value) return;
    this.post.uniforms.tWas.value = null;
    this.post.uniforms.laid.value = 1;
    this.rtWas.dispose();
  }

  render(scene, camera, opts = {}) {
    const r = this.renderer;
    this.draw(scene, camera);
    // scale to the canvas
    this.blit.uniforms.offset.value.set(opts.offsetX || 0, opts.offsetY || 0);
    this.quad.material = this.blit;
    r.setRenderTarget(null);
    r.render(this.quadScene, this.quadCam);
  }

  // A small picture of the scene through another camera, taken out of sight: the canvas goes on showing what it
  // showed. Gives its pixels (RGBA, from the top left) once the graphics card hands them over.
  async snap(scene, camera, w, h) {
    const r = this.renderer, u = this.post.uniforms, nearest = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false };
    const own = { rtColor: this.rtColor, rtNormal: this.rtNormal, rtPost: this.rtPost, depthTex: this.depthTex }, texel = u.texel.value.clone(), laid = u.laid.value;
    const depth = new THREE.DepthTexture(w, h);
    depth.type = THREE.UnsignedIntType;
    const film = {
      rtColor: new THREE.WebGLRenderTarget(w, h, { ...nearest, colorSpace: THREE.SRGBColorSpace, depthTexture: depth, depthBuffer: true }),
      rtNormal: new THREE.WebGLRenderTarget(w, h, { ...nearest, depthBuffer: true }),
      rtPost: new THREE.WebGLRenderTarget(w, h, { ...nearest, colorSpace: THREE.SRGBColorSpace, depthBuffer: false }), depthTex: depth,
    };
    const paper = new THREE.WebGLRenderTarget(w, h, { ...nearest, depthBuffer: false });
    this.print ||= new THREE.ShaderMaterial({ vertexShader: FULLSCREEN_VERT, fragmentShader: PRINT_FRAG, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { tPost: { value: null } } });
    const load = plate => { Object.assign(this, plate); u.tColor.value = plate.rtColor.texture; u.tDepth.value = plate.depthTex; u.tNormal.value = plate.rtNormal.texture; };
    try {
      try {
        load(film); u.texel.value.set(1 / w, 1 / h); u.laid.value = 1;
        this.draw(scene, camera);
        this.print.uniforms.tPost.value = film.rtPost.texture;
        this.quad.material = this.print;
        r.setRenderTarget(paper);
        r.render(this.quadScene, this.quadCam);
      }
      finally { load(own); u.texel.value.copy(texel); u.laid.value = laid; r.setRenderTarget(null); }
      const up = new Uint8Array(w * h * 4), px = new Uint8ClampedArray(w * h * 4);
      await r.readRenderTargetPixelsAsync(paper, 0, 0, w, h, up);
      for (let y = 0; y < h; y++) px.set(up.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);      // the card counts its rows from the bottom
      return px;
    } finally { film.rtColor.dispose(); film.rtNormal.dispose(); film.rtPost.dispose(); paper.dispose(); depth.dispose(); }
  }

  // The scene at art resolution, outlined and graded, into rtPost.
  draw(scene, camera) {
    const r = this.renderer;
    // 1. colour + depth
    r.setRenderTarget(this.rtColor);
    r.render(scene, camera);
    // 2. normals for crease lines (solid geometry on layer 0, then the smooth and soft surfaces)
    if (this.normalPass && this.post.uniforms.outline.value > 0) {
      const mask = camera.layers.mask;
      camera.layers.set(0);
      const bg = scene.background, fog = scene.fog;
      scene.background = null; scene.fog = null;
      scene.overrideMaterial = this.normalMat;
      r.setRenderTarget(this.rtNormal);
      r.setClearColor(0x8080ff, 1);
      r.clear();
      r.render(scene, camera);
      r.autoClear = false;
      for (const [layer, mat] of [[2, this.smoothMat], [3, this.softMat]]) {
        camera.layers.set(layer);
        scene.overrideMaterial = mat;
        r.render(scene, camera);
      }
      r.autoClear = true;
      scene.overrideMaterial = null;
      scene.background = bg; scene.fog = fog;
      camera.layers.mask = mask;
    }
    // 3. outline + grade at art resolution
    this.post.uniforms.near.value = camera.near;
    this.post.uniforms.far.value = camera.far;
    this.quad.material = this.post;
    r.setRenderTarget(this.rtPost);
    r.render(this.quadScene, this.quadCam);
  }
}
