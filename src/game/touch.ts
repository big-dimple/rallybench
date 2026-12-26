/** One owner per finger. The two thumbs can steer and operate a pedal at
 * the same time. Swapping between opposite actions never requires a lift. */
export type TouchKey = 'left' | 'right' | 'gas' | 'brake';
export const bank = (key: TouchKey) => key === 'left' || key === 'right' ? 'steer' : 'pedal';
export class TouchDrive {
  private fingers = new Map<number, TouchKey>();
  steer = 0;
  gas = 0;
  brake = 0;
  press(id: number, key: TouchKey) {
    this.fingers.delete(id);
    this.fingers.set(id, key);
    this.sync();
  }
  slide(id: number, key: TouchKey) {
    const from = this.fingers.get(id);
    if (from && from !== key && bank(from) === bank(key)) this.press(id, key);
  }
  release(id: number) { if (this.fingers.delete(id)) this.sync(); }
  clear() { this.fingers.clear(); this.sync(); }
  private sync() {
    this.steer = this.gas = this.brake = 0;
    for (const key of this.fingers.values()) {
      if (key === 'left' || key === 'right') this.steer = key === 'left' ? -1 : 1;
      else { this.gas = +(key === 'gas'); this.brake = +(key === 'brake'); }
    }
  }
}
