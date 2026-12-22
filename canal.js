/* The canal: a street of houses drawn in 2D, reflected in moving water by a small WebGL shader. */
function Canal({ hero, canvas, street, strip, buttons }) {
  const QUAY = 54, COUNT = buttons.length;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false });
  const scene = document.createElement('canvas'), pen = scene.getContext('2d');

  let W = 0, H = 0, ratio = 1, waterline = 0, houseW = 96, floorH = 28, texture, boatTexture;
  let view = { city: 'amsterdam', houses: [], selected: 0 };
  let lights = 1, lightsFrom = 0, dirty = true, visible = true;
  const sprites = new Map();

  const random = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const seedOf = (text, n) => [...text].reduce((a, c) => Math.imul(a, 31) + c.charCodeAt(0) | 0, 7 + n * 7919);
  const shade = (hex, k) => 'rgb(' + [1, 3, 5].map(i => Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k))) + ')';

  /* ---------- Houses ---------- */
  const BRICK = ['#74382b', '#5b2d27', '#8a4a34', '#3b3437', '#2f4a40', '#6b4638', '#96694c', '#46302c', '#a08a72'];

  function gable(c, kind, x, w, y, h) {         // path from left eave to right eave
    const m = x + w / 2;
    c.lineTo(x, y);
    if (kind === 0) {                            // stepped
      for (let i = 0; i < 4; i++) { const s = w * 0.115 * i; c.lineTo(x + s, y - h * i / 4); c.lineTo(x + s, y - h * (i + 1) / 4); c.lineTo(x + s + w * 0.115, y - h * (i + 1) / 4); }
      for (let i = 3; i >= 0; i--) { const s = w * 0.115 * i; c.lineTo(x + w - s, y - h * (i + 1) / 4); c.lineTo(x + w - s, y - h * i / 4); }
    } else if (kind === 1) {                     // neck
      c.lineTo(x, y - h * 0.08); c.quadraticCurveTo(x + w * 0.24, y - h * 0.1, x + w * 0.26, y - h * 0.62);
      c.lineTo(x + w * 0.26, y - h * 0.8); c.quadraticCurveTo(m, y - h * 1.22, x + w * 0.74, y - h * 0.8);
      c.lineTo(x + w * 0.74, y - h * 0.62); c.quadraticCurveTo(x + w * 0.76, y - h * 0.1, x + w, y - h * 0.08);
    } else if (kind === 2) {                     // bell
      c.bezierCurveTo(x + w * 0.2, y - h * 0.1, x + w * 0.16, y - h * 0.82, x + w * 0.36, y - h * 0.86);
      c.quadraticCurveTo(m, y - h * 1.14, x + w * 0.64, y - h * 0.86);
      c.bezierCurveTo(x + w * 0.84, y - h * 0.82, x + w * 0.8, y - h * 0.1, x + w, y);
    } else if (kind === 3) {                     // spout
      c.lineTo(m - w * 0.09, y - h * 0.86); c.lineTo(m - w * 0.09, y - h); c.lineTo(m + w * 0.09, y - h); c.lineTo(m + w * 0.09, y - h * 0.86);
    } else {                                     // cornice
      c.lineTo(x - 3, y); c.lineTo(x - 3, y - h * 0.22); c.lineTo(x + w + 3, y - h * 0.22); c.lineTo(x + w + 3, y);
    }
    c.lineTo(x + w, y);
  }

  function house(i) {
    const data = view.houses[i], chosen = i === view.selected;
    const lit = Math.round((data.free + data.paid) * lights);
    const key = [view.city, i, chosen, data.total, data.free, data.paid, lit].join();
    const cached = sprites.get(i);
    if (cached && cached.key === key) return cached;

    const rnd = random(seedOf(view.city, i)), pad = 18;
    const floors = Math.max(2, Math.min(6, Math.ceil(data.total / 3)));
    const ground = floorH * 1.45, roof = floorH * 1.5, wall = floors * floorH + ground;
    const high = wall + roof * 1.25 + pad;
    const image = cached ? cached.image : document.createElement('canvas');
    image.width = (houseW + pad * 2) * ratio; image.height = high * ratio;
    const c = image.getContext('2d');
    c.scale(ratio, ratio); c.translate(pad, high);

    const w = houseW + 0.5, kind = Math.floor(rnd() * 5), dim = chosen ? 1.12 : 0.6;
    const brick = BRICK[Math.floor(rnd() * BRICK.length)], trim = shade('#e6dcc4', chosen ? 0.95 : 0.5);

    c.beginPath(); c.moveTo(0, 0); gable(c, kind, 0, w, -wall, roof); c.lineTo(w, 0); c.closePath();
    const face = c.createLinearGradient(0, -wall - roof, 0, 0);
    face.addColorStop(0, shade(brick, dim * 0.78)); face.addColorStop(1, shade(brick, dim * 1.1));
    c.fillStyle = face; c.fill();
    c.save(); c.clip();
    c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(0, -wall - roof, 1.5, wall + roof);
    c.fillStyle = 'rgba(0,0,0,.09)';
    for (let y = -wall - roof; y < 0; y += 3.5) c.fillRect(0, y, w, 1);
    c.restore();
    c.beginPath(); c.moveTo(0, -wall); gable(c, kind, 0, w, -wall, roof);
    c.lineWidth = kind === 4 ? 1.5 : 2.4; c.strokeStyle = trim; c.stroke();
    if (kind === 4) { c.fillStyle = trim; c.fillRect(-3, -wall - roof * 0.22, w + 6, 3.5); c.fillRect(-1, -wall - 2, w + 2, 2); }
    else {                                       // attic hatch and hoisting beam
      c.fillStyle = 'rgba(6,14,20,.7)'; c.fillRect(w / 2 - 5, -wall - roof * 0.5, 10, roof * 0.36);
      c.fillStyle = trim; c.fillRect(w / 2 - 1.5, -wall - roof * 0.68, 3, 5);
    }

    const side = w * 0.12, gap = w * 0.085, ww = (w - side * 2 - gap * 2) / 3, wh = floorH * 0.7;
    const cells = [];
    for (let f = 0; f < floors; f++) for (let k = 0; k < 3; k++) cells.push([side + k * (ww + gap), -ground - f * floorH - wh - 2]);
    const order = cells.map(cell => [rnd(), cell]).sort((a, b) => a[0] - b[0]).map(p => p[1]);
    order.forEach(([x, y], n) => {
      const on = n < lit, warm = n < data.free;
      c.fillStyle = trim; c.fillRect(x - 1.5, y - 1.5, ww + 3, wh + 3);
      if (on) {
        c.save();
        c.shadowColor = warm ? 'rgba(255,190,70,.9)' : 'rgba(170,215,240,.6)'; c.shadowBlur = (chosen ? 16 : 9) * ratio;
        c.fillStyle = warm ? (chosen ? '#ffd769' : '#f3bd49') : (chosen ? '#e2f1f8' : '#a9c6d3');
        c.fillRect(x, y, ww, wh);
        c.restore();
      } else { c.fillStyle = '#0c161d'; c.fillRect(x, y, ww, wh); }
      c.fillStyle = on ? 'rgba(60,40,20,.45)' : 'rgba(255,255,255,.1)';
      c.fillRect(x + ww / 2 - 0.6, y, 1.2, wh); c.fillRect(x, y + wh * 0.38, ww, 1.2);
    });

    const doorX = rnd() < 0.5 ? side : w - side - ww * 1.15, doorW = ww * 1.15, doorH = ground * 0.74;
    c.fillStyle = trim; c.fillRect(doorX - 2, -doorH - 2, doorW + 4, doorH + 2);
    c.fillStyle = chosen ? '#1f5a45' : '#12332a'; c.fillRect(doorX, -doorH, doorW, doorH);
    c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(doorX, -doorH, doorW, doorH * 0.2);
    c.fillStyle = shade('#9a9688', chosen ? 0.8 : 0.42); c.fillRect(doorX - 4, -3, doorW + 8, 3);
    const shopX = doorX < w / 2 ? doorX + doorW + gap : side, shopW = w - side * 2 - doorW - gap;
    c.fillStyle = trim; c.fillRect(shopX - 1.5, -doorH - 1.5, shopW + 3, doorH * 0.74 + 3);
    c.fillStyle = '#101b22'; c.fillRect(shopX, -doorH, shopW, doorH * 0.74);

    const sprite = { key, image, pad, high, bike: rnd() < 0.34, lamp: i % 3 === 1 };
    sprites.set(i, sprite);
    return sprite;
  }

  /* ---------- One landmark per city, as a silhouette ---------- */
  function landmark(c, city, x, base, s) {
    const R = (cx, y, w, h) => c.fillRect(x + (cx - w / 2) * s, base - (y + h) * s, w * s, h * s);
    const P = (...p) => { c.beginPath(); p.forEach(([a, b], i) => c[i ? 'lineTo' : 'moveTo'](x + a * s, base - b * s)); c.closePath(); c.fill(); };
    const O = (cx, cy, rx, ry) => { c.beginPath(); c.ellipse(x + cx * s, base - cy * s, rx * s, ry * s, 0, 0, 7); c.fill(); };
    if (city === 'amsterdam') {                  // Westertoren
      R(0, 0, 26, 58); R(0, 58, 30, 2.5); R(0, 60, 19, 14); R(0, 74, 22, 2); R(0, 76, 14, 11); R(0, 87, 16, 1.6); O(0, 90, 7.5, 6); R(0, 94, 2, 14); O(0, 97, 2.6, 2.4);
      P([-13, 0], [-13, 30], [-46, 44], [-78, 30], [-78, 0]);
    } else if (city === 'rotterdam') {           // Erasmusbrug
      P([-6, 0], [-1, 0], [15, 82], [27, 108], [23, 108], [9, 84]); P([12, 0], [17, 0], [16, 82], [12, 84]);
      R(-20, 12, 300, 2.6);
      c.lineWidth = 0.55 * s; c.strokeStyle = c.fillStyle;
      for (let i = 0; i < 13; i++) { c.beginPath(); c.moveTo(x + (15 + i * 0.75) * s, base - (82 + i * 1.8) * s); c.lineTo(x + (-18 - i * 11) * s, base - 14 * s); c.stroke(); }
      c.lineWidth = 1.3 * s; c.beginPath(); c.moveTo(x + 25 * s, base - 107 * s); c.lineTo(x + 74 * s, base - 14 * s); c.stroke();
    } else if (city === 'den-haag') {            // Ridderzaal, towers behind
      R(-62, 0, 22, 78); R(-38, 0, 18, 96); P([-47, 96], [-38, 106], [-29, 96]); R(66, 0, 24, 70);
      P([-24, 0], [-24, 34], [0, 66], [24, 34], [24, 0]); for (const k of [-27, 27]) { R(k, 0, 8, 54); P([k - 5, 54], [k, 76], [k + 5, 54]); }
    } else if (city === 'utrecht') {             // Domtoren
      R(0, 0, 27, 46); R(0, 46, 30, 2); R(0, 48, 24, 30); R(0, 78, 27, 2); for (const k of [-7, -2.4, 2.4, 7]) R(k, 80, 2.4, 20); R(0, 80, 10, 20); R(0, 100, 18, 1.8); P([-8, 101], [0, 119], [8, 101]);
    } else if (city === 'groningen') {           // Martinitoren
      R(0, 0, 27, 44); R(0, 44, 30, 2); R(0, 46, 23, 26); R(0, 72, 26, 2); R(0, 74, 15, 15); R(0, 89, 18, 1.8); R(0, 90, 9, 8); O(0, 100, 6.5, 4.5); R(0, 103, 1.6, 14); P([-13, 0], [-13, 26], [-34, 40], [-74, 40], [-84, 26], [-84, 0]);
    } else if (city === 'eindhoven') {           // Evoluon
      O(0, 48, 58, 9); O(0, 54, 38, 12); O(0, 42, 34, 8); R(0, 64, 1.4, 14);
      c.lineWidth = 1.6 * s; c.strokeStyle = c.fillStyle;
      for (let k = -5; k <= 5; k++) { c.beginPath(); c.moveTo(x + k * 7 * s, base - 42 * s); c.lineTo(x + (k + 0.6) * 6 * s, base); c.lineTo(x + (k + 1) * 7 * s, base - 42 * s); c.stroke(); }
      R(92, 0, 16, 66); R(-96, 0, 14, 80);
    } else {                                     // Basilica of Our Lady, Maastricht
      R(0, 0, 44, 68); for (const k of [-25, 25]) { R(k, 0, 13, 80); P([k - 8, 80], [k, 100], [k + 8, 80]); } P([22, 0], [22, 38], [30, 50], [96, 50], [104, 38], [104, 0]);
    }
  }

  /* ---------- Compose everything above the waterline ---------- */
  function compose() {
    const c = pen, top = waterline - QUAY, shift = street.scrollLeft;
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    const sky = c.createLinearGradient(0, 0, 0, top);
    [[0, '#0b1d33'], [0.4, '#17405a'], [0.68, '#4a7379'], [0.86, '#c99a72'], [1, '#f0b071']].forEach(([a, b]) => sky.addColorStop(a, b));
    c.fillStyle = sky; c.fillRect(0, 0, W, waterline);
    const rnd = random(42);
    for (let i = 0; i < 70; i++) { c.fillStyle = `rgba(235,240,230,${0.12 + rnd() * 0.5})`; const r = rnd() < 0.12 ? 1.8 : 1.1; c.fillRect(rnd() * W, rnd() * rnd() * top * 0.55, r, r); }

    c.fillStyle = '#2b5262';
    landmark(c, view.city, W * (W < 760 ? 0.76 : 0.85) - (shift - (houseW * COUNT - W) / 2) * 0.06, top, (top - (W < 760 ? 150 : 84)) / 122);

    const from = Math.max(0, Math.floor(shift / houseW) - 1), to = Math.min(COUNT, Math.ceil((shift + W) / houseW) + 1);
    const front = [];
    for (let i = from; i < to; i++) if (view.houses[i]) front.push([i, house(i)]);
    front.sort((a, b) => (a[0] === view.selected) - (b[0] === view.selected));
    for (const [i, s] of front) c.drawImage(s.image, i * houseW - shift - s.pad, top - s.high, s.image.width / ratio, s.high);

    c.fillStyle = '#1a2529'; c.fillRect(0, top, W, QUAY);
    c.fillStyle = '#56605b'; c.fillRect(0, top, W, 2.5);
    c.fillStyle = 'rgba(0,0,0,.28)';
    for (let r = 0; r < 4; r++) for (let x = -((shift + r * 19) % 38); x < W; x += 38) c.fillRect(x, top + 5 + r * 13, 1, 12);
    for (let r = 1; r < 4; r++) c.fillRect(0, top + 4 + r * 13, W, 1);

    const px = view.selected * houseW - shift + houseW / 2, pool = c.createRadialGradient(px, top, 4, px, top, houseW);
    pool.addColorStop(0, 'rgba(255,205,100,.4)'); pool.addColorStop(1, 'rgba(255,205,100,0)');
    c.fillStyle = pool; c.fillRect(px - houseW, top, houseW * 2, QUAY);

    const post = floorH * 2.1;                   // lamp posts strung with festival lights
    for (let i = Math.floor(from / 3) * 3 - 2; i < to + 3; i += 3) {
      const x = i * houseW - shift, x2 = x + houseW * 3;
      c.strokeStyle = '#0b1418'; c.lineWidth = 1; c.beginPath(); c.moveTo(x, top - post); c.quadraticCurveTo((x + x2) / 2, top - post * 0.42, x2, top - post); c.stroke();
      for (let k = 1; k < 16; k++) { const t = k / 16, y = top - post * (1 - 1.16 * t * (1 - t)); c.fillStyle = k % 2 ? '#ffe2a0' : '#ffb765'; c.beginPath(); c.arc(x + (x2 - x) * t, y + 2, 1.5, 0, 7); c.fill(); }
      c.fillStyle = '#0b1418'; c.fillRect(x - 1.4, top - post, 2.8, post); c.fillRect(x - 4, top - post - 2, 8, 2);
      c.save(); c.shadowColor = '#ffc65c'; c.shadowBlur = 20 * ratio; c.fillStyle = '#fff0c0'; c.beginPath(); c.arc(x, top - post - 6, 4, 0, 7); c.fill(); c.restore();
    }
    c.lineWidth = 1.5; c.strokeStyle = '#0a1216';
    for (const [i, s] of front) if (s.bike) {    // parked bikes
      const x = i * houseW - shift + houseW * 0.4, y = top - 6;
      c.beginPath(); c.arc(x, y, 6, 0, 7); c.moveTo(x + 25, y); c.arc(x + 19, y, 6, 0, 7);
      c.moveTo(x, y); c.lineTo(x + 5, y - 9); c.lineTo(x + 15, y - 9); c.lineTo(x + 9, y); c.lineTo(x, y); c.moveTo(x + 9, y); c.lineTo(x + 4.4, y - 12); c.moveTo(x + 1.5, y - 12); c.lineTo(x + 7, y - 12); c.moveTo(x + 19, y); c.lineTo(x + 14.5, y - 13); c.lineTo(x + 11, y - 14);
      c.stroke();
    }
  }

  /* ---------- A canal boat ---------- */
  const BOAT = [190, 40];
  function drawBoat() {
    const b = document.createElement('canvas'), c = b.getContext('2d');
    b.width = BOAT[0] * 2; b.height = BOAT[1] * 2; c.scale(2, 2);
    c.fillStyle = '#0d1a20'; c.beginPath(); c.moveTo(2, 21); c.lineTo(188, 19); c.quadraticCurveTo(184, 38, 168, 40); c.lineTo(14, 40); c.quadraticCurveTo(4, 36, 2, 21); c.fill();
    c.fillStyle = '#e9dfc9'; c.fillRect(4, 23, 180, 1.6);
    c.fillStyle = '#0d1a20'; c.beginPath(); c.moveTo(18, 21); c.lineTo(26, 5); c.lineTo(150, 5); c.lineTo(162, 21); c.fill();
    for (let i = 0; i < 9; i++) { c.fillStyle = '#ffc961'; c.fillRect(29 + i * 13.4, 8, 11, 11); c.fillStyle = 'rgba(20,16,12,.8)'; if (i % 2 === 0) { c.beginPath(); c.arc(34 + i * 13.4, 14, 2.4, 0, 7); c.fill(); c.fillRect(31 + i * 13.4, 16, 6, 3); } }
    return b;
  }

  /* ---------- Water ---------- */
  let u = {};
  function setup() {
    const make = (type, source) => { const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const p = gl.createProgram();
    gl.attachShader(p, make(gl.VERTEX_SHADER, 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }'));
    gl.attachShader(p, make(gl.FRAGMENT_SHADER, `
      precision highp float;
      uniform sampler2D scene, boat; uniform vec2 size; uniform float line, time, ratio, boatX;
      vec3 above(vec2 q) { return texture2D(scene, vec2(clamp(q.x / size.x, .001, .999), clamp(q.y / line, .001, .999))).rgb; }
      vec4 ship(vec2 q) { vec2 t = q / vec2(${BOAT[0]}., ${BOAT[1]}.); return (t.x < 0. || t.x > 1. || t.y < 0. || t.y > 1.) ? vec4(0.) : texture2D(boat, t); }
      void main() {
        vec2 q = vec2(gl_FragCoord.x, size.y * ratio - gl_FragCoord.y) / ratio;
        float keel = line + 47.;
        vec3 color;
        if (q.y < line) color = above(q);
        else {
          float deep = q.y - line, d = deep / (size.y - line), near = 1. / (.22 + d);
          float row = 62. * log(1. + deep * .05);
          float wave = sin(row * .95 - time * 1.7 + sin(q.x * .017 + time * .35) * 1.3 + sin(q.x * .043 - time * .5) * .9)
                     + .7 * sin(row * 1.73 + time * 1.2 + sin(q.x * .031 - time * .3) * 1.8)
                     + .4 * sin(row * 3.1 - time * 2.6 + q.x * .05);
          vec2 bend = vec2(wave * mix(1.4, 4.2, d), wave * mix(1.2, 7., d));
          color = vec3(0.);
          for (int i = 0; i < 7; i++) color += above(vec2(q.x + bend.x * (.55 + .15 * float(i)), line - deep * 1.9 + bend.y + (float(i) - 3.) * mix(1.2, 9., d)));
          color = color / 7. * mix(.82, .5, d) * vec3(.8, .98, 1.);
          color += vec3(.95, .78, .5) * smoothstep(1.35, 1.9, wave) * .07 * (1. - d);
          vec4 echo = ship(vec2(q.x - boatX + bend.x * .6, keel - 1. - (q.y - keel) * 1.15 - (keel - ${BOAT[1]}.)));
          if (q.y > keel) color = mix(color, echo.rgb * .62, echo.a * .75 * (1. - smoothstep(0., 40., q.y - keel)));
          color = mix(color, vec3(${[10, 31, 32].map(n => (n / 255).toFixed(4))}), smoothstep(.42, 1., d));
        }
        vec4 hull = ship(vec2(q.x - boatX, q.y - keel + ${BOAT[1]}. + sin(time * 1.3) * .8));
        gl_FragColor = vec4(mix(color, hull.rgb, hull.a), 1.);
      }`));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    gl.useProgram(p);
    for (const n of ['scene', 'boat', 'size', 'line', 'time', 'ratio', 'boatX']) u[n] = gl.getUniformLocation(p, n);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(p, 0, 'a'); gl.vertexAttribPointer(gl.getAttribLocation(p, 'a'), 2, gl.FLOAT, false, 0, 0);
    const blank = unit => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
      for (const [k, val] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, val); return t; };
    boatTexture = blank(1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, drawBoat());
    texture = blank(0);
    gl.uniform1i(u.scene, 0); gl.uniform1i(u.boat, 1);
  }

  function paint(ms) {
    if (lights < 1) { lights = still.matches ? 1 : Math.min(1, (ms - lightsFrom) / 900); dirty = true; }
    if (dirty) { compose(); dirty = false; if (gl) { gl.activeTexture(gl.TEXTURE0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, scene); } }
    if (!gl) return;
    const t = still.matches ? 4 : ms / 1000, lap = W + 700;
    gl.uniform2f(u.size, W, H); gl.uniform1f(u.line, waterline); gl.uniform1f(u.time, t); gl.uniform1f(u.ratio, ratio);
    gl.uniform1f(u.boatX, still.matches ? W * 0.3 : (t * 26 + W * 0.45) % lap - 260);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function frame(ms) {
    if (visible && (!still.matches || dirty || lights < 1)) paint(ms);
    requestAnimationFrame(frame);
  }

  /* ---------- Layout and scrolling ---------- */
  function layout() {
    W = hero.clientWidth; H = hero.clientHeight; ratio = Math.min(devicePixelRatio || 1, 2);
    waterline = Math.round(H - Math.max(118, Math.min(200, H * 0.22)));
    houseW = Math.max(W < 760 ? 86 : 104, W / COUNT);
    const text = document.querySelector('.headline').getBoundingClientRect().bottom - hero.getBoundingClientRect().top;
    floorH = Math.max(17, Math.min(38, (waterline - QUAY - text - 14) / 9.3));
    canvas.width = Math.round(W * ratio); canvas.height = Math.round(H * ratio);
    scene.width = canvas.width; scene.height = Math.round(waterline * ratio);
    if (gl) gl.viewport(0, 0, canvas.width, canvas.height);
    else { canvas.replaceWith(scene); scene.style.cssText = `position:absolute;left:0;top:0;width:${W}px;height:${waterline}px`; }
    const tall = floorH * 9.2 + QUAY;
    Object.assign(strip.style, { width: houseW * COUNT + 'px', height: tall + 'px', top: waterline - tall + 'px' });
    buttons.forEach(b => { b.style.width = houseW + 'px'; });
    sprites.clear(); dirty = true;
  }
  const centre = smooth => street.scrollTo({ left: (view.selected + 0.5) * houseW - W / 2, behavior: smooth && !still.matches ? 'smooth' : 'instant' });

  let grab = null, moved = false;                // drag the street with a mouse
  strip.addEventListener('pointerdown', e => { moved = false; if (e.pointerType === 'mouse' && e.button === 0) grab = { x: e.clientX, left: street.scrollLeft }; });
  addEventListener('pointermove', e => { if (!grab) return; const dx = e.clientX - grab.x; if (Math.abs(dx) > 5) { moved = true; street.classList.add('drag'); } if (moved) street.scrollLeft = grab.left - dx; });
  addEventListener('pointerup', () => { grab = null; street.classList.remove('drag'); });
  street.addEventListener('scroll', () => { dirty = true; }, { passive: true });
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(hero);
  let width = 0, height = 0;
  addEventListener('resize', () => { if (hero.clientWidth === width && hero.clientHeight === height) return; width = hero.clientWidth; height = hero.clientHeight; layout(); centre(false); });

  if (gl) setup();
  layout(); width = W; height = H;
  requestAnimationFrame(frame);

  return {
    dragged: () => moved,
    show({ relight, instant, ...next }) {
      const step = next.selected !== view.selected;
      view = next; dirty = true;
      if (relight) { lights = 0; lightsFrom = performance.now(); }
      if (instant) requestAnimationFrame(() => { layout(); centre(false); });
      else if (step) centre(true);
    },
  };
}
