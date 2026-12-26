/** Check the game canvas only. The DOM controls and browser chrome are separate.
 * A bright sky or a passing headlamp must not trigger recovery. Sample the road
 * and its shoulders at four heights, twice, before dropping a rendering stage.
 */
const ROWS = [.32, .46, .59, .72], COLS = [.22, .50, .78];
const PATCHES = ROWS.length * COLS.length, PIXELS = 16, STRIDE = 256;
export function washedOut(data: Uint8Array) {
  let white = 0;
  for (let patch = 0; patch < PATCHES; patch++) {
    let count = 0;
    for (let x = 0; x < PIXELS; x++) {
      const j = patch * STRIDE + x * 4;
      // Valid for both BGRA and RGBA swap chains.
      if (Math.min(data[j], data[j+1], data[j+2]) >= 228) count++;
    }
    if (count >= 13) white++;
  }
  return white >= 10;
}

export class PictureCheck {
  private samples?: GPUBuffer;
  private pending = false;
  private misses = 0;
  private next = 0;
  private remaining = 4;
  private disabled = false;

  check(gpu: GPUDevice, texture: GPUTexture, cut: boolean, recover: () => void) {
    if (this.disabled || texture.width < 64 || texture.height < 64) return;
    const time = performance.now();
    if (cut) { this.remaining = 4; this.misses = 0; this.next = 0; }
    if (this.pending || time < this.next) return;
    const samples = this.samples ??= gpu.createBuffer({
      label: 'Mobile picture check', size: STRIDE * PATCHES,
      usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
    });
    this.pending = true;
    // Tiny, non-blocking readback after presentation. No screenshots are
    // stored or transmitted and no frame ever waits for the CPU to read it.
    const enc = gpu.createCommandEncoder();
    let offset = 0;
    for (const y of ROWS) for (const x of COLS) {
      const origin = [Math.floor(texture.width * x) - PIXELS / 2, Math.floor(texture.height * y)];
      enc.copyTextureToBuffer({ texture, origin }, { buffer: samples, offset }, [PIXELS, 1]);
      offset += STRIDE;
    }
    gpu.queue.submit([enc.finish()]);
    samples.mapAsync(GPUMapMode.READ).then(() => {
      const white = washedOut(new Uint8Array(samples.getMappedRange()));
      samples.unmap();
      this.misses = white ? this.misses + 1 : 0;
      if (this.misses === 2) {
        this.misses = 0;
        this.remaining = 4;
        recover();
      }
      if (!white && this.remaining > 0) this.remaining--;
      this.next = performance.now() + (white || this.remaining > 0 ? 260 : 5000);
    }).catch(() => { this.disabled = true; }).finally(() => { this.pending = false; });
  }
}
