import { useMemo } from 'react';

/** Small seeded generator so the forest is the same on every render and every machine. */
function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One spruce: a tapering stack of tiers, each wider than the one above, on a short trunk. */
function spruce(x: number, base: number, h: number, w: number, tiers: number): string {
  const top = base - h;
  const right: [number, number][] = [[x, top]];
  let lastY = top;
  for (let t = 1; t <= tiers; t++) {
    const y = top + h * 0.93 * (t / tiers);
    const half = (w / 2) * (0.35 + (0.65 * t) / tiers);
    right.push([x + half, y]);
    if (t < tiers) right.push([x + half * 0.42, y - h * 0.012]);
    lastY = y;
  }
  right.push([x + w * 0.06, lastY], [x + w * 0.06, base]);
  const left = right
    .slice(1)
    .map(([px, py]): [number, number] => [2 * x - px, py])
    .reverse();
  return `M${[...right, ...left].map(([px, py]) => `${px.toFixed(1)} ${py.toFixed(1)}`).join('L')}Z`;
}

interface Layer {
  seed: number;
  count: number;
  height: [number, number];
  width: [number, number];
  base: number;
}

const LAYERS: Layer[] = [
  { seed: 11, count: 26, height: [44, 74], width: [16, 24], base: 196 },
  { seed: 23, count: 18, height: [72, 112], width: [22, 34], base: 208 },
  { seed: 37, count: 12, height: [112, 168], width: [32, 50], base: 224 },
];

const TONES = {
  // on a light panel: soft greens, nearer trees a little deeper
  light: [
    { fill: '#5eaa8d', opacity: 0.14 },
    { fill: '#2f9275', opacity: 0.13 },
    { fill: '#175f4d', opacity: 0.12 },
  ],
  // on the dark intro: far trees fade into mist, near trees are almost black-green
  dark: [
    { fill: '#93c9b2', opacity: 0.1 },
    { fill: '#2f7d62', opacity: 0.35 },
    { fill: '#04150f', opacity: 0.75 },
  ],
};

/**
 * A Nordic spruce forest in three misty layers. Decorative only. Fills the box it is placed in and sticks to its
 * bottom edge, so it can sit behind a panel or under a full-screen intro.
 */
export function NordicForest({ className, tone = 'light' }: { className?: string; tone?: keyof typeof TONES }) {
  const paths = useMemo(
    () =>
      LAYERS.map((l) => {
        const r = rng(l.seed);
        const d: string[] = [];
        for (let i = 0; i < l.count; i++) {
          const x = -20 + r() * 640;
          const h = l.height[0] + r() * (l.height[1] - l.height[0]);
          const w = l.width[0] + r() * (l.width[1] - l.width[0]);
          d.push(spruce(x, l.base + (r() - 0.5) * 6, h, w, 4 + Math.floor(r() * 3)));
        }
        return d.join('');
      }),
    [],
  );
  return (
    <svg className={className} viewBox="0 0 600 224" preserveAspectRatio="xMidYMax slice" aria-hidden focusable="false">
      {paths.map((d, i) => (
        <path key={i} d={d} fill={TONES[tone][i].fill} fillOpacity={TONES[tone][i].opacity} />
      ))}
    </svg>
  );
}
