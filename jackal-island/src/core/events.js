export class Emitter {
  constructor() {
    this.handlers = new Map();
  }

  on(type, fn) {
    if (!this.handlers.has(type)) this.handlers.set(type, []);
    this.handlers.get(type).push(fn);
    return () => {
      const list = this.handlers.get(type) || [];
      const i = list.indexOf(fn);
      if (i >= 0) list.splice(i, 1);
    };
  }

  emit(type, payload = {}) {
    const list = this.handlers.get(type);
    if (list) for (const fn of [...list]) fn(payload);
    const any = this.handlers.get('*');
    if (any) for (const fn of [...any]) fn(type, payload);
  }
}
