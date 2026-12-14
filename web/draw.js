"use strict";
// An orthographic instanced model of the recorded poses. No physics runs in the browser.
const Factory = (() => {
  const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const yaw = (a) => [Math.cos(a), Math.sin(a), 0, -Math.sin(a), Math.cos(a), 0, 0, 0, 1];
  const quat = ([w, x, y, z]) => [
    1 - 2 * (y * y + z * z),
    2 * (x * y + z * w),
    2 * (x * z - y * w),
    2 * (x * y - z * w),
    1 - 2 * (x * x + z * z),
    2 * (y * z + x * w),
    2 * (x * z + y * w),
    2 * (y * z - x * w),
    1 - 2 * (x * x + y * y),
  ];
  function move(origin, mat, local) {
    return origin.map(
      (v, i) => v + mat[i] * local[0] + mat[i + 3] * local[1] + mat[i + 6] * local[2],
    );
  }
  const rgb = new Map();
  function color(hex) {
    if (!rgb.has(hex))
      rgb.set(
        hex,
        [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255),
      );
    return rgb.get(hex);
  }

  function model(q, dims, gap, elapsed, trigger, camera) {
    const idle = "233451",
      steel = "617793",
      milk = "f4f6ed",
      lime = "c3f654",
      teal = "2fcda9";
    const out = [];
    function cube(c, size, co, e = 0.006, R = I, material = 0) {
      // All extents are half-extents in meters. e is a tiny visual bevel.
      out.push(
        ...c,
        ...size,
        ...R,
        ...color(co),
        Math.min(e, ...size.map((x) => x * 0.8)),
        material,
      );
    }
    function part(origin, rot) {
      return (mid, half, c, bevel, material) =>
        cube(move(origin, rot, mid), half, c, bevel, rot, material);
    }
    const top = camera === 1;
    cube([0, 0, -0.55], [6, 6, 0.04], "dce4f1", 0, I, 1);
    // A window onto the long moving slab.
    cube([0.1, 0, -0.07], [1.367, 0.436, 0.065], idle, 0.018);
    cube([0.1, 0, -0.035], [1.364, 0.414, 0.035], "475b79", 0.008, I, 2);
    for (const side of [-1, 1]) {
      cube([0.1, side * 0.434, -0.032], [1.369, 0.02, 0.04], "899fbc", 0.008);
      cube([0.1, side * 0.438, -0.011], [1.361, 0.019, 0.019], "dee4f3", 0.008);
      if (!top)
        for (const x of [-1.08, -0.12, 1.27]) {
          cube([x, side * 0.355, -0.307], [0.05, 0.047, 0.2], steel);
          cube([x, side * 0.355, -0.49], [0.074, 0.074, 0.02], idle);
        }
    }
    const lit = trigger >= 0 && elapsed >= trigger;
    const beacon = lit ? lime : "f3f6ff";
    for (const side of [-1, 1]) {
      cube([0.14, side * 0.443, 0.042], [0.023, 0.022, 0.047], idle);
      cube([0.14, side * 0.443, 0.09], [0.017, 0.016, 0.007], beacon);
    }
    cube([0.14, 0, 0.001], [0.005, 0.413, 0.001], beacon, 0.0005);
    if (gap > 0) {
      const g = gap / 1000;
      for (const s of [-1, 1]) {
        const theta = Math.atan2((s * (g - 0.724)) / 2, 0.63);
        const r = yaw(theta),
          h = Math.hypot(0.63, (0.724 - g) / 2) / 2;
        const rail = part(
          [
            -0.423 - s * Math.sin(theta) * 0.011,
            s * ((0.724 + g) / 4 + 0.011 * Math.cos(theta)),
            0.067,
          ],
          r,
        );
        const end = part([-0.032, s * (g / 2 + 0.011), 0.067], I);
        for (const [a, len] of [
          [rail, h],
          [end, 0.076],
        ]) {
          a([0, 0, 0], [len, 0.011, 0.061], "0a9789", 0.003);
          a([0, 0, 0.061], [len, 0.01, 0.003], teal, 0.002);
          for (const sign of [-1, 1])
            a([sign * (len - 0.018), 0, 0.065], [0.005, 0.005, 0.002], idle, 0.001);
        }
      }
    }
    // Receiving tray and visual frame.
    cube([0.83, -0.681, -0.02], [0.233, 0.22, 0.02], "8ad7c6", 0.009);
    cube([0.83, -0.681, -0.25], [0.218, 0.205, 0.21], "a9bbcf", 0.012);
    for (const s of [-1, 1]) {
      cube([0.83 + s * 0.224, -0.681, 0.021], [0.009, 0.202, 0.021], "126c68", 0.003);
      cube([0.83, -0.681 + s * 0.211, 0.021], [0.233, 0.009, 0.021], "126c68", 0.003);
    }
    const [belt, x, y, z, angle, left, right, px, py, pz] = q;
    // Pose of the two independent sliding jaws and moving bar.
    if (!top) {
      for (const post of [-0.117, 1.369]) {
        cube([post, 0.52, 0.063], [0.04, 0.049, 0.573], steel, 0.009);
        cube([post, 0.52, -0.47], [0.074, 0.084, 0.04], idle);
      }
      cube([0.626, 0.52, 0.596], [0.807, 0.05, 0.05], milk, 0.011);
      cube([0.626, 0.472, 0.596], [0.784, 0.009, 0.019], idle);
      cube([x, 0.513, 0.598], [0.09, 0.081, 0.068], idle, 0.013);
      cube([x, 0.513, 0.668], [0.063, 0.061, 0.008], lime);
      cube([x, (0.49 + y) / 2, 0.596], [0.035, (0.55 - y) / 2, 0.03], steel);
      cube([x, (0.49 + y) / 2, 0.627], [0.019, (0.55 - y) / 2, 0.003], milk);
      cube([x, y, 0.585], [0.061, 0.061, 0.06], idle, 0.01);
      cube([x, y, 0.641], [0.052, 0.053, 0.009], lime);
      cube([x, y, (0.558 + z + 0.235) / 2], [0.027, 0.027, (0.558 - z - 0.235) / 2], "b2bfd5");
    }
    const hand = part([x, y, z], yaw(angle));
    if (!top) {
      hand([0, 0, 0.146], [0.051, 0.186, 0.029], milk, 0.009);
      hand([0, 0, 0.205], [0.037, 0.037, 0.03], idle, 0.01);
      hand([-0.051, 0, 0.146], [0.003, 0.067, 0.012], idle, 0.003);
      hand([0.051, 0, 0.146], [0.003, 0.067, 0.012], idle, 0.003);
    }
    for (const sign of [-1, 1]) {
      const center = sign * (0.165 - (sign === -1 ? left : right));
      hand([0, center, 0.056], [0.042, 0.01, 0.056], "132241", 0.004);
      hand([0, center + sign * 0.008, 0.064], [0.038, 0.004, 0.035], lime, 0.002);
      hand([0, center, 0.114], [0.033, 0.01, 0.004], idle, 0.002);
    }
    const parcel = part([px, py, pz], quat(q.slice(10)));
    const [u, v, w] = dims.map((x) => x / 2000);
    parcel([0, 0, 0], [u, v, w], "f48123", 0.006);
    parcel([0, 0, w + 0.0004], [u - 0.006, 0.012, 0.0006], "ffbf72", 0.0004);
    parcel([0, 0, w + 0.001], [u - 0.006, 0.001, 0.00025], "b34f0a", 0.0002);
    for (const side of [-1, 1])
      parcel([side * u, 0, 0], [0.0006, 0.012, w - 0.004], "ffbf72", 0.0002);
    parcel([u * 0.37, v * 0.44, w + 0.0015], [u * 0.33, v * 0.26, 0.0006], "fff2db", 0.0004);
    for (let j = 0; j < 6; ++j) {
      parcel(
        [u * (0.16 + 0.08 * j), v * 0.44, w + 0.0026],
        [u * (j % 3 === 0 ? 0.036 : 0.019), v * 0.16, 0.00055],
        "24294b",
        0.0003,
      );
    }
    return new Float32Array(out);
  }

  // Each of the 8 corners of a box is clipped against three planes.
  // Build 6 flats, 12 edge quads and 8 corner triangles with continuous shading.
  function solid() {
    const vertices = [],
      signs = [-1, 1];
    const pt = (r, k) => [...r, ...[0, 1, 2].map((j) => (j === k ? r[k] : 0))];
    const tri = (a, b, c) => vertices.push(...a, ...b, ...c);
    const quad = (a, b, c, d) => {
      tri(a, b, c);
      tri(a, c, d);
    };
    for (let a = 0; a < 3; ++a) {
      const b = (a + 1) % 3,
        c = (a + 2) % 3;
      for (const s of signs) {
        const p = (i, j) => {
          const r = [];
          r[a] = s;
          r[b] = i;
          r[c] = j;
          return pt(r, a);
        };
        quad(p(-1, -1), p(1, -1), p(1, 1), p(-1, 1));
        for (const t of signs) {
          const e = (i, j) => {
            const r = [];
            r[a] = s;
            r[b] = t;
            r[c] = i;
            return pt(r, j);
          };
          quad(e(-1, a), e(1, a), e(1, b), e(-1, b));
        }
      }
    }
    for (const a of signs)
      for (const b of signs)
        for (const c of signs) {
          const r = [a, b, c];
          tri(pt(r, 0), pt(r, 1), pt(r, 2));
        }
    return new Float32Array(vertices);
  }
  function axes(t, p) {
    const s = Math.sin(t),
      c = Math.cos(t),
      a = Math.sin(p),
      b = Math.cos(p);
    return [c, -s * a, s * b, s, c * a, -c * b, 0, b, a];
  }
  const VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 edge;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 mid;
layout(location=3) in vec3 halfSize;
layout(location=4) in mat3 rotate;
layout(location=7) in vec3 color;
layout(location=8) in vec2 style;
uniform mat3 eye, sun;
uniform vec3 focus;
uniform vec2 zoom;
out vec3 albedo, N, L, pos;
flat out float paint;
void main(){
 pos=mid + rotate*(edge*(halfSize-vec3(style.x))+normal*style.x);
 vec3 v=eye*(pos-focus);
 gl_Position=vec4(zoom*v.xy,-v.z/6.,1.);
 vec3 light=sun*(pos-vec3(.08,-.17,0));
 L=vec3(light.xy/4.1+.5,.5-light.z/12.);
 N=rotate*normal; albedo=color; paint=style.y;
}`;
  const FS = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 albedo, N, L, pos;
flat in float paint;
uniform sampler2DShadow depthMap;
uniform vec3 light;
uniform float offset;
out vec4 outColor;
float stripe(float x, float thickness){
 float aa=max(.00001,fwidth(x));
 return 1.0-smoothstep(thickness-aa*.5,thickness+aa*.5,abs(fract(x+.5)-.5));
}
void main(){
 vec3 n=normalize(N);
 float lambert=dot(n,light);
 float shadow=0.;
 if (min(L.x,L.y)>0. && max(L.x,L.y)<1. && lambert>.0){
   float bias=.00106+.00080*(1.-lambert);
   float sum=0.;
   for (int j=-1;j<=1;++j)for(int i=-1;i<=1;++i)
     sum+=texture(depthMap,L+vec3(vec2(i,j)*.0015,-bias));
   shadow=1.-sum/9.;
 }
 vec3 base=albedo;
 if(paint==1.) {
   float grid=max(stripe(pos.x*5.,.005),stripe(pos.y*5.,.005));
   base*=1.-.09*grid;
 } else if(paint==2. && n.z>.8){
   float track=(pos.x-offset)/.115;
   float lines=stripe(track,.037);
   base*=1.-.185*lines;
   float border=stripe((abs(pos.y)-.367)*1.2,.0027);
   base=mix(base,vec3(.82,.90,.99),.52*border*step(abs(pos.y),.397));
   float chevron=stripe((pos.x-offset+abs(pos.y)*.67)/.345,.024);
   base=mix(base,vec3(.84,.92,1.),.22*chevron*step(abs(pos.y),.071));
 }
 vec3 ambient=vec3(.70,.73,.79)+.13*n.z;
 vec3 lit=base*(ambient+vec3(.28,.258,.216)*max(0.,lambert)*(1.-shadow));
 lit*=1.-.19*shadow;
 lit+=.028*pow(max(dot(n,normalize(light+vec3(0.,-.6,.8))),0.),8.);
 outColor=vec4(lit,1.);
}`;

  function program(gl, frag) {
    const shader = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
      return s;
    };
    const p = gl.createProgram();
    const v = shader(gl.VERTEX_SHADER, VS),
      f = shader(gl.FRAGMENT_SHADER, frag);
    gl.attachShader(p, v);
    gl.attachShader(p, f);
    gl.linkProgram(p);
    gl.deleteShader(v);
    gl.deleteShader(f);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    return Object.fromEntries([
      ["p", p],
      ...["eye", "sun", "focus", "zoom", "light", "depthMap", "offset"].map((k) => [
        k,
        gl.getUniformLocation(p, k),
      ]),
    ]);
  }

  function view(index, q, ratio) {
    const params = [
      [-0.255, 0.865, [0.09, -0.08, 0.173], 3.115, 2.17],
      [0, Math.PI / 2, [0.105, -0.18, 0], 2.927, 1.586],
      [-0.345, 0.485, [Math.max(-0.915, Math.min(1.3, q[7])), q[8], q[9] + 0.04], 1.287, 1.01],
      [0, Math.PI / 2, [-0.263, 0.0, 0], 1.765, 1.01],
    ];
    const [heading, altitude, focus, w, h] = params[index];
    const width = Math.max(w, h * ratio);
    return { eye: axes(heading, altitude), focus, zoom: [2 / width, (2 * ratio) / width] };
  }

  function webgl(gl) {
    const sun = axes(-0.63, 1.01),
      light = [sun[2], sun[5], sun[8]];
    const full = program(gl, FS),
      depth = program(gl, "#version 300 es\nprecision highp float;\nvoid main(){}");
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const cube = solid();
    const input = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, input);
    gl.bufferData(gl.ARRAY_BUFFER, cube, gl.STATIC_DRAW);
    const ptr = (n, len, stride, index, div) => {
      gl.enableVertexAttribArray(n);
      gl.vertexAttribPointer(n, len, gl.FLOAT, false, 4 * stride, 4 * index);
      gl.vertexAttribDivisor(n, div);
    };
    ptr(0, 3, 6, 0, 0);
    ptr(1, 3, 6, 3, 0);
    const instances = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, instances);
    for (let i = 2; i < 9; i++) ptr(i, i === 8 ? 2 : 3, 20, (i - 2) * 3, 1);

    const shadowSize = 768;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.DEPTH_COMPONENT24,
      shadowSize,
      shadowSize,
      0,
      gl.DEPTH_COMPONENT,
      gl.UNSIGNED_INT,
      null,
    );
    for (const [key, value] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE],
      [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL],
    ])
      gl.texParameteri(gl.TEXTURE_2D, key, value);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
      throw Error("Shadow framebuffer");
    return (q, dims, gap, elapsed, trigger, camera) => {
      const { width: w, height: h } = gl.canvas;
      const tris = model(q, dims, gap, elapsed, trigger, camera);
      gl.bindBuffer(gl.ARRAY_BUFFER, instances);
      gl.bufferData(gl.ARRAY_BUFFER, tris, gl.DYNAMIC_DRAW);
      const pass = (shader, eye, focus, zoom) => {
        gl.useProgram(shader.p);
        gl.uniformMatrix3fv(shader.eye, false, eye);
        gl.uniformMatrix3fv(shader.sun, false, sun);
        gl.uniform3fv(shader.light, light);
        gl.uniform3fv(shader.focus, focus);
        gl.uniform2fv(shader.zoom, zoom);
        gl.uniform1f(shader.offset, q[0]);
        gl.uniform1i(shader.depthMap, 0);
        gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, cube.length / 6, tris.length / 20);
      };
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.viewport(0, 0, shadowSize, shadowSize);
      pass(depth, sun, [0.08, -0.17, 0], [2 / 4.1, 2 / 4.1]);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, w, h);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      const v = view(camera, q, w / h);
      pass(full, v.eye, v.focus, v.zoom);
    };
  }

  // Painter for browsers without WebGL. The complete transforms, including tilt,
  // are applied to the eight corners before projecting each block.
  function software(ctx) {
    function face(base, center, mat, half, dir, sign) {
      const j = (dir + 1) % 3,
        k = (dir + 2) % 3;
      const c = [];
      for (const [a, b] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        const d = [];
        d[dir] = sign * half[dir];
        d[j] = a * half[j];
        d[k] = b * half[k];
        c.push(move(center, mat, d));
      }
      ctx.fillStyle = base;
      ctx.beginPath();
      for (const p of c) ctx.lineTo(p[0], p[1]);
      ctx.closePath();
      ctx.fill();
    }
    return (q, dims, gap, elapsed, trigger, camera) => {
      const blocks = model(q, dims, gap, elapsed, trigger, camera);
      const w = ctx.canvas.width,
        h = ctx.canvas.height;
      const { eye, focus, zoom } = view(camera, q, w / h);
      ctx.setTransform((w * zoom[0]) / 2, 0, 0, (-h * zoom[1]) / 2, w / 2, h / 2);
      const project = (p) => move([0, 0, 0], eye, p);
      const sorted = [];
      for (let i = 0; i < blocks.length; i += 20) {
        const origin = project([0, 1, 2].map((j) => blocks[i + j] - focus[j]));
        const half = blocks.slice(i + 3, i + 6);
        const mat = [
          ...project(blocks.slice(i + 6, i + 9)),
          ...project(blocks.slice(i + 9, i + 12)),
          ...project(blocks.slice(i + 12, i + 15)),
        ];
        const colors = blocks.slice(i + 15, i + 18);
        for (let j = 0; j < 3; ++j) {
          const sign = mat[3 * j + 2] > 0 ? 1 : -1;
          const normal = sign * mat[3 * j + 2];
          if (normal < 0.0001) continue;
          const weight = 0.6 + 0.4 * normal;
          const col =
            "rgb(" + Array.from(colors, (c) => Math.round(c * 255 * weight)).join(",") + ")";
          sorted.push({
            depth: (i === 0 ? -50 : i < 60 ? -7 : origin[2]) + half[j] * normal,
            draw: () => face(col, origin, mat, half, j, sign),
          });
        }
      }
      sorted.sort((a, b) => a.depth - b.depth).forEach((o) => o.draw());
    };
  }

  function create(canvas, forceSoftware = false) {
    const gl = forceSoftware
      ? null
      : canvas.getContext("webgl2", { antialias: true, alpha: false, preserveDrawingBuffer: true });
    let draw;
    if (gl) {
      draw = webgl(gl);
      canvas.dataset.mode = "webgl";
      canvas.addEventListener("webglcontextlost", (ev) => ev.preventDefault());
      canvas.addEventListener("webglcontextrestored", () => {
        draw = webgl(gl);
        window.dispatchEvent(new Event("resize"));
      });
    } else {
      draw = software(canvas.getContext("2d", { alpha: false }));
      canvas.dataset.mode = "canvas";
    }
    let prev = null;
    return {
      canvas,
      render(q, dims, gap, t, trigger, camera = 0, resize = true) {
        if (resize) {
          const r = canvas.getBoundingClientRect(),
            factor = Math.min(2, devicePixelRatio || 1);
          const w = Math.round(r.width * factor),
            h = Math.round(r.height * factor);
          if (w < 1 || h < 1) return;
          if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w;
            canvas.height = h;
            prev = null;
          }
        }
        const key = [...q, ...dims, gap, t >= trigger, trigger, camera].join("/");
        if (resize && prev === key) return;
        draw(q, dims, gap, t, trigger, camera);
        prev = key;
      },
      reset() {
        prev = null;
      },
    };
  }
  return { create, model, quat, yaw, move };
})();
