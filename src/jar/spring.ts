/** A damped spring. `step` returns false once it has come to rest, so the caller can stop drawing. */
export class Spring {
  value: number;
  target: number;
  private velocity = 0;
  private stiffness: number;
  private damping: number;

  constructor(value: number, stiffness = 120, damping = 18) {
    this.value = this.target = value;
    this.stiffness = stiffness;
    this.damping = damping;
  }

  jump(value: number) {
    this.value = this.target = value;
    this.velocity = 0;
  }

  step(seconds: number): boolean {
    if (this.value === this.target && this.velocity === 0) return false;
    // Small fixed steps keep it stable when a frame arrives late.
    for (let left = seconds; left > 0; left -= 1 / 240) {
      const dt = Math.min(left, 1 / 240);
      this.velocity += ((this.target - this.value) * this.stiffness - this.velocity * this.damping) * dt;
      this.value += this.velocity * dt;
    }
    if (Math.abs(this.target - this.value) < 0.0004 && Math.abs(this.velocity) < 0.002) this.jump(this.target);
    return true;
  }
}
