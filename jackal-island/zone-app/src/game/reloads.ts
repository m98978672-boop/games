/**
 * Keyframed reload choreographies. All hand / part coordinates are in gun pixel space,
 * so hands stay glued to magazines, bolts and shells no matter how the gun is tilted.
 */
import type { Key, TEvent, Timeline } from "./timeline";
import type { WeaponDef } from "./weapons";
import type { V3 } from "./voxel";

const Z6 = [0, 0, 0, 0, 0, 0];
const add = (a: number[], c: number[]): V3 => [a[0] + c[0], a[1] + c[1], (a[2] ?? 0) + (c[2] ?? 0)];
/** part keyframe: offset (px), rotation, visibility */
const P = (x = 0, y = 0, z = 0, rx = 0, rz = 0, vis = 1) => [x, y, z, rx, 0, rz, vis];
/** prop keyframe: position (px), z rotation, visibility */
const R = (p: number[], vis = 1, rz = 0) => [p[0], p[1], p[2] ?? 0, rz, vis];
const hidden = (p: number[]) => R(p, 0);

const pouch = (def: WeaponDef): V3 => [def.grip[0] - 1, def.grip[1] - 12, 3];

function rotateAround(p: V3, pivot: V3, rz: number): V3 {
  const dx = p[0] - pivot[0];
  const dy = p[1] - pivot[1];
  return [pivot[0] + dx * Math.cos(rz) - dy * Math.sin(rz), pivot[1] + dx * Math.sin(rz) + dy * Math.cos(rz), p[2]];
}

type MagVariant = "mag" | "pistol" | "ak" | "hk" | "m4" | "drum" | "sniper";

function magReload(def: WeaponDef, v: MagVariant): Timeline {
  const S = def.support;
  const M = def.magGrab!;
  const d = def.magDir!;
  const H = def.handle!;
  const G = def.grip;
  const POUCH = pouch(def);
  const out = (k: number): V3 => [d[0] * k, d[1] * k, 0];
  const pivot: V3 = def.pivots?.mag ?? [0, 0, 0];
  const s = v === "hk" ? 0.55 : 0;
  const tilt =
    v === "pistol"
      ? [-0.3, 0.02, -0.05, -0.5, 0.15, 0.36]
      : v === "drum"
        ? [-0.15, 0.1, 0, -0.3, 0.2, 0.2]
        : [-0.15, 0.02, 0, -0.45, 0.22, 0.2];

  const lh: Key[] = [[0, S]];
  const mag: Key[] = [[0, P()]];
  const events: TEvent[] = [];

  if (v === "hk") {
    lh.push([0.22, H], [0.45, add(H, [-4.6, 0.9, 0])]);
    events.push({ t: 0.36, sfx: "rack" });
  }

  if (v === "ak") {
    const rocked = (x: number, y: number, z: number, rz: number): V3 => add(rotateAround(M, pivot, rz), [x, y, z]);
    lh.push(
      [0.35, M],
      [0.55, rocked(0, 0, 0, 0.5)],
      [0.85, rocked(1, -6, 0, 0.5)],
      [1.0, rocked(0, -11, 1, 0.45)],
      [1.28, POUCH],
      [1.45, POUCH],
      [1.85, rocked(2, -5, 0, 0.5)],
      [2.05, rocked(0, 0, 0, 0.5)],
      [2.27, M],
    );
    const off = add(POUCH, [-M[0], -M[1], -M[2]]);
    mag.push(
      [0.35, P()],
      [0.55, P(0, 0, 0, 0, 0.5)],
      [0.85, P(1, -6, 0, 0, 0.5)],
      [1.0, P(0, -11, 1, 0, 0.45)],
      [1.001, P(0, -11, 1, 0, 0.45, 0)],
      [1.44, P(off[0], off[1], off[2], 0, 0.3, 0)],
      [1.45, P(off[0], off[1], off[2], 0, 0.3)],
      [1.85, P(2, -5, 0, 0, 0.5)],
      [2.05, P(0, 0, 0, 0, 0.5)],
      [2.25, P()],
    );
    events.push(
      { t: 0.46, sfx: "click" },
      { t: 0.75, sfx: "magOut" },
      { t: 1.0, dropMag: true },
      { t: 1.95, sfx: "click" },
      { t: 2.22, sfx: "magIn" },
    );
  } else {
    const gone = add(out(9), [-1.5, 0, 1]);
    const off = add(POUCH, [-M[0], -M[1], -M[2]]);
    lh.push(
      [s + 0.3, M],
      [s + 0.45, M],
      [s + 0.7, add(M, out(5))],
      [s + 0.95, add(M, gone)],
      [s + 1.25, POUCH],
      [s + 1.42, POUCH],
      [s + 1.85, add(M, out(6))],
      [s + 2.05, M],
      [s + 2.18, add(M, [0, 0.7, 0])],
    );
    mag.push(
      [s + 0.45, P()],
      [s + 0.7, P(...out(5))],
      [s + 0.95, P(...gone)],
      [s + 0.951, P(gone[0], gone[1], gone[2], 0, 0, 0)],
      [s + 1.41, P(off[0], off[1], off[2], 0, 0, 0)],
      [s + 1.42, P(...off)],
      [s + 1.85, P(...out(6))],
      [s + 2.05, P()],
    );
    events.push(
      { t: s + 0.42, sfx: "click" },
      { t: s + 0.55, sfx: "magOut" },
      { t: s + 0.95, dropMag: true },
      { t: s + 2.02, sfx: "magIn" },
    );
  }

  const t0 = s + 2.3;
  const slide: Key[] = [];
  const parts: Timeline["parts"] = { mag };
  let rh: Key[] | undefined;
  let end = t0 + 1.05;
  let lastLabel = "Передёргиваем затвор";

  switch (v) {
    case "pistol": {
      const top = add(H, [0.5, 1.8, -1.6]);
      lh.push([t0 + 0.25, top], [t0 + 0.42, top], [t0 + 0.55, add(top, [-2.2, 0, 0])], [t0 + 0.75, add(top, [-3, 0.5, -1])], [end, S]);
      slide.push([0, P(-3.2)], [t0 + 0.42, P(-3.2)], [t0 + 0.55, P(-4.6)], [t0 + 0.64, P()]);
      events.push({ t: t0 + 0.5, sfx: "rack" }, { t: t0 + 0.62, sfx: "slam" });
      lastLabel = "Снимаем с затворной задержки";
      break;
    }
    case "m4": {
      const release: V3 = [3, 3.2, -2.0];
      end = t0 + 0.85;
      lh.push([t0 + 0.2, add(release, [0, -0.5, -2])], [t0 + 0.32, release], [t0 + 0.45, add(release, [0, 0, -1.6])], [end, S]);
      events.push({ t: t0 + 0.32, sfx: "slam" });
      lastLabel = "Хлопок по затворной задержке";
      break;
    }
    case "hk": {
      end = t0 + 0.9;
      const locked = add(H, [-4.6, 0.9, 0]);
      slide.push([0, P()], [0.22, P()], [0.45, P(-4.6, 0.9)], [t0 + 0.3, P(-4.6, 0.9)], [t0 + 0.38, P()]);
      lh.push([t0 + 0.14, add(locked, [0, 3.2, 0.6])], [t0 + 0.31, add(locked, [0, -0.2, 0])], [t0 + 0.5, add(locked, [1, 2, -1])], [end, S]);
      events.push({ t: t0 + 0.31, sfx: "slap" }, { t: t0 + 0.38, sfx: "slam" });
      lastLabel = "Тот самый HK-шлепок!";
      break;
    }
    case "sniper": {
      const knob = H;
      const lift = -1.2;
      const pivotB = def.pivots?.bolt ?? [0, 0, 0];
      const up: V3 = [
        knob[0],
        pivotB[1] + (knob[1] - pivotB[1]) * Math.cos(lift) - knob[2] * Math.sin(lift),
        (knob[1] - pivotB[1]) * Math.sin(lift) + knob[2] * Math.cos(lift),
      ];
      end = t0 + 1.3;
      lh.push([t0 + 0.4, S], [end, S]);
      rh = [
        [0, G],
        [t0, G],
        [t0 + 0.25, knob],
        [t0 + 0.42, up],
        [t0 + 0.62, add(up, [-5, 0, 0])],
        [t0 + 0.82, up],
        [t0 + 0.98, knob],
        [end, G],
      ];
      parts.bolt = [
        [0, P()],
        [t0 + 0.25, P()],
        [t0 + 0.42, P(0, 0, 0, lift)],
        [t0 + 0.62, P(-5, 0, 0, lift)],
        [t0 + 0.82, P(0, 0, 0, lift)],
        [t0 + 0.98, P()],
      ];
      events.push(
        { t: t0 + 0.36, sfx: "boltUp" },
        { t: t0 + 0.55, sfx: "boltBack" },
        { t: t0 + 0.76, sfx: "boltFwd" },
        { t: t0 + 0.93, sfx: "boltDown" },
      );
      lastLabel = "Досылаем патрон затвором";
      break;
    }
    default: {
      lh.push([t0 + 0.2, H], [t0 + 0.42, add(H, [-4.5, 0, 0])], [t0 + 0.55, add(H, [-1, 0.6, 0.4])], [end, S]);
      slide.push([0, P()], [t0 + 0.2, P()], [t0 + 0.42, P(-4.5)], [t0 + 0.52, P()]);
      events.push({ t: t0 + 0.36, sfx: "rack" }, { t: t0 + 0.52, sfx: "slam" });
    }
  }
  if (slide.length) parts.slide = slide;

  const labels: [number, string][] =
    v === "hk"
      ? [
          [0, "Отводим затвор на задержку"],
          [s + 0.3, "Отсоединяем магазин"],
          [s + 1.0, "Вставляем новый магазин"],
          [t0, lastLabel],
        ]
      : v === "ak"
        ? [
            [0, "Отстёгиваем: качнуть вперёд"],
            [1.0, "Достаём новый из подсумка"],
            [1.6, "Зацеп вперёд → щелчок назад"],
            [t0, lastLabel],
          ]
        : [
            [0, v === "drum" ? "Отсоединяем барабан" : "Отсоединяем магазин"],
            [s + 0.95, "Достаём новый из подсумка"],
            [s + 1.45, v === "drum" ? "Ставим новый барабан" : "Вставляем магазин"],
            [t0, lastLabel],
          ];

  const gunHold = v === "sniper" ? end - 0.3 : t0 + 0.55;
  return {
    duration: end,
    gun: [
      [0, Z6],
      [0.35, tilt],
      [gunHold, v === "sniper" ? tilt.map((n) => n * 0.5) : tilt],
      [end, Z6],
    ],
    lh,
    rh,
    parts,
    events,
    steps: labels,
  };
}

function p90Reload(def: WeaponDef): Timeline {
  const S = def.support;
  const M = def.magGrab!;
  const H = def.handle!;
  const POUCH = pouch(def);
  const off: V3 = [POUCH[0] - M[0], POUCH[1] - M[1], POUCH[2]];
  const tilt = [-0.2, 0.05, 0, 0.42, 0.25, -0.05];
  const end = 3.35;
  return {
    duration: end,
    gun: [
      [0, Z6],
      [0.35, tilt],
      [2.9, tilt],
      [end, Z6],
    ],
    lh: [
      [0, S],
      [0.38, M],
      [0.55, add(M, [0, 2.6, 0])],
      [0.85, add(M, [-5.5, 5.5, 1])],
      [1.2, POUCH],
      [1.5, POUCH],
      [1.9, add(M, [-5.5, 5.5, 1])],
      [2.15, add(M, [0, 2.2, 0])],
      [2.32, add(M, [0, 0.3, 0])],
      [2.55, H],
      [2.75, add(H, [-3.4, 0, 0])],
      [2.88, H],
      [end, S],
    ],
    parts: {
      mag: [
        [0, P()],
        [0.38, P()],
        [0.55, P(0, 0.6, 0, 0, -0.16)],
        [0.85, P(-6, 5, 1, 0, -0.2)],
        [0.851, P(-6, 5, 1, 0, -0.2, 0)],
        [1.5, P(off[0], off[1], off[2], 0, 0, 0)],
        [1.51, P(off[0], off[1], off[2])],
        [1.9, P(-5.5, 5.5, 1, 0, -0.2)],
        [2.15, P(0, 2, 0, 0, -0.14)],
        [2.32, P()],
      ],
      slide: [
        [0, P()],
        [2.55, P()],
        [2.75, P(-3.4)],
        [2.86, P()],
      ],
    },
    events: [
      { t: 0.45, sfx: "click" },
      { t: 0.62, sfx: "magOut" },
      { t: 0.85, dropMag: true },
      { t: 2.3, sfx: "magIn" },
      { t: 2.7, sfx: "rack" },
      { t: 2.86, sfx: "slam" },
    ],
    steps: [
      [0, "Жмём защёлку, поднимаем магазин"],
      [1.0, "Достаём новый (50 патронов)"],
      [1.6, "Кладём сверху до щелчка"],
      [2.4, "Передёргиваем затвор"],
    ],
  };
}

function revolverReload(def: WeaponDef): Timeline {
  const S = def.support;
  const POUCH = pouch(def);
  const swing = P(0, -1.0, 3.4);
  const tilt = [-0.25, 0.05, -0.1, -0.15, 0.35, 0.25];
  const up = [-0.3, 0.05, -0.1, -0.1, 0.35, 1.25];
  const down = [-0.25, 0.12, -0.1, -0.2, 0.35, -0.55];
  const cylOpen: V3 = [0.8, 1.3, 4.6];
  const behind: V3 = [-6.6, 1.55, 3.4];
  const seated: V3 = [-2.3, 1.55, 3.4];
  const end = 3.25;
  return {
    duration: end,
    gun: [
      [0, Z6],
      [0.3, tilt],
      [0.55, up],
      [1.0, up],
      [1.35, down],
      [2.2, down],
      [2.5, tilt],
      [end, Z6],
    ],
    lh: [
      [0, S],
      [0.28, cylOpen],
      [0.9, cylOpen],
      [1.25, POUCH],
      [1.55, add(behind, [-2, -0.5, 0.5])],
      [1.95, add(seated, [-2.2, -0.4, 0.4])],
      [2.15, add(seated, [-2.2, -0.4, 0.4])],
      [2.42, cylOpen],
      [2.62, [0.8, 1.6, 1.8]],
      [end, S],
    ],
    parts: {
      cyl: [
        [0, P()],
        [0.18, P()],
        [0.36, swing],
        [2.42, swing],
        [2.62, P()],
      ],
    },
    props: {
      speedloader: [
        [0, hidden(POUCH)],
        [1.24, hidden(POUCH)],
        [1.25, R(POUCH)],
        [1.55, R(behind)],
        [1.95, R(seated)],
        [2.14, R(seated)],
        [2.15, hidden(seated)],
      ],
    },
    events: [
      { t: 0.24, sfx: "cylOpen" },
      { t: 0.72, casings: { at: [-3.2, 1.6, 3.4], vel: [-2.8, -0.4, 0.4], count: 6, kind: "brass" } },
      { t: 1.95, sfx: "shell", ammo: 6 },
      { t: 2.6, sfx: "cylClose" },
    ],
    steps: [
      [0, "Откидываем барабан"],
      [0.55, "Ствол вверх — гильзы вон"],
      [1.2, "Спидлоадер: 6 патронов разом"],
      [2.3, "Защёлкиваем барабан"],
    ],
  };
}

function shellReload(def: WeaponDef): Timeline {
  const S = def.support;
  const POUCH = pouch(def);
  const port: V3 = [2.2, 0.4, 0.6];
  const n = def.capacity;
  const each = 0.56;
  const tilt = [-0.15, 0.08, 0, -0.55, 0.25, 0.26];
  const lh: Key[] = [[0, S]];
  const shell: Key[] = [[0, hidden(POUCH)]];
  const events: TEvent[] = [];
  for (let i = 0; i < n; i++) {
    const t = 0.3 + i * each;
    const approach = add(port, [-1.5, -3.2, 1]);
    const push = add(port, [2.2, 1.0, 0]);
    lh.push([t + 0.14, POUCH], [t + 0.34, approach], [t + 0.47, add(push, [-1.6, -1.2, 0.4])], [t + 0.54, approach]);
    shell.push(
      [t + 0.13, hidden(POUCH)],
      [t + 0.14, R(POUCH)],
      [t + 0.34, R(add(approach, [1.2, 1.2, 0]))],
      [t + 0.47, R(push)],
      [t + 0.471, hidden(push)],
    );
    events.push({ t: t + 0.45, sfx: "shell", ammo: 1 });
  }
  const tp = 0.3 + n * each + 0.1;
  const end = tp + 1.0;
  lh.push([tp + 0.15, S], [tp + 0.35, add(S, [-5, 0, 0])], [tp + 0.55, S], [end, S]);
  events.push({ t: tp + 0.28, sfx: "pumpBack" }, { t: tp + 0.52, sfx: "pumpFwd" });
  return {
    duration: end,
    gun: [
      [0, Z6],
      [0.35, tilt],
      [tp, tilt],
      [tp + 0.25, [0, 0.05, 0, 0, 0, 0.08]],
      [end, Z6],
    ],
    lh,
    parts: {
      pump: [
        [0, P()],
        [tp + 0.15, P()],
        [tp + 0.35, P(-5)],
        [tp + 0.55, P()],
      ],
    },
    props: { shell1: shell },
    events,
    steps: [
      [0, "Переворачиваем окном вниз"],
      [0.4, "Патроны в магазин — по одному"],
      [tp, "Рывок цевья: чик-чак!"],
    ],
  };
}

function breakReload(def: WeaponDef): Timeline {
  const S = def.support;
  const POUCH = pouch(def);
  const open = -0.75;
  const pivot = def.pivots?.barrels ?? [0, 0, 0];
  const forend: V3 = [9.5, 0.8, -1.4];
  const forendOpen = rotateAround(forend, pivot, open);
  const breech = rotateAround([5, 3.4, 0], pivot, open);
  const axis: V3 = [Math.cos(open), Math.sin(open), 0];
  const start = add(breech, [-axis[0] * 5, -axis[1] * 5, 0]);
  const seat = add(breech, [axis[0] * 1.8, axis[1] * 1.8, 0]);
  const z = (p: V3, dz: number) => add(p, [0, 0, dz]);
  const tilt = [-0.25, 0.08, -0.05, -0.2, 0.22, 0.14];
  const end = 3.3;
  const shellKeys = (dz: number): Key[] => [
    [0, hidden(POUCH)],
    [1.04, hidden(POUCH)],
    [1.05, R(z(POUCH, dz), 1, open)],
    [1.5, R(z(start, dz), 1, open)],
    [1.8, R(z(seat, dz), 1, open)],
    [1.801, hidden(seat)],
  ];
  return {
    duration: end,
    gun: [
      [0, Z6],
      [0.3, tilt],
      [2.6, tilt],
      [end, Z6],
    ],
    lh: [
      [0, S],
      [0.28, forend],
      [0.55, forendOpen],
      [0.75, forendOpen],
      [1.05, POUCH],
      [1.5, add(start, [-1.4, 0.8, 1.2])],
      [1.8, add(seat, [-2.4, 1.6, 1.2])],
      [2.2, forendOpen],
      [2.5, forend],
      [end, S],
    ],
    parts: {
      barrels: [
        [0, P()],
        [0.28, P()],
        [0.55, P(0, 0, 0, 0, open)],
        [2.2, P(0, 0, 0, 0, open)],
        [2.5, P()],
      ],
    },
    props: { shell1: shellKeys(0.9), shell2: shellKeys(-0.9) },
    events: [
      { t: 0.42, sfx: "hinge" },
      { t: 0.62, casings: { at: [breech[0] - 1, breech[1], 0], vel: [-3.6, 3.2, 0.6], count: 2, kind: "shell" } },
      { t: 1.78, sfx: "shell", ammo: 2 },
      { t: 2.48, sfx: "snap" },
    ],
    steps: [
      [0, "Переламываем стволы"],
      [0.6, "Эжектор выбрасывает гильзы"],
      [1.05, "Два патрона в патронники"],
      [2.2, "Щёлк! Стволы закрыты"],
    ],
  };
}

function boltKnobUp(def: WeaponDef, lift: number): V3 {
  const knob = def.handle!;
  const pivot = def.pivots?.bolt ?? [0, 0, 0];
  const y = knob[1] - pivot[1];
  return [knob[0], pivot[1] + y * Math.cos(lift) - knob[2] * Math.sin(lift), y * Math.sin(lift) + knob[2] * Math.cos(lift)];
}

function clipReload(def: WeaponDef): Timeline {
  const S = def.support;
  const G = def.grip;
  const K = def.handle!;
  const POUCH = pouch(def);
  const lift = -1.5;
  const up = boltKnobUp(def, lift);
  const back = add(up, [-4, 0, 0]);
  const above: V3 = [0.6, 6.2, 0];
  const lowered: V3 = [0.6, 2.2, 0];
  const tilt = [-0.2, 0.05, 0, 0.3, 0.22, 0.12];
  const end = 3.4;
  return {
    duration: end,
    gun: [
      [0, Z6],
      [0.35, tilt],
      [2.75, tilt],
      [end, Z6],
    ],
    rh: [
      [0, G],
      [0.3, K],
      [0.52, up],
      [0.75, back],
      [0.95, add(back, [-1, 1, 1])],
      [2.15, back],
      [2.4, up],
      [2.62, K],
      [2.95, G],
      [end, G],
    ],
    lh: [
      [0, S],
      [0.8, S],
      [1.08, POUCH],
      [1.42, add(above, [-0.5, 5.6, -0.6])],
      [1.55, add(above, [0, 5.8, -0.6])],
      [1.8, add(lowered, [0, 4.4, -0.6])],
      [1.98, add(above, [2, 5.5, -1.5])],
      [2.5, S],
      [end, S],
    ],
    parts: {
      bolt: [
        [0, P()],
        [0.3, P()],
        [0.52, P(0, 0, 0, lift)],
        [0.75, P(-4, 0, 0, lift)],
        [2.15, P(-4, 0, 0, lift)],
        [2.4, P(0, 0, 0, lift)],
        [2.62, P()],
      ],
    },
    props: {
      clip: [
        [0, hidden(POUCH)],
        [1.07, hidden(POUCH)],
        [1.08, R(POUCH)],
        [1.42, R(above)],
        [1.82, R(above)],
        [2.0, R(add(above, [3, 4, 2]), 1, -1.2)],
        [2.01, hidden(above)],
      ],
      rounds: [
        [0, hidden(POUCH)],
        [1.07, hidden(POUCH)],
        [1.08, R(POUCH)],
        [1.42, R(above)],
        [1.55, R(above)],
        [1.8, R(lowered)],
        [1.81, hidden(lowered)],
      ],
    },
    events: [
      { t: 0.45, sfx: "boltUp" },
      { t: 0.66, sfx: "boltBack" },
      { t: 0.72, casings: { at: [1, 5.2, 1.5], vel: [-1.2, 3.4, 2.4], count: 1, kind: "brass" } },
      { t: 1.45, sfx: "click" },
      { t: 1.72, sfx: "magIn", ammo: 5 },
      { t: 1.98, sfx: "click" },
      { t: 2.3, sfx: "boltFwd" },
      { t: 2.56, sfx: "boltDown" },
    ],
    steps: [
      [0, "Открываем затвор"],
      [1.0, "Вставляем обойму в ствольную коробку"],
      [1.55, "Вдавливаем 5 патронов"],
      [2.05, "Закрываем затвор"],
    ],
  };
}

function beltReload(def: WeaponDef): Timeline {
  const S = def.support;
  const M = def.magGrab!;
  const H = def.handle!;
  const POUCH = pouch(def);
  const off: V3 = [POUCH[0] - M[0], POUCH[1] - M[1], POUCH[2]];
  const tilt = [-0.2, 0.1, 0, 0.18, 0.28, 0.1];
  const coverUp = -1.15;
  const rear: V3 = [-1.6, 7.6, 0];
  const lifted = rotateAround(rear, def.pivots?.cover ?? [0, 0, 0], coverUp);
  const end = 4.4;
  return {
    duration: end,
    gun: [
      [0, Z6],
      [0.35, tilt],
      [3.9, tilt],
      [end, Z6],
    ],
    lh: [
      [0, S],
      [0.3, rear],
      [0.56, lifted],
      [0.95, M],
      [1.28, add(M, [0, -7, 0])],
      [1.62, POUCH],
      [1.9, add(M, [0, -7, 0])],
      [2.25, M],
      [2.48, [3, 0.8, 3.2]],
      [2.8, [2.2, 6.6, 3.2]],
      [3.02, lifted],
      [3.22, rear],
      [3.48, H],
      [3.68, add(H, [-4.2, 0, 0])],
      [3.82, H],
      [end, S],
    ],
    parts: {
      cover: [
        [0, P()],
        [0.3, P()],
        [0.56, P(0, 0, 0, 0, coverUp)],
        [3.02, P(0, 0, 0, 0, coverUp)],
        [3.22, P()],
      ],
      belt: [
        [0, P()],
        [0.55, P()],
        [0.551, P(0, 0, 0, 0, 0, 0)],
        [2.48, P(0, -5, 0, 0, 0, 0)],
        [2.49, P(0, -5)],
        [2.8, P()],
      ],
      mag: [
        [0, P()],
        [0.95, P()],
        [1.28, P(0, -7)],
        [1.42, P(-2, -12, 1)],
        [1.421, P(-2, -12, 1, 0, 0, 0)],
        [1.62, P(off[0], off[1], off[2], 0, 0, 0)],
        [1.63, P(off[0], off[1], off[2])],
        [1.9, P(0, -7)],
        [2.25, P()],
      ],
      slide: [
        [0, P()],
        [3.48, P()],
        [3.68, P(-4.2)],
        [3.8, P()],
      ],
    },
    events: [
      { t: 0.45, sfx: "cover" },
      { t: 1.15, sfx: "magOut" },
      { t: 1.42, dropMag: true },
      { t: 2.22, sfx: "magIn" },
      { t: 2.75, sfx: "click" },
      { t: 3.18, sfx: "coverClose", ammo: 200 },
      { t: 3.66, sfx: "rack" },
      { t: 3.8, sfx: "slam" },
    ],
    steps: [
      [0, "Открываем крышку приёмника"],
      [0.95, "Меняем короб на 200 патронов"],
      [2.4, "Укладываем ленту"],
      [3.0, "Крышка + взвод затвора"],
    ],
  };
}

function minigunReload(def: WeaponDef): Timeline {
  const S = def.support;
  const M = def.magGrab!;
  const POUCH = pouch(def);
  const off: V3 = [POUCH[0] - M[0], POUCH[1] - M[1], POUCH[2]];
  const tilt = [-0.1, 0.42, 0, -0.1, 0.18, 0.18];
  const end = 4.2;
  return {
    duration: end,
    gun: [
      [0, Z6],
      [0.4, tilt],
      [3.2, tilt],
      [end, Z6],
    ],
    lh: [
      [0, S],
      [0.45, M],
      [0.62, M],
      [1.0, add(M, [0, -5, 0])],
      [1.62, POUCH],
      [1.9, POUCH],
      [2.4, add(M, [0, -5, 0])],
      [2.7, M],
      [2.85, [-4, -2, 3]],
      [3.2, S],
    ],
    parts: {
      mag: [
        [0, P()],
        [0.62, P()],
        [1.0, P(0, -5)],
        [1.18, P(-2, -10, 1)],
        [1.181, P(-2, -10, 1, 0, 0, 0)],
        [1.9, P(off[0], off[1], off[2], 0, 0, 0)],
        [1.91, P(off[0], off[1], off[2])],
        [2.4, P(0, -5)],
        [2.7, P()],
      ],
      barrels: [
        [0, P()],
        [3.0, P()],
        [end, P(0, 0, 0, Math.PI * 10)],
      ],
    },
    events: [
      { t: 0.55, sfx: "click" },
      { t: 0.85, sfx: "magOut" },
      { t: 1.18, dropMag: true },
      { t: 2.66, sfx: "magIn", ammo: 4000 },
      { t: 2.95, sfx: "click" },
      { t: 3.05, sfx: "spin" },
    ],
    steps: [
      [0, "Останавливаем стволы"],
      [0.6, "Отцепляем пустой короб"],
      [1.7, "Новый короб: 4000 патронов"],
      [3.0, "Раскрутка стволов!"],
    ],
  };
}

function rocketReload(def: WeaponDef): Timeline {
  const S = def.support;
  const M = def.magGrab!;
  const POUCH: V3 = [-7, -12, 3];
  const off: V3 = [POUCH[0] - M[0], POUCH[1] - M[1], POUCH[2]];
  const lowered = [-0.55, -1.15, -0.1, 0, 0.1, 0.55];
  const end = 3.2;
  return {
    duration: end,
    gun: [
      [0, Z6],
      [0.45, lowered],
      [2.45, lowered],
      [end, Z6],
    ],
    lh: [
      [0, S],
      [0.5, POUCH],
      [0.9, POUCH],
      [1.42, add(M, [10, 0.6, 2])],
      [1.75, add(M, [8, 0, 0])],
      [2.15, M],
      [2.32, [0, 1.2, -1.6]],
      [2.5, [-1.6, 2.2, -1.6]],
      [end, S],
    ],
    parts: {
      rocket: [
        [0, P(off[0], off[1], off[2], 0, 0, 0)],
        [0.89, P(off[0], off[1], off[2], 0, 0, 0)],
        [0.9, P(off[0], off[1], off[2])],
        [1.42, P(10, 0.6, 2)],
        [1.75, P(8)],
        [2.15, P()],
      ],
      hammer: [
        [0, P()],
        [2.35, P()],
        [2.5, P(-0.6, 0.2, 0, 0, 0.7)],
        [end, P()],
      ],
    },
    events: [
      { t: 0.92, sfx: "click" },
      { t: 2.0, sfx: "rocketIn", ammo: 1 },
      { t: 2.48, sfx: "slam" },
    ],
    steps: [
      [0, "Опускаем трубу"],
      [0.55, "Достаём гранату ПГ-7В"],
      [1.4, "Вставляем с дульной части"],
      [2.25, "Взводим курок"],
    ],
  };
}

export function buildReload(def: WeaponDef): Timeline {
  switch (def.reload) {
    case "p90":
      return p90Reload(def);
    case "revolver":
      return revolverReload(def);
    case "shells":
      return shellReload(def);
    case "break":
      return breakReload(def);
    case "clip":
      return clipReload(def);
    case "belt":
      return beltReload(def);
    case "minigun":
      return minigunReload(def);
    case "rocket":
      return rocketReload(def);
    default:
      return magReload(def, def.reload);
  }
}

/** Manual action cycled between shots (pump or bolt). */
export function buildCycle(def: WeaponDef): Timeline | null {
  if (def.fire.mode === "pump") {
    const S = def.support;
    return {
      duration: 0.62,
      gun: [
        [0, Z6],
        [0.24, [-0.05, 0, 0, 0, 0, 0.1]],
        [0.62, Z6],
      ],
      lh: [
        [0, S],
        [0.08, S],
        [0.26, add(S, [-5, 0, 0])],
        [0.48, S],
      ],
      parts: {
        pump: [
          [0, P()],
          [0.08, P()],
          [0.26, P(-5)],
          [0.48, P()],
        ],
      },
      events: [
        { t: 0.2, sfx: "pumpBack" },
        { t: 0.24, casings: { at: def.eject, vel: [-1.6, 3.2, 3], count: 1, kind: "shell" } },
        { t: 0.42, sfx: "pumpFwd" },
      ],
      steps: [[0, "Рывок цевья"]],
    };
  }
  if (def.fire.mode === "bolt") {
    const G = def.grip;
    const K = def.handle!;
    const lift = def.id === "mosin" ? -1.5 : -1.2;
    const up = boltKnobUp(def, lift);
    const travel = def.id === "mosin" ? -4 : -5;
    return {
      duration: 1.2,
      gun: [
        [0, Z6],
        [0.35, [-0.1, 0, 0, 0.2, 0.1, 0.06]],
        [0.8, [-0.1, 0, 0, 0.2, 0.1, 0.06]],
        [1.2, Z6],
      ],
      rh: [
        [0, G],
        [0.22, K],
        [0.37, up],
        [0.57, add(up, [travel, 0, 0])],
        [0.77, up],
        [0.92, K],
        [1.2, G],
      ],
      parts: {
        bolt: [
          [0, P()],
          [0.22, P()],
          [0.37, P(0, 0, 0, lift)],
          [0.57, P(travel, 0, 0, lift)],
          [0.77, P(0, 0, 0, lift)],
          [0.92, P()],
        ],
      },
      events: [
        { t: 0.3, sfx: "boltUp" },
        { t: 0.5, sfx: "boltBack" },
        { t: 0.55, casings: { at: def.eject, vel: [-1.4, 3, 3], count: 1, kind: "brass" } },
        { t: 0.7, sfx: "boltFwd" },
        { t: 0.88, sfx: "boltDown" },
      ],
      steps: [[0, "Передёргиваем болт"]],
    };
  }
  return null;
}
