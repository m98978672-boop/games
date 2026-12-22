import { ITEMS } from './items.js';

export const HOTBAR = 9;
export const SIZE = 36;

export class Inventory {
  constructor(slots = null) {
    this.slots = slots ? slots.map((s) => (s ? { ...s } : null)) : new Array(SIZE).fill(null);
    while (this.slots.length < SIZE) this.slots.push(null);
  }

  // Добавляет предметы, возвращает остаток, который не поместился.
  add(key, count = 1, data = null) {
    const info = ITEMS[key];
    if (!info || count <= 0) return 0;
    if (info.stack > 1) {
      for (const slot of this.slots) {
        if (!count) break;
        if (slot && slot.id === key && slot.count < info.stack) {
          const take = Math.min(count, info.stack - slot.count);
          slot.count += take;
          count -= take;
        }
      }
    }
    for (let i = 0; i < SIZE && count > 0; i++) {
      if (this.slots[i]) continue;
      const take = Math.min(count, info.stack);
      const slot = { id: key, count: take };
      if (info.type === 'gun') slot.ammo = data?.ammo ?? info.clip;
      this.slots[i] = slot;
      count -= take;
    }
    return count;
  }

  // Убирает count штук. Возвращает true, если хватило.
  remove(key, count = 1) {
    if (this.count(key) < count) return false;
    for (let i = SIZE - 1; i >= 0 && count > 0; i--) {
      const slot = this.slots[i];
      if (!slot || slot.id !== key) continue;
      const take = Math.min(count, slot.count);
      slot.count -= take;
      count -= take;
      if (slot.count <= 0) this.slots[i] = null;
    }
    return true;
  }

  takeFromSlot(index, count = 1) {
    const slot = this.slots[index];
    if (!slot) return null;
    const take = Math.min(count, slot.count);
    const out = { ...slot, count: take };
    slot.count -= take;
    if (slot.count <= 0) this.slots[index] = null;
    return out;
  }

  count(key) {
    let n = 0;
    for (const slot of this.slots) if (slot && slot.id === key) n += slot.count;
    return n;
  }

  has(key, count = 1) {
    return this.count(key) >= count;
  }

  find(key) {
    return this.slots.findIndex((s) => s && s.id === key);
  }

  hasSpaceFor(key, count = 1) {
    const info = ITEMS[key];
    if (!info) return false;
    let room = 0;
    for (const slot of this.slots) {
      if (!slot) room += info.stack;
      else if (slot.id === key) room += info.stack - slot.count;
    }
    return room >= count;
  }

  // Клик в окне инвентаря: cursor — стопка «в руке». Возвращает новую стопку.
  click(index, cursor, right = false) {
    const slot = this.slots[index];
    const info = cursor ? ITEMS[cursor.id] : null;
    if (!cursor) {
      if (!slot) return null;
      if (right && slot.count > 1) {
        const half = Math.ceil(slot.count / 2);
        return this.takeFromSlot(index, half);
      }
      this.slots[index] = null;
      return slot;
    }
    if (!slot) {
      if (right) {
        this.slots[index] = { ...cursor, count: 1 };
        cursor.count -= 1;
        return cursor.count > 0 ? cursor : null;
      }
      this.slots[index] = cursor;
      return null;
    }
    if (slot.id === cursor.id && info.stack > 1) {
      const amount = right ? 1 : cursor.count;
      const take = Math.min(amount, info.stack - slot.count);
      slot.count += take;
      cursor.count -= take;
      return cursor.count > 0 ? cursor : null;
    }
    this.slots[index] = cursor;
    return slot;
  }

  // Быстрое перемещение между панелью и рюкзаком (Shift+клик).
  quickMove(index) {
    const slot = this.slots[index];
    if (!slot) return;
    const [from, to] = index < HOTBAR ? [HOTBAR, SIZE] : [0, HOTBAR];
    const info = ITEMS[slot.id];
    for (let i = from; i < to && slot.count > 0; i++) {
      const other = this.slots[i];
      if (other && other.id === slot.id && other.count < info.stack) {
        const take = Math.min(slot.count, info.stack - other.count);
        other.count += take;
        slot.count -= take;
      }
    }
    if (slot.count <= 0) { this.slots[index] = null; return; }
    for (let i = from; i < to; i++) {
      if (!this.slots[i]) {
        this.slots[i] = slot;
        this.slots[index] = null;
        return;
      }
    }
  }

  serialize() {
    return this.slots.map((s) => (s ? { ...s } : null));
  }
}
