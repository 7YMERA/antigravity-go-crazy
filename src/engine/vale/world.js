import * as T from "three";
import { random, ink, valley } from "./art.js";
import { pose, frame } from "./flight.js";
import { screen, paper, floatVert, floatFrag, blur, lake } from "./shaders.js";

export function world(canvas, gl, reference) {
  const renderer = new T.WebGLRenderer({ canvas, context: gl });
  renderer.info.autoReset = false;
  const camera = new T.OrthographicCamera(-1, 1, 0.5, -0.5, 0.01, 12);
  camera.position.z = 5;
  const scene = new T.Scene(),
    hero = new T.Group();
  scene.add(hero);
  const uniform = (value) => ({ value });
  const sky = new T.CanvasTexture(document.createElement("canvas"));
  const art = new T.CanvasTexture(ink(0, ""));
  const G = {
    time: uniform(0),
    aspect: uniform(1),
    wind: uniform(0),
    sky: uniform(sky),
    art: uniform(art),
  };
  const plane = new T.PlaneGeometry();
  function shader(vertexShader, fragmentShader, extra = {}, props = {}) {
    return new T.ShaderMaterial({
      uniforms: { ...G, ...extra },
      vertexShader,
      fragmentShader,
      ...props,
    });
  }
  function mesh(parent, geo, mat, order = 0) {
    const o = new T.Mesh(geo, mat);
    o.frustumCulled = false;
    o.renderOrder = order;
    parent.add(o);
    return o;
  }
  const flat = { depthWrite: false, depthTest: false };
  const add = { ...flat, blending: T.AdditiveBlending, transparent: true };
  mesh(
    scene,
    plane,
    shader(
      screen,
      `uniform sampler2D sky;varying vec2 v;
 void main(){vec3 c=texture2D(sky,v).rgb;gl_FragColor=vec4(pow(c,vec3(1.83))*.55,1.);}`,
      {},
      flat,
    ),
    -5,
  );
  const r = random(42);
  const swarm = new T.InstancedBufferGeometry().copy(plane);
  const seeds = new Float32Array(4 * 235);
  for (let i = 0; i < 235; i++) {
    const x = r(),
      y = r() ** 2 * 0.82;
    const size = (i < 18 ? 0.16 : 0.055) * (0.22 + 0.78 * r() ** 3);
    seeds.set([x, y, size, 0.045 + size * 1.4 + r() * 0.09], i * 4);
  }
  swarm.setAttribute("seed", new T.InstancedBufferAttribute(seeds, 4));
  swarm.instanceCount = 235;
  mesh(
    scene,
    swarm,
    shader(
      floatVert,
      floatFrag,
      {},
      { ...add, transparent: true, depthTest: true },
    ),
    -3,
  );
  const profile = [];
  for (let i = 0; i <= 48; i++) {
    let y = i / 48;
    const radius =
      0.272 +
      0.088 * y +
      0.054 * Math.sin(y * Math.PI) -
      0.041 * Math.pow(y, 14);
    profile.push(new T.Vector2(radius, y - 0.5));
  }
  const shade = new T.LatheGeometry(profile, 64);
  // LatheGeometry begins at +Z. Put the texture seam behind the print.
  shade.rotateY(Math.PI);
  mesh(
    hero,
    shade,
    shader(
      `varying vec2 v;varying vec3 n;
 void main(){v=uv;n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      paper,
      {},
      {
        side: T.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      },
    ),
  );
  const bamboo = new T.MeshBasicMaterial({ color: 0x391507 });
  for (const y of [-0.5, 0.497]) {
    const ring = mesh(
      hero,
      new T.TorusGeometry(y < 0 ? 0.272 : 0.32, 0.009, 8, 72),
      bamboo,
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = y;
  }
  for (let i = 0; i < 2; i++) {
    const wire = mesh(
      hero,
      new T.CylinderGeometry(0.003, 0.003, 0.54, 6),
      bamboo,
    );
    wire.rotation.z = 1.57;
    wire.rotation.y = i * 1.57;
    wire.position.y = -0.496;
  }
  const fuse = mesh(
    hero,
    new T.CylinderGeometry(0.064, 0.056, 0.036, 24),
    bamboo,
  );
  fuse.position.y = -0.49;
  const fire = mesh(
    hero,
    new T.SphereGeometry(0.044, 16, 12),
    new T.MeshBasicMaterial({ color: new T.Color(10, 6, 1) }),
  );
  fire.position.y = -0.421;
  const glow = mesh(
    hero,
    plane,
    shader(
      `varying vec2 v;void main(){v=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      `varying vec2 v;void main(){float d=length(v);gl_FragColor=vec4(vec3(1.,.24,.023)*max(0.,exp(-d*11.)-.005)*.42,1.);}`,
      {},
      { ...add, depthTest: true },
    ),
    3,
  );
  glow.scale.setScalar(2.35);
  glow.position.set(0, -0.31, -0.41);
  const stars = new T.BufferGeometry(),
    points = new Float32Array(360 * 3);
  for (let i = 0; i < points.length; i++) points[i] = r();
  stars.setAttribute("position", new T.BufferAttribute(points, 3));
  const sparks = new T.Points(
    stars,
    shader(
      `uniform float time,wind; varying float lum;
 void main(){
 float y=fract(position.y+time*.077);
 float x=(position.x-.5)*(.42+y*1.47)+wind*y*.6+.06*sin(6.*y+position.z*23.);
 vec3 p=vec3(x,y*1.32-.95,position.z-.4);
 lum=sin(y*3.14)*(.6+.4*sin(time*3.+position.x*123.));
 gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);gl_PointSize=1.+3.*position.z;}`,
      `varying float lum;void main(){gl_FragColor=vec4(vec3(3.,.81,.09)*lum*(1.-smoothstep(.0,.5,length(gl_PointCoord-.5))),1.);}`,
      {},
      { ...add, depthTest: true },
    ),
  );
  sparks.frustumCulled = false;
  hero.add(sparks);
  const hdr = renderer.extensions.has("EXT_color_buffer_float");
  function target(depthBuffer = false) {
    return new T.WebGLRenderTarget(1, 1, {
      depthBuffer,
      type: hdr ? T.HalfFloatType : T.UnsignedByteType,
    });
  }
  const base = target(true),
    a = target(),
    b = target(),
    c = target();
  const pass = new T.Scene();
  const pixel = new T.Vector2();
  const filter = shader(
    screen,
    blur,
    { pixel: uniform(pixel), src: uniform(null) },
    flat,
  );
  const reflect = shader(
    screen,
    lake,
    {
      src: uniform(base.texture),
      soft: uniform(a.texture),
      haze: uniform(c.texture),
    },
    flat,
  );
  const quad = mesh(pass, plane, filter);
  function down(src, dst, k) {
    pixel.set(k / src.width, k / src.height);
    filter.uniforms.src.value = src.texture;
    renderer.setRenderTarget(dst);
    renderer.render(pass, camera);
  }
  let view, aspect;
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    aspect = G.aspect.value = w / h;
    view = frame(w, h);
    swarm.instanceCount = view.mobile ? 108 : 235;
    const debug = gl.getExtension("WEBGL_debug_renderer_info");
    const software =
      debug &&
      /swiftshader|llvmpipe/i.test(
        gl.getParameter(debug.UNMASKED_RENDERER_WEBGL),
      );
    const dpr = Math.min(
      devicePixelRatio,
      view.mobile ? 1 : 1.5,
      software && !reference ? Math.sqrt(380000 / (w * h)) : Infinity,
    );
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    camera.left = -aspect / 2;
    camera.right = aspect / 2;
    camera.updateProjectionMatrix();
    sky.image = valley(aspect);
    sky.needsUpdate = true;
    base.samples =
      view.mobile || (software && !reference) ? 0 : dpr > 1 ? 2 : 4;
    let n = 1;
    for (const rt of [base, a, b, c]) {
      rt.setSize(
        Math.max(1, Math.floor((w * dpr) / n)),
        Math.max(1, Math.floor((h * dpr) / n)),
      );
      n *= 2;
    }
  }
  resize();
  const state = {};
  function draw(time, wind, p, turn, editing) {
    renderer.info.reset();
    G.time.value = time;
    G.wind.value = wind;
    pose(p, wind, state);
    const lift = view.mobile ? editing : 0;
    const size =
      T.MathUtils.lerp(view.height, Math.min(view.height, 0.245), lift) *
      state.scale;
    stars.setDrawRange(0, Math.floor(360 * (1 - p * p)));
    hero.scale.setScalar(size);
    hero.position.set(
      (view.x - 0.5) * aspect + state.x * view.height,
      0.5 -
        T.MathUtils.lerp(view.y, 0.277, lift) +
        state.y * (1 - lift * 0.5) +
        0.009 * Math.sin(time * 1.32),
      0,
    );
    hero.rotation.set(
      -0.29 + 0.03 * Math.sin(time),
      turn + 0.09 * Math.sin(time * 0.7),
      -0.135 + 0.047 * Math.sin(time * 0.92) - wind * 0.29,
    );
    fire.scale.y = 1.65 + 0.32 * Math.sin(time * 9);
    renderer.setRenderTarget(base);
    renderer.render(scene, camera);
    quad.material = filter;
    down(base, a, 1);
    down(a, b, 1.6);
    down(b, c, 2.4);
    quad.material = reflect;
    renderer.setRenderTarget(null);
    renderer.render(pass, camera);
    return renderer.info.render.calls;
  }
  return {
    resize,
    draw,
    hit(x, y) {
      return (
        Math.abs((x - 0.5) * aspect - hero.position.x) < hero.scale.x * 0.38 &&
        Math.abs(0.5 - y - hero.position.y) < hero.scale.y * 0.53
      );
    },
    print(style, msg) {
      art.image = ink(style, msg);
      art.needsUpdate = true;
    },
  };
}
