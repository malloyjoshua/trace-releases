// The scopes on this page are real: a landscape is drawn on the graphics chip, and every waveform, parade and
// vectorscope is counted from its pixels, the way the app does it. No libraries, nothing loaded from elsewhere.

const VERTEX = `#version 300 es
out vec2 uv;
void main() { uv = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; gl_Position = vec4(uv * 2. - 1., 0, 1); }`

const SCENE = `#version 300 es
precision highp float;
in vec2 uv; out vec4 result;
uniform float aspect, time, gain, warm;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
void main() {
  vec2 at = uv;
  vec2 p = vec2((at.x - .5) * aspect, at.y), sun = vec2(.19 * aspect, .475);
  float d = length((p - sun) * vec2(1., 1.15)), side = abs(p.x - sun.x);
  // Dusk, from the horizon up. It cools as it gets further from the sun.
  vec3 sky = mix(vec3(.94, .50, .24), vec3(.62, .30, .30), smoothstep(.42, .60, at.y));
  sky = mix(sky, vec3(.20, .19, .34), smoothstep(.52, .76, at.y));
  sky = mix(sky, vec3(.035, .06, .15), smoothstep(.66, 1.02, at.y));
  sky = mix(sky, vec3(.12, .20, .34) * mix(1., .35, smoothstep(.5, 1., at.y)), smoothstep(.15, 1.7, side) * .72);
  sky += vec3(1., .52, .20) * exp(-d * 4.6) * .62;
  float drift = time * .010;
  float cloud = fbm(vec2(p.x * 1.5 + drift, at.y * 7.5) + fbm(p * 2.2 + drift) * .9);
  cloud = smoothstep(.50, .86, cloud) * smoothstep(.46, .58, at.y) * (1. - smoothstep(.74, 1., at.y) * .75);
  sky = mix(sky, mix(vec3(.17, .15, .26), vec3(1., .56, .32), exp(-d * 1.8)), cloud * .8);
  sky += vec3(1., .88, .66) * (1. - smoothstep(.043, .0455, length(p - sun))) * .8;
  vec3 c = sky;
  // Ridges, far to near, with mist lying between them.
  for (int i = 0; i < 6; i++) {
    float f = float(i) / 5., size = 1.1 + f * 1.5;
    float top = .455 - .078 * float(i) + (.035 + .075 * f) * (fbm(vec2(p.x * size + float(i) * 13.7, float(i) * 3.1)) - .5) * 2.4;
    top += (noise(vec2(p.x * 90., float(i))) - .5) * .006 * f;
    float hill = 1. - smoothstep(top - .0015, top + .0015, at.y);
    vec3 far = mix(vec3(.60, .33, .29), vec3(.20, .25, .38), smoothstep(.1, 1.3, side));
    vec3 land = mix(far, vec3(.020, .028, .045), pow(f, .55));
    float mist = smoothstep(0., .16, top - at.y) * (1. - f) * (.6 + .4 * fbm(vec2(p.x * 2. - time * .02, float(i) + time * .01)));
    land = mix(land, far * 1.18 + .03, mist * .62);
    land += vec3(1., .5, .2) * exp(-side * 3.2) * .10 * (1. - f);
    c = mix(c, land, hill);
  }
  c *= exp2(gain) * vec3(1. + .24 * warm, 1., 1. - .30 * warm);
  c += (hash(uv * 911. + fract(time) * 7.) - .5) * .010;
  result = vec4(clamp(c, 0., 1.), 1.);
}`

// mode 0 as it is, 1 false color with the app's own bands, 2 zebra
const SHOW = `#version 300 es
precision highp float;
in vec2 uv; out vec4 result;
uniform sampler2D pic; uniform int mode; uniform float level; uniform vec2 size;
void main() {
  vec3 c = texture(pic, uv).rgb;
  float y = dot(c, vec3(.2126, .7152, .0722)) * 100.;
  if (mode == 1) {
    c = y < 5. ? vec3(.10, .35, .95) : y >= 38. && y < 42. ? vec3(.20, .75, .30) : y >= 58. && y < 62. ? vec3(1., .55, .70)
      : y >= 99.5 ? vec3(.95, .12, .10) : y >= 95. ? vec3(1., .90, .15) : vec3(y / 100.);
  } else if (mode == 2 && y >= level && mod(uv.x * size.x + uv.y * size.y, 10.) < 5.) c = vec3(0.);
  result = vec4(c, 1.);
}`

// One dot for each sampled pixel. mode 0 brightness, 1 one color channel of a parade, 2 vectorscope
const DOTS = `#version 300 es
precision highp float;
uniform sampler2D pic; uniform ivec2 grid; uniform int mode, channel; uniform vec4 box; uniform float dot_size;
out vec3 tint;
void main() {
  vec2 at = (vec2(gl_VertexID % grid.x, gl_VertexID / grid.x) + .5) / vec2(grid), q;
  vec3 c = texture(pic, at).rgb;
  float y = dot(c, vec3(.2126, .7152, .0722));
  if (mode == 0) { q = vec2(at.x, y); tint = vec3(.80, .93, .88); }
  else if (mode == 1) {
    q = vec2((at.x * .96 + .02 + float(channel)) / 3., c[channel]);
    tint = channel == 0 ? vec3(1., .25, .25) : channel == 1 ? vec3(.18, .85, .33) : vec3(.28, .42, 1.);
  } else { q = vec2(.5) + vec2((c.b - y) / 1.8556, (c.r - y) / 1.5748); tint = mix(vec3(.80, .93, .88), c / max(max(c.r, max(c.g, c.b)), .001), .85); }
  gl_Position = vec4(mix(box.xy, box.zw, q) * 2. - 1., 0, 1);
  gl_PointSize = dot_size;
}`
const DOT = `#version 300 es
precision highp float;
in vec3 tint; out vec4 result; uniform float weight;
void main() { result = vec4(tint * weight, 1.); }`

// Turns counts into light: bright where many pixels land, still visible where few do.
const GLOW = `#version 300 es
precision highp float;
in vec2 uv; out vec4 result; uniform sampler2D pic;
void main() {
  vec3 c = texture(pic, uv).rgb;
  float most = max(c.r, max(c.g, c.b)), light = 1. - exp(-pow(most, .55) * 2.1);
  result = vec4(mix(c / max(most, 1e-5), vec3(1.), light * light * .12) * light, 1.);
}`

function start() {
  const canvas = document.createElement('canvas')
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' })
  if (!gl) return
  const deep = !!gl.getExtension('EXT_color_buffer_float')
  const still = matchMedia('(prefers-reduced-motion: reduce)')

  function program(vertex, fragment) {
    const p = gl.createProgram()
    for (const [kind, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const s = gl.createShader(kind)
      gl.shaderSource(s, text); gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s))
      gl.attachShader(p, s)
    }
    gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p))
    const at = {}
    for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const { name } = gl.getActiveUniform(p, i); at[name] = gl.getUniformLocation(p, name) }
    return { p, at }
  }
  const scene = program(VERTEX, SCENE), show = program(VERTEX, SHOW), dots = program(DOTS, DOT), glow = program(VERTEX, GLOW)
  gl.bindVertexArray(gl.createVertexArray())

  function target(width, height, float) {
    const texture = gl.createTexture(), frame = gl.createFramebuffer()
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texStorage2D(gl.TEXTURE_2D, 1, float && deep ? gl.RGBA16F : gl.RGBA8, width, height)
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
    return { texture, frame, width, height, free() { gl.deleteTexture(texture); gl.deleteFramebuffer(frame) } }
  }
  function into(t, width, height) { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.frame : null); gl.viewport(0, 0, t ? t.width : width, t ? t.height : height) }
  const cover = () => gl.drawArrays(gl.TRIANGLES, 0, 3)

  function drawScene(t, look, time) {
    into(t); gl.useProgram(scene.p)
    const u = scene.at
    gl.uniform1f(u.aspect, look.aspect); gl.uniform1f(u.time, time); gl.uniform1f(u.gain, look.gain); gl.uniform1f(u.warm, look.warm)
    cover()
  }

  // The hidden canvas grows to the biggest picture asked for. Each one is drawn in its corner, then copied to the page.
  function room(width, height) { if (canvas.width < width) canvas.width = width; if (canvas.height < height) canvas.height = height }
  function copy(to, width, height) { to.drawImage(canvas, 0, canvas.height - height, width, height, 0, 0, width, height) }

  /// A canvas on the page that keeps the size it is shown at.
  function sheet(element, most = 1600) {
    const s = { element, pen: element.getContext('2d', { alpha: false }), width: 0, height: 0, scale: 1 }
    s.fit = () => {
      const r = element.getBoundingClientRect(), scale = Math.min(devicePixelRatio || 1, 2, most / Math.max(r.width, 1))
      const w = Math.round(r.width * scale), h = Math.round(r.height * scale)
      if (w && h && (w !== s.width || h !== s.height)) { element.width = s.width = w; element.height = s.height = h; s.scale = scale; return true }
      return false
    }
    return s
  }

  const css = getComputedStyle(document.documentElement), color = name => css.getPropertyValue(name).trim()
  let ink, rule, font

  /// Paints one scope of the picture `pic` on a sheet.
  let counts
  function scope(s, kind, pic, grid) {
    const { width: w, height: h, scale } = s
    if (!w) return
    room(w, h)
    if (!counts || counts.width < w || counts.height < h) { const b = counts; counts = target(Math.max(w, b?.width || 0), Math.max(h, b?.height || 0), true); b?.free() }
    const pad = 12 * scale, left = kind === 'vector' ? pad : 40 * scale, top = 34 * scale
    let box = [left, pad, w - pad, h - top]
    if (kind === 'vector') { const side = Math.min(w - pad * 2, h - top - pad), x = (w - side) / 2; box = [x, pad, x + side, pad + side] }
    gl.bindFramebuffer(gl.FRAMEBUFFER, counts.frame); gl.viewport(0, 0, w, h)
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT)
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE)
    gl.useProgram(dots.p); gl.bindTexture(gl.TEXTURE_2D, pic.texture)
    const u = dots.at, parade = kind === 'parade'
    if (kind !== 'vector') grid = [Math.round((box[2] - box[0]) / scale * (parade ? .32 : 1)), 400]
    gl.uniform2i(u.grid, grid[0], grid[1])
    gl.uniform1i(u.mode, kind === 'wave' ? 0 : parade ? 1 : 2)
    gl.uniform4f(u.box, box[0] / w, box[1] / h, box[2] / w, box[3] / h)
    const size = kind === 'vector' ? 1.5 * scale : Math.max(1, scale)
    gl.uniform1f(u.dot_size, size)
    // As bright on a big scope as on a small one: the light each pixel brings is shared out over the area it can land on.
    const area = (box[2] - box[0]) * (box[3] - box[1]) / (parade ? 3 : 1)
    gl.uniform1f(u.weight, Math.min(1, area / (grid[0] * grid[1] * size * size) * (kind === 'vector' ? .05 : .085)))
    for (let c = 0; c < (parade ? 3 : 1); c++) { gl.uniform1i(u.channel, c); gl.drawArrays(gl.POINTS, 0, grid[0] * grid[1]) }
    gl.disable(gl.BLEND)
    into(null, counts.width, counts.height); if (canvas.width < counts.width || canvas.height < counts.height) { room(counts.width, counts.height); into(null, counts.width, counts.height) }
    gl.useProgram(glow.p); gl.bindTexture(gl.TEXTURE_2D, counts.texture); cover()
    copy(s.pen, w, h)

    const pen = s.pen
    pen.globalCompositeOperation = 'lighten'
    pen.lineWidth = scale; pen.strokeStyle = rule; pen.fillStyle = ink
    pen.font = `500 ${11 * scale}px ${font}`; pen.textBaseline = 'middle'
    const y = v => h - (box[1] + (box[3] - box[1]) * v)
    if (kind === 'vector') {
      const cx = (box[0] + box[2]) / 2, cy = h - (box[1] + box[3]) / 2, side = box[2] - box[0]
      pen.beginPath(); pen.arc(cx, cy, side / 2, 0, 7); pen.moveTo(cx - side / 2, cy); pen.lineTo(cx + side / 2, cy); pen.moveTo(cx, cy - side / 2); pen.lineTo(cx, cy + side / 2); pen.stroke()
      const angle = 123 * Math.PI / 180
      pen.strokeStyle = ink; pen.beginPath(); pen.moveTo(cx, cy); pen.lineTo(cx + Math.cos(angle) * side / 2, cy - Math.sin(angle) * side / 2); pen.stroke()
      pen.textAlign = 'center'
      for (const [name, r, g, b] of [['R', 1, 0, 0], ['Mg', 1, 0, 1], ['B', 0, 0, 1], ['Cy', 0, 1, 1], ['G', 0, 1, 0], ['Yl', 1, 1, 0]]) {
        const l = .2126 * r + .7152 * g + .0722 * b, x = (b - l) / 1.8556 * .75, v = (r - l) / 1.5748 * .75
        pen.strokeStyle = `rgb(${r * 170 + 60} ${g * 170 + 60} ${b * 170 + 60})`
        pen.strokeRect(cx + x * side - 4 * scale, cy - v * side - 4 * scale, 8 * scale, 8 * scale)
        if (side > 170 * scale) pen.fillText(name, cx + x * side * 1.2, cy - v * side * 1.2)
      }
    } else {
      pen.textAlign = 'right'
      for (const v of h > 170 * scale ? [0, .25, .5, .75, 1] : [0, .5, 1]) {
        pen.beginPath(); pen.moveTo(box[0], y(v)); pen.lineTo(box[2], y(v)); pen.stroke()
        pen.fillText(`${v * 100}%`, box[0] - 6 * scale, y(v))
      }
    }
    pen.globalCompositeOperation = 'source-over'
  }

  function picture(s, pic, mode = 0, level = 0) {
    const { width: w, height: h } = s
    if (!w) return
    room(w, h); into(null, w, h)
    gl.useProgram(show.p); gl.bindTexture(gl.TEXTURE_2D, pic.texture)
    gl.uniform1i(show.at.mode, mode); gl.uniform1f(show.at.level, level); gl.uniform2f(show.at.size, w / s.scale, h / s.scale)
    cover(); copy(s.pen, w, h)
  }

  /// The numbers, in percent, from a small copy of the scene.
  const small = target(96, 54), bytes = new Uint8Array(96 * 54 * 4)
  function numbers(look, time) {
    drawScene(small, look, time)
    gl.readPixels(0, 0, 96, 54, gl.RGBA, gl.UNSIGNED_BYTE, bytes)
    let r = 0, g = 0, b = 0, over = 0
    const n = bytes.length / 4, levels = new Uint32Array(1001)
    for (let i = 0; i < bytes.length; i += 4) {
      r += bytes[i]; g += bytes[i + 1]; b += bytes[i + 2]
      levels[Math.round((.2126 * bytes[i] + .7152 * bytes[i + 1] + .0722 * bytes[i + 2]) / 255 * 1000)]++
      if (bytes[i] > 254 || bytes[i + 1] > 254 || bytes[i + 2] > 254) over++
    }
    const k = 100 / 255 / n
    r *= k; g *= k; b *= k
    let white = 1000, black = 0
    for (let seen = 0; white > 0 && (seen += levels[white]) < n * .001; white--);
    for (let seen = 0; black < 1000 && (seen += levels[black]) < n * .001; black++);
    return { black: black / 10, white: white / 10, average: .2126 * r + .7152 * g + .0722 * b, red: r, green: g, blue: b, over: over / n * 100 }
  }
  const tenths = (v, signed) => { const t = Math.round(v * 10); return (t < 0 ? '−' : signed && t > 0 ? '+' : '') + (Math.abs(t) / 10).toFixed(1) }

  /// The app's own wording: Difference.reading in Sources/Window/Match.swift.
  function reading(a, b) {
    const redGreen = (a.red - a.green) - (b.red - b.green), blueGreen = (a.blue - a.green) - (b.blue - b.green)
    const warmth = redGreen - blueGreen, green = -(redGreen + blueGreen) / 2, average = a.average - b.average, white = a.white - b.white, hue = []
    if (Math.abs(warmth) >= 2) hue.push(warmth > 0 ? 'warmer' : 'cooler')
    if (Math.abs(green) >= 2) hue.push(green > 0 ? 'greener' : 'more magenta')
    const light = Math.abs(average) >= 2 ? `${Math.round(Math.abs(average))}% ${average > 0 ? 'brighter' : 'darker'}`
      : Math.abs(white) >= 3 ? `highlights ${Math.round(Math.abs(white))}% ${white > 0 ? 'higher' : 'lower'}` : ''
    const first = hue.length ? hue.join(' and ') : light
    if (!first) return ''
    return first[0].toUpperCase() + first.slice(1) + ' than Cam A' + (hue.length && light ? `, ${light}` : '')
  }

  const stages = []
  function stage(root, make) {
    const s = { root, seen: false, stale: true, ...make }
    new IntersectionObserver(([e]) => { s.seen = e.isIntersecting; s.stale = true; wake() }, { rootMargin: '-1px' }).observe(root)
    new ResizeObserver(() => { s.stale = true; wake() }).observe(root)
    stages.push(s)
    return s
  }
  const find = (root, name) => root.querySelector(`[data-live="${name}"]`)

  // The first screen: the landscape fills it, and the pointer is the light.
  const hero = document.querySelector('.hero')
  {
    const back = sheet(find(hero, 'picture'), 1440), wave = sheet(find(hero, 'wave')), parade = sheet(find(hero, 'parade')), vector = sheet(find(hero, 'vector'))
    const out = Object.fromEntries([...hero.querySelectorAll('[data-number]')].map(e => [e.dataset.number, e]))
    const look = { aspect: 16 / 9, gain: 0, warm: 0 }, aim = { gain: 0, warm: 0 }
    let pic, told = 0
    const s = stage(hero, {
      draw(time, now) {
        if ([back, wave, parade, vector].map(x => x.fit()).some(Boolean) || !pic) { pic?.free(); pic = target(Math.max(back.width, 2), Math.max(back.height, 2)); look.aspect = back.width / back.height }
        const ease = still.matches ? 1 : .09
        look.gain += (aim.gain - look.gain) * ease; look.warm += (aim.warm - look.warm) * ease
        drawScene(pic, look, time); picture(back, pic)
        const grid = innerWidth < 700 ? [300, 200] : [560, 300]
        scope(wave, 'wave', pic, grid); scope(parade, 'parade', pic, grid); scope(vector, 'vector', pic, grid)
        if (now - told > 250 || still.matches) { told = now; const n = numbers(look, time); for (const k in out) out[k].textContent = tenths(n[k]) }
        return Math.abs(aim.gain - look.gain) + Math.abs(aim.warm - look.warm) > .002
      },
    })
    // On the whole page, because the menu lies over the picture.
    addEventListener('pointermove', e => {
      const r = hero.getBoundingClientRect()
      if (e.clientY > r.bottom) { if (aim.gain || aim.warm) { aim.gain = aim.warm = 0; s.stale = true; wake() } return }
      aim.warm = ((e.clientX - r.left) / r.width - .5) * 1.7
      aim.gain = (.5 - (e.clientY - r.top) / r.height) * 1.7
      s.stale = true; wake()
    }, { passive: true })
    document.documentElement.addEventListener('pointerleave', () => { aim.gain = aim.warm = 0; s.stale = true; wake() })
  }

  // Compare: Cam B starts out wrong, and the two sliders put it right. Both see the same scene, so 0 and 0 is a match.
  const compare = document.querySelector('.match')
  {
    const sheets = Object.fromEntries(['a-picture', 'a-wave', 'a-vector', 'b-picture', 'b-wave', 'b-vector'].map(k => [k, sheet(find(compare, k), 1200)]))
    const line = compare.querySelector('.verdict'), light = compare.querySelector('[name=light]'), warmth = compare.querySelector('[name=warmth]'), help = compare.querySelector('.match__how')
    const a = { aspect: 2, gain: .15, warm: 0 }, b = { aspect: 2, gain: 0, warm: 0 }
    let pics, told = 0, soon
    const status = compare.querySelector('.sr-status')
    const s = stage(compare, {
      draw(time, now) {
        const moved = Object.values(sheets).map(x => x.fit()).some(Boolean)
        if (moved || !pics) { pics?.forEach(p => p.free()); const p = sheets['a-picture']; pics = [target(Math.max(p.width, 2), Math.max(p.height, 2)), target(Math.max(p.width, 2), Math.max(p.height, 2))] }
        b.gain = .15 + Number(light.value) / 100; b.warm = Number(warmth.value) / 100
        ;[a, b].forEach((look, i) => {
          const k = 'ab'[i]
          drawScene(pics[i], look, time); picture(sheets[`${k}-picture`], pics[i])
          scope(sheets[`${k}-wave`], 'wave', pics[i], [420, 240]); scope(sheets[`${k}-vector`], 'vector', pics[i], [420, 240])
        })
        if (now - told > 200 || s.stale) {
          told = now
          const said = reading(numbers(b, time), numbers(a, time))
          const text = said || 'Matched.'
          if (line.textContent !== text) { line.textContent = text; clearTimeout(soon); soon = setTimeout(() => { status.textContent = 'Cam B: ' + text }, 700) }
          line.classList.toggle('is-matched', !said)
          help.textContent = said ? 'Move the sliders until they match.' : 'Nothing left to fix, so Trace stays quiet.'
        }
      },
    })
    for (const input of [light, warmth]) input.addEventListener('input', () => { s.stale = true; wake() })
  }

  // False color and zebra, with one exposure slider for both.
  const check = document.querySelector('.check')
  {
    const bands = sheet(find(check, 'false'), 1200), zebra = sheet(find(check, 'zebra'), 1200), light = check.querySelector('[name=exposure]')
    const look = { aspect: 16 / 10, gain: 0, warm: 0 }
    let pic
    const s = stage(check, {
      draw(time) {
        if ([bands, zebra].map(x => x.fit()).some(Boolean) || !pic) { pic?.free(); pic = target(Math.max(bands.width, 2), Math.max(bands.height, 2)); look.aspect = bands.width / bands.height }
        look.gain = Number(light.value) / 100
        drawScene(pic, look, time); picture(bands, pic, 1); picture(zebra, pic, 2, 70)
      },
    })
    light.addEventListener('input', () => { s.stale = true; wake() })
  }

  // What a screen reader says for a slider.
  for (const i of document.querySelectorAll('input[type=range]')) {
    const say = () => { const v = Number(i.value); i.setAttribute('aria-valuetext', i.name === 'warmth' ? (v ? `${Math.abs(v)} ${v > 0 ? 'warmer' : 'cooler'}` : 'neutral') : `${tenths(v / 100, true)} stops`) }
    i.addEventListener('input', say); say()
  }

  // Thirty pictures a second, only for what is on screen. With reduced motion the scene holds still and redraws when something is changed.
  let asked = false, last = 0
  function wake() { if (!asked) { asked = true; requestAnimationFrame(tick) } }
  function tick(now) {
    asked = false
    if (now - last < 30) return wake()
    // Safari can run this before the stylesheet has arrived.
    if (!rule) { ink = color('--color-muted'); rule = color('--color-rule'); font = color('--font-body'); if (!rule) return wake() }
    last = now
    const time = still.matches ? 40 : 40 + now / 1000
    let again = false
    for (const s of stages) if (s.seen && (s.stale || !still.matches)) { const more = s.draw(time, now); s.stale = !!more; again ||= more || !still.matches }
    if (again && !document.hidden) wake()
  }
  document.addEventListener('visibilitychange', wake)
  still.addEventListener('change', () => { stages.forEach(s => { s.stale = true }); wake() })
  canvas.addEventListener('webglcontextlost', () => { stages.length = 0; document.documentElement.classList.remove('live') })
  document.documentElement.classList.add('live')
  wake()
}

try { start() } catch (e) { document.documentElement.classList.remove('live'); console.warn('The live scopes could not start.', e) }

const button = document.querySelector('.get .btn')
if (navigator.clipboard) {
  button.hidden = false
  button.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(document.querySelector('.get .line').textContent); button.textContent = 'Copied' }
    catch { button.textContent = 'Select it and copy' }
    setTimeout(() => { button.textContent = 'Copy the line' }, 2000)
  })
}
