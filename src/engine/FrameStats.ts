/**
 * Collects frame times for the performance report (FPS, p95 frame time,
 * entity count). Kept in a fixed-size ring buffer so it never grows.
 */
const CAPACITY = 60 * 60 * 4; // four minutes at 60 FPS

export interface FrameReport {
  frames: number;
  averageFps: number;
  p95FrameMs: number;
  maxEntities: number;
}

export class FrameStats {
  private readonly times = new Float32Array(CAPACITY);
  private count = 0;
  private index = 0;
  private maxEntities = 0;

  record(frameMs: number, entities: number): void {
    this.times[this.index] = frameMs;
    this.index = (this.index + 1) % CAPACITY;
    this.count = Math.min(this.count + 1, CAPACITY);
    if (entities > this.maxEntities) this.maxEntities = entities;
  }

  reset(): void {
    this.count = 0;
    this.index = 0;
    this.maxEntities = 0;
  }

  report(): FrameReport {
    const values = Array.from(this.times.subarray(0, this.count)).sort((a, b) => a - b);
    const total = values.reduce((sum, v) => sum + v, 0);
    const p95 = values.length ? values[Math.min(values.length - 1, Math.floor(values.length * 0.95))]! : 0;
    return {
      frames: values.length,
      averageFps: total > 0 ? Math.round((values.length / total) * 1000 * 10) / 10 : 0,
      p95FrameMs: Math.round(p95 * 100) / 100,
      maxEntities: this.maxEntities,
    };
  }
}
