import { JAR, MAX_LAYERS, fragment, vertex } from "./shader";

export interface JarFrame {
  /** Where to draw, in CSS pixels from the canvas's top left. */
  x: number;
  y: number;
  width: number;
  height: number;
  yaw: number;
  pitch: number;
  /** Bottom to top. Heights are shares of the space between the jar's floor and its brim. */
  layers: { base: number; top: number; offset: number; color: Float32Array | number[] }[];
  pour: number;
  pourColor?: Float32Array | number[];
  /** Height of the budget line, as a share of the scale. Leave out to hide it. */
  ring?: number;
  ringColor?: number[];
  showScale: boolean;
}

/** "#b66757" to linear rgb, which is what the lighting maths expects. */
export function toLinear(hex: string): number[] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
}

const INNER = JAR.brim - JAR.floor;
/** Size of a grain of dust, in the jar's own units. On a small jar it grows to one pixel, because less than that would shimmer. */
const GRAIN = 0.0062;

/**
 * Resolves when the page is on screen. Starting WebGL for the first time keeps the graphics card busy for up to
 * a second, so the jar waits its turn and the numbers show first.
 */
const painted = new Promise<void>((done) => {
  const seen = () => performance.getEntriesByName("first-contentful-paint").length > 0;
  if (seen()) return done();
  new PerformanceObserver((_, observer) => {
    if (!seen()) return;
    observer.disconnect();
    done();
  }).observe({ type: "paint", buffered: true });
});

/** Compiles in the background where the browser can, so the page keeps responding. */
async function link(gl: WebGL2RenderingContext): Promise<WebGLProgram> {
  const program = gl.createProgram()!;
  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    return shader;
  };
  const shaders = [compile(gl.VERTEX_SHADER, vertex), compile(gl.FRAGMENT_SHADER, fragment)];
  gl.linkProgram(program);
  // Any other question about the program would hold up the page until it is done.
  const background = gl.getExtension("KHR_parallel_shader_compile");
  while (background && !gl.getProgramParameter(program, background.COMPLETION_STATUS_KHR)) await new Promise(requestAnimationFrame);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program) || shaders.map((s) => gl.getShaderInfoLog(s)).join("\n"));
  }
  return program;
}

export class JarRenderer {
  private canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext;
  private at: Record<string, WebGLUniformLocation | null> = {};
  private span = new Float32Array(MAX_LAYERS * 3);
  private color = new Float32Array(MAX_LAYERS * 3);
  private texture: WebGLTexture | null;
  private ratio = 1;
  private cssHeight = 0;

  /** Null when WebGL 2 is missing, so the caller can show the flat jar instead. */
  static async create(canvas: HTMLCanvasElement): Promise<JarRenderer | null> {
    await painted;
    const gl = canvas.getContext("webgl2", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "low-power",
    });
    if (!gl) return null;
    try {
      return new JarRenderer(canvas, gl, await link(gl));
    } catch (error) {
      console.warn("The 3D jar could not start, showing the flat one.", error);
      return null;
    }
  }

  private constructor(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext, program: WebGLProgram) {
    this.canvas = canvas;
    this.gl = gl;
    gl.useProgram(program);
    for (const name of ["uSize", "uYaw", "uPitch", "uCount", "uSpan", "uColor", "uTop", "uLifted", "uPour", "uPourColor", "uTime", "uGrain", "uScale", "uScaleOn", "uRing", "uRingColor"]) {
      this.at[name] = gl.getUniformLocation(program, name);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(program, "a");
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    this.texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    gl.enable(gl.SCISSOR_TEST);
  }

  /** Small jars ask for at least two pixels per CSS pixel, so their fine lines stay smooth on any screen. */
  resize(cssWidth: number, cssHeight: number, atLeast = 1) {
    this.ratio = Math.min(Math.max(window.devicePixelRatio || 1, atLeast), 2);
    this.cssHeight = cssHeight;
    const w = Math.max(1, Math.round(cssWidth * this.ratio));
    const h = Math.max(1, Math.round(cssHeight * this.ratio));
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
  }

  /** The printed scale: a canvas whose alpha is the ink. */
  setScale(source: HTMLCanvasElement) {
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  draw(jars: JarFrame[], time = 0) {
    const { gl, at, ratio } = this;
    gl.scissor(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    for (const jar of jars) {
      const x = Math.round(jar.x * ratio);
      const w = Math.round(jar.width * ratio);
      const h = Math.round(jar.height * ratio);
      const y = Math.round((this.cssHeight - jar.y - jar.height) * ratio);
      gl.viewport(x, y, w, h);
      gl.scissor(x, y, w, h);
      const count = Math.min(jar.layers.length, MAX_LAYERS);
      let top = 0;
      let lifted = 0;
      for (let i = 0; i < count; i++) {
        const l = jar.layers[i];
        this.span[i * 3] = l.base * INNER;
        this.span[i * 3 + 1] = l.top * INNER;
        this.span[i * 3 + 2] = l.offset * INNER;
        this.color.set(l.color, i * 3);
        top = Math.max(top, (l.top + l.offset) * INNER);
        lifted = Math.max(lifted, l.offset);
      }
      gl.uniform2f(at.uSize, w, h);
      gl.uniform1f(at.uYaw, jar.yaw);
      gl.uniform1f(at.uPitch, jar.pitch);
      gl.uniform1i(at.uCount, count);
      gl.uniform3fv(at.uSpan, this.span);
      gl.uniform3fv(at.uColor, this.color);
      gl.uniform1f(at.uTop, top);
      gl.uniform1f(at.uLifted, lifted);
      gl.uniform1f(at.uPour, jar.pour);
      gl.uniform3fv(at.uPourColor, jar.pourColor ?? [0, 0, 0]);
      gl.uniform1f(at.uTime, time);
      gl.uniform1f(at.uGrain, Math.max(GRAIN, JAR.viewHeight / h));
      gl.uniform1f(at.uScaleOn, jar.showScale ? 1 : 0);
      gl.uniform1f(at.uRing, jar.ring === undefined ? -1 : jar.ring * INNER);
      gl.uniform3fv(at.uRingColor, jar.ringColor ?? [0, 0, 0]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  }

  dispose() {
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
