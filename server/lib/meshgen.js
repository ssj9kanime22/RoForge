/**
 * RoForge procedural 3D model engine.
 *
 * Models are described as a list of Roblox parts, which gives us:
 *  - a live Three.js preview in the browser,
 *  - a Studio-importable .rbxmx (Parts/Models, no upload needed),
 *  - .obj + .mtl and .glb for the mesh pipeline.
 *
 * `proceduralModel()` is a real deterministic generator (template synthesis),
 * `validateModel()` guards AI-produced part lists before they are used.
 */

let counter = 0;
const nextId = () => `p${++counter}`;

export const SHAPES = ['Block', 'Cylinder', 'Sphere', 'Wedge'];
export const MATERIALS = [
  'SmoothPlastic',
  'Plastic',
  'Neon',
  'Metal',
  'Wood',
  'Glass',
  'Concrete',
  'ForceField',
];

const ROBLOX_SHAPE = { Block: 1, Cylinder: 2, Sphere: 0, Wedge: 3 };
const ROBLOX_MATERIAL = {
  Plastic: 256,
  SmoothPlastic: 272,
  Neon: 288,
  Wood: 512,
  Metal: 1088,
  Glass: 1568,
  Concrete: 816,
  ForceField: 1584,
};

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const num = (v, fallback = 0) => (Number.isFinite(Number(v)) ? Number(v) : fallback);
const hex = (c, fallback = '#7c9cff') =>
  typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c) ? c.toLowerCase() : fallback;

function part(name, shape, position, size, color, opts = {}) {
  return {
    id: nextId(),
    name,
    shape: SHAPES.includes(shape) ? shape : 'Block',
    position: position.map((v) => +num(v).toFixed(3)),
    size: size.map((v) => +Math.max(0.05, num(v, 1)).toFixed(3)),
    rotation: (opts.rotation || [0, 0, 0]).map((v) => +num(v).toFixed(2)),
    color: hex(color, '#8ea6ff'),
    material: MATERIALS.includes(opts.material) ? opts.material : 'SmoothPlastic',
    transparency: clamp(num(opts.transparency, 0), 0, 1),
    group: opts.group || 'Body',
  };
}

/* ------------------------------------------------------------------ */
/* Palette / prompt understanding                                      */
/* ------------------------------------------------------------------ */

const COLOR_WORDS = [
  [/neon blue|cyan|glowing blue/i, '#38bdf8'],
  [/\bblue\b/i, '#3b82f6'],
  [/\bred\b|crimson|blood/i, '#ef4444'],
  [/\bgreen\b|lime|emerald/i, '#22c55e'],
  [/\bgold|golden|yellow\b/i, '#f5c542'],
  [/\bpurple|violet|magenta/i, '#a855f7'],
  [/\borange\b/i, '#f97316'],
  [/\bwhite\b|snow/i, '#f1f5f9'],
  [/\bblack\b|dark|obsidian/i, '#1e293b'],
  [/\bsilver|chrome|steel/i, '#cbd5e1'],
  [/\bbrown|wood|leather/i, '#8b5a2b'],
  [/\bpink\b/i, '#f472b6'],
  [/\bturquoise|teal\b/i, '#14b8a6'],
];

function paletteFrom(prompt, fallback = '#8ea6ff') {
  const found = COLOR_WORDS.filter(([re]) => re.test(prompt)).map(([, c]) => c);
  return {
    primary: found[0] || fallback,
    secondary: found[1] || shade(found[0] || fallback, -28),
    accent: found[2] || '#22d3ee',
    glow: /neon|glow|energy|plasma|laser|futuristic/i.test(prompt),
    metallic: /metal|steel|chrome|silver|rifle|gun|blaster/i.test(prompt),
    medieval: /medieval|sword|castle|knight|ancient/i.test(prompt),
  };
}

export function shade(hexColor, amount) {
  const c = hex(hexColor);
  const r = clamp(parseInt(c.slice(1, 3), 16) + amount, 0, 255);
  const g = clamp(parseInt(c.slice(3, 5), 16) + amount, 0, 255);
  const b = clamp(parseInt(c.slice(5, 7), 16) + amount, 0, 255);
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

function materialFor(p, base) {
  if (p.glow && /core|emitter|glow|energy|strip/i.test(base)) return 'Neon';
  if (p.metallic) return 'Metal';
  if (p.medieval && /handle|grip|hilt/i.test(base)) return 'Wood';
  return 'SmoothPlastic';
}

/* ------------------------------------------------------------------ */
/* Builders                                                            */
/* ------------------------------------------------------------------ */

const BUILDERS = {
  pistol(p) {
    const { primary, secondary } = p;
    const m = materialFor(p, 'slide');
    return [
      part('Slide', 'Block', [0, 0.9, 0], [2.4, 0.7, 0.8], primary, { material: m, group: 'Frame' }),
      part('Barrel', 'Cylinder', [1.5, 0.9, 0], [0.9, 0.9, 0.35], secondary, {
        rotation: [0, 0, 90],
        material: 'Metal',
        group: 'Frame',
      }),
      part('Grip', 'Block', [-0.7, 0.1, 0], [0.8, 1.5, 0.7], secondary, {
        rotation: [0, 0, 14],
        material: 'SmoothPlastic',
        group: 'Grip',
      }),
      part('Trigger Guard', 'Block', [-0.1, 0.35, 0], [0.9, 0.18, 0.55], secondary, {
        transparency: 0.1,
        group: 'Frame',
      }),
      part('Sight', 'Block', [1.1, 1.35, 0], [0.2, 0.2, 0.2], '#22d3ee', {
        material: 'Neon',
        group: 'Detail',
      }),
    ];
  },
  rifle(p) {
    const { primary, secondary, accent } = p;
    const m = materialFor(p, 'receiver');
    return [
      part('Receiver', 'Block', [0, 1, 0], [3.2, 0.8, 0.75], primary, { material: m, group: 'Body' }),
      part('Barrel', 'Cylinder', [2.6, 1, 0], [2.2, 0.45, 0.45], secondary, {
        rotation: [0, 0, 90],
        material: 'Metal',
        group: 'Barrel',
      }),
      part('Muzzle', 'Cylinder', [4, 1, 0], [0.5, 0.6, 0.6], '#1f2937', {
        rotation: [0, 0, 90],
        material: 'Metal',
        group: 'Barrel',
      }),
      part('Stock', 'Block', [-2.3, 0.9, 0], [1.6, 0.65, 0.6], secondary, { group: 'Stock' }),
      part('Grip', 'Block', [-0.9, 0.15, 0], [0.6, 1.1, 0.55], '#111827', {
        rotation: [0, 0, 12],
        group: 'Grip',
      }),
      part('Magazine', 'Block', [0.4, 0.1, 0], [0.7, 1.3, 0.5], '#111827', {
        rotation: [0, 0, -8],
        group: 'Magazine',
      }),
      part('Foregrip', 'Block', [1.6, 0.35, 0], [0.5, 0.9, 0.45], '#111827', { group: 'Grip' }),
      part('Scope', 'Cylinder', [0.2, 1.65, 0], [1.6, 0.5, 0.5], '#0f172a', {
        rotation: [0, 0, 90],
        material: 'Metal',
        group: 'Optic',
      }),
      part('Scope Lens', 'Cylinder', [1.05, 1.65, 0], [0.12, 0.5, 0.5], accent, {
        rotation: [0, 0, 90],
        material: 'Neon',
        group: 'Optic',
      }),
    ];
  },
  sniper(p) {
    return BUILDERS
      .rifle(p)
      .map((pt) => ({ ...pt, size: [pt.size[0] * 1.25, pt.size[1], pt.size[2]] }))
      .concat([
        part('Bipod Left', 'Cylinder', [3.2, 0.1, -0.5], [1.1, 0.15, 0.15], '#334155', {
          rotation: [0, 0, 25],
          material: 'Metal',
          group: 'Bipod',
        }),
        part('Bipod Right', 'Cylinder', [3.2, 0.1, 0.5], [1.1, 0.15, 0.15], '#334155', {
          rotation: [0, 0, 25],
          material: 'Metal',
          group: 'Bipod',
        }),
      ]);
  },
  blaster(p) {
    const { primary, secondary, accent } = p;
    return [
      part('Chassis', 'Block', [0, 1, 0], [2.8, 0.9, 0.9], primary, { material: 'Metal', group: 'Body' }),
      part('Energy Core', 'Sphere', [0.2, 1.35, 0], [0.9, 0.9, 0.9], accent, {
        material: 'Neon',
        group: 'Core',
      }),
      part('Emitter', 'Cylinder', [1.9, 1, 0], [1.4, 0.7, 0.7], secondary, {
        rotation: [0, 0, 90],
        material: 'Metal',
        group: 'Barrel',
      }),
      part('Muzzle Glow', 'Cylinder', [2.6, 1, 0], [0.2, 0.8, 0.8], accent, {
        rotation: [0, 0, 90],
        material: 'Neon',
        group: 'Barrel',
      }),
      part('Grip', 'Block', [-0.8, 0.15, 0], [0.6, 1.2, 0.6], '#0f172a', {
        rotation: [0, 0, 12],
        group: 'Grip',
      }),
      part('Coolant Strip', 'Block', [0.2, 0.55, 0.46], [1.6, 0.12, 0.06], accent, {
        material: 'Neon',
        group: 'Detail',
      }),
    ];
  },
  sword(p) {
    const { primary, secondary, accent } = p;
    return [
      part('Blade', 'Block', [0, 3.1, 0], [0.28, 4.2, 1.1], primary, {
        material: p.glow ? 'Neon' : 'Metal',
        group: 'Blade',
      }),
      part('Blade Tip', 'Wedge', [0, 5.4, 0], [0.28, 0.9, 1.1], primary, {
        rotation: [0, 90, 0],
        material: p.glow ? 'Neon' : 'Metal',
        group: 'Blade',
      }),
      part('Fuller', 'Block', [0, 3.1, 0], [0.34, 3.4, 0.22], accent, {
        material: 'Neon',
        group: 'Blade',
      }),
      part('Guard', 'Block', [0, 0.95, 0], [0.7, 0.28, 2.1], secondary, {
        material: 'Metal',
        group: 'Hilt',
      }),
      part('Grip', 'Cylinder', [0, 0.15, 0], [1.5, 0.42, 0.42], '#3b2417', {
        material: 'Wood',
        group: 'Hilt',
      }),
      part('Pommel', 'Sphere', [0, -0.72, 0], [0.6, 0.6, 0.6], secondary, {
        material: 'Metal',
        group: 'Hilt',
      }),
    ];
  },
  knife(p) {
    const { primary, secondary } = p;
    return [
      part('Blade', 'Block', [0, 1.9, 0], [0.18, 2.4, 0.65], primary, { material: 'Metal', group: 'Blade' }),
      part('Tip', 'Wedge', [0, 3.35, 0], [0.18, 0.7, 0.65], primary, {
        rotation: [0, 90, 0],
        material: 'Metal',
        group: 'Blade',
      }),
      part('Guard', 'Block', [0, 0.65, 0], [0.4, 0.18, 1.1], secondary, { material: 'Metal', group: 'Hilt' }),
      part('Handle', 'Cylinder', [0, -0.1, 0], [1.5, 0.4, 0.4], '#1f2937', {
        material: 'SmoothPlastic',
        group: 'Hilt',
      }),
    ];
  },
  dog(p) {
    return quadruped(p, { body: 2.6, legs: 1.5, head: 1.1, ears: 'floppy', tail: 'short' });
  },
  cat(p) {
    return quadruped(p, { body: 2.2, legs: 1.2, head: 1, ears: 'pointy', tail: 'long' });
  },
  fox(p) {
    const parts = quadruped(p, { body: 2.2, legs: 1.2, head: 0.95, ears: 'pointy', tail: 'bushy' });
    return parts;
  },
  dragon(p) {
    const { primary, secondary, accent } = p;
    const parts = quadruped(p, { body: 3.4, legs: 1.8, head: 1.5, ears: 'horns', tail: 'long' });
    return parts.concat([
      part('Wing Left', 'Block', [0, 3.4, -2.2], [2.4, 0.16, 3.6], secondary, {
        rotation: [18, 0, 0],
        group: 'Wings',
      }),
      part('Wing Right', 'Block', [0, 3.4, 2.2], [2.4, 0.16, 3.6], secondary, {
        rotation: [-18, 0, 0],
        group: 'Wings',
      }),
      part('Wing Tip Left', 'Block', [0.9, 3.9, -4.2], [1.6, 0.14, 2], accent, {
        rotation: [26, 0, 0],
        group: 'Wings',
      }),
      part('Wing Tip Right', 'Block', [0.9, 3.9, 4.2], [1.6, 0.14, 2], accent, {
        rotation: [-26, 0, 0],
        group: 'Wings',
      }),
      part('Spine Spike 1', 'Wedge', [-0.6, 3.1, 0], [0.5, 0.7, 0.4], accent, { group: 'Detail' }),
      part('Spine Spike 2', 'Wedge', [-1.4, 2.9, 0], [0.5, 0.6, 0.35], accent, { group: 'Detail' }),
    ]);
  },
  bird(p) {
    const { primary, secondary, accent } = p;
    return [
      part('Body', 'Sphere', [0, 1.6, 0], [1.6, 1.5, 1.4], primary, { group: 'Body' }),
      part('Head', 'Sphere', [0.8, 2.4, 0], [0.9, 0.9, 0.9], primary, { group: 'Head' }),
      part('Beak', 'Wedge', [1.45, 2.35, 0], [0.55, 0.3, 0.35], '#f59e0b', {
        rotation: [0, 90, 0],
        group: 'Head',
      }),
      part('Wing Left', 'Block', [0, 1.7, -1], [1.1, 0.14, 1.6], secondary, {
        rotation: [12, 0, 0],
        group: 'Wings',
      }),
      part('Wing Right', 'Block', [0, 1.7, 1], [1.1, 0.14, 1.6], secondary, {
        rotation: [-12, 0, 0],
        group: 'Wings',
      }),
      part('Tail', 'Block', [-1.1, 1.8, 0], [1.2, 0.12, 0.7], accent, { group: 'Tail' }),
      part('Leg Left', 'Cylinder', [0.1, 0.5, -0.3], [1, 0.12, 0.12], '#f59e0b', { group: 'Legs' }),
      part('Leg Right', 'Cylinder', [0.1, 0.5, 0.3], [1, 0.12, 0.12], '#f59e0b', { group: 'Legs' }),
    ];
  },
  character(p) {
    const { primary, secondary, accent } = p;
    return [
      part('Head', 'Block', [0, 4.1, 0], [1.4, 1.2, 1.4], '#f2c9a0', { group: 'Head' }),
      part('Torso', 'Block', [0, 2.6, 0], [2, 1.9, 1], primary, { group: 'Torso' }),
      part('Left Arm', 'Block', [1.4, 2.6, 0], [0.9, 1.9, 0.9], '#f2c9a0', { group: 'Arms' }),
      part('Right Arm', 'Block', [-1.4, 2.6, 0], [0.9, 1.9, 0.9], '#f2c9a0', { group: 'Arms' }),
      part('Left Leg', 'Block', [0.55, 0.9, 0], [0.85, 1.9, 0.85], secondary, { group: 'Legs' }),
      part('Right Leg', 'Block', [-0.55, 0.9, 0], [0.85, 1.9, 0.85], secondary, { group: 'Legs' }),
      part('Visor', 'Block', [0, 4.25, 0.72], [1.1, 0.3, 0.06], accent, {
        material: 'Neon',
        group: 'Head',
      }),
    ];
  },
  zombie(p) {
    const parts = BUILDERS.character(p);
    return parts.map((pt) =>
      pt.name === 'Head'
        ? { ...pt, color: '#7f9c6b' }
        : pt.name.includes('Arm')
          ? { ...pt, color: '#6f8a5e' }
          : pt,
    );
  },
  house(p) {
    const { primary, secondary, accent } = p;
    return [
      part('Foundation', 'Block', [0, 0.25, 0], [14, 0.5, 12], '#94a3b8', { material: 'Concrete', group: 'Base' }),
      part('Walls', 'Block', [0, 4, 0], [13, 7, 11], primary, { group: 'Walls' }),
      part('Roof Left', 'Wedge', [0, 9.2, -3.2], [13, 3, 6.6], secondary, {
        rotation: [0, 0, 0],
        group: 'Roof',
      }),
      part('Roof Right', 'Wedge', [0, 9.2, 3.2], [13, 3, 6.6], secondary, {
        rotation: [180, 0, 0],
        group: 'Roof',
      }),
      part('Door', 'Block', [0, 2.6, 5.6], [2.4, 4.6, 0.3], '#4b2f1c', { material: 'Wood', group: 'Details' }),
      part('Window Left', 'Block', [-3.6, 4.6, 5.6], [2.6, 2.2, 0.2], accent, {
        material: 'Glass',
        transparency: 0.4,
        group: 'Details',
      }),
      part('Window Right', 'Block', [3.6, 4.6, 5.6], [2.6, 2.2, 0.2], accent, {
        material: 'Glass',
        transparency: 0.4,
        group: 'Details',
      }),
      part('Chimney', 'Block', [4, 11, -2], [1.6, 4, 1.6], '#7c3f2d', { material: 'Concrete', group: 'Roof' }),
    ];
  },
  castle(p) {
    const { primary, secondary, accent } = p;
    const parts = [
      part('Courtyard', 'Block', [0, 0.3, 0], [40, 0.6, 40], '#8b8f9a', { material: 'Concrete', group: 'Base' }),
      part('Wall North', 'Block', [0, 4, -18], [40, 7, 2.4], primary, { material: 'Concrete', group: 'Walls' }),
      part('Wall South', 'Block', [0, 4, 18], [40, 7, 2.4], primary, { material: 'Concrete', group: 'Walls' }),
      part('Wall East', 'Block', [18, 4, 0], [2.4, 7, 34], primary, { material: 'Concrete', group: 'Walls' }),
      part('Wall West', 'Block', [-18, 4, 0], [2.4, 7, 34], primary, { material: 'Concrete', group: 'Walls' }),
      part('Keep', 'Block', [0, 9, 0], [16, 17, 16], secondary, { material: 'Concrete', group: 'Keep' }),
      part('Gate', 'Block', [0, 3.2, 18], [8, 6.4, 0.6], '#3f2a16', { material: 'Wood', group: 'Gate' }),
    ];
    [
      [-18, -18],
      [18, -18],
      [-18, 18],
      [18, 18],
    ].forEach(([x, z], i) => {
      parts.push(
        part(`Tower ${i + 1}`, 'Cylinder', [x, 8, z], [16, 8, 8], primary, {
          material: 'Concrete',
          group: 'Towers',
        }),
        part(`Tower Roof ${i + 1}`, 'Cylinder', [x, 17.5, z], [5, 8.4, 8.4], accent, {
          material: 'Metal',
          group: 'Towers',
        }),
      );
    });
    return parts;
  },
  tree(p) {
    const { primary, accent } = p;
    return [
      part('Trunk', 'Cylinder', [0, 3, 0], [6, 1.6, 1.6], '#6b4423', { material: 'Wood', group: 'Trunk' }),
      part('Foliage Lower', 'Sphere', [0, 6.6, 0], [7, 6, 7], primary, { group: 'Foliage' }),
      part('Foliage Upper', 'Sphere', [0, 9.4, 0], [5, 4.6, 5], accent, { group: 'Foliage' }),
      part('Branch Left', 'Block', [-1.8, 4.8, 0], [3, 0.6, 0.6], '#6b4423', {
        rotation: [0, 0, 22],
        material: 'Wood',
        group: 'Trunk',
      }),
    ];
  },
  rock(p) {
    const { primary, secondary } = p;
    return [
      part('Rock Base', 'Sphere', [0, 1.2, 0], [6, 3.2, 5], primary, { material: 'Concrete', group: 'Rock' }),
      part('Rock Top', 'Sphere', [1.2, 2.6, 0.6], [3.4, 2.6, 3], secondary, { material: 'Concrete', group: 'Rock' }),
      part('Rock Chip', 'Wedge', [-2.2, 0.6, -1.2], [1.8, 1.2, 1.6], secondary, {
        material: 'Concrete',
        group: 'Rock',
      }),
    ];
  },
  car(p) {
    const { primary, secondary, accent } = p;
    return [
      part('Chassis', 'Block', [0, 1.5, 0], [9, 1.2, 4.4], primary, { material: 'Metal', group: 'Body' }),
      part('Cabin', 'Block', [-0.4, 2.7, 0], [4.4, 1.4, 3.9], secondary, {
        material: 'Glass',
        transparency: 0.35,
        group: 'Body',
      }),
      part('Hood', 'Block', [3.4, 2.1, 0], [2.6, 0.5, 4.2], primary, { material: 'Metal', group: 'Body' }),
      part('Headlight Left', 'Block', [4.6, 1.7, -1.4], [0.2, 0.5, 0.9], accent, {
        material: 'Neon',
        group: 'Lights',
      }),
      part('Headlight Right', 'Block', [4.6, 1.7, 1.4], [0.2, 0.5, 0.9], accent, {
        material: 'Neon',
        group: 'Lights',
      }),
      ...[
        [3, -2.1],
        [3, 2.1],
        [-3, -2.1],
        [-3, 2.1],
      ].map(([x, z], i) =>
        part(`Wheel ${i + 1}`, 'Cylinder', [x, 0.9, z], [1.6, 1.8, 1.8], '#111827', {
          rotation: [90, 0, 0],
          material: 'SmoothPlastic',
          group: 'Wheels',
        }),
      ),
    ];
  },
  map(p) {
    const { primary, secondary, accent } = p;
    const parts = [
      part('Baseplate', 'Block', [0, -0.5, 0], [140, 1, 140], '#2f6b3a', { material: 'Concrete', group: 'Terrain' }),
      part('Spawn Pad', 'Cylinder', [0, 0.2, 0], [16, 0.6, 16], accent, { material: 'Neon', group: 'Gameplay' }),
      part('Shop Building', 'Block', [26, 4, 0], [16, 8, 14], primary, { group: 'Buildings' }),
      part('Shop Roof', 'Block', [26, 8.6, 0], [18, 0.8, 16], secondary, { group: 'Buildings' }),
      part('Upgrade Pad', 'Cylinder', [-24, 0.2, 8], [10, 0.6, 10], primary, {
        material: 'Neon',
        group: 'Gameplay',
      }),
      part('Path', 'Block', [0, 0.05, 22], [70, 0.2, 8], '#8b8f9a', { material: 'Concrete', group: 'Terrain' }),
      part('Hill A', 'Sphere', [-40, 2, -34], [36, 12, 36], secondary, { material: 'Concrete', group: 'Terrain' }),
      part('Hill B', 'Sphere', [42, 2, 38], [30, 10, 30], secondary, { material: 'Concrete', group: 'Terrain' }),
    ];
    for (let i = 0; i < 5; i += 1) {
      parts.push(
        part(`Tree ${i + 1} Trunk`, 'Cylinder', [-30 + i * 12, 3, 44], [6, 1.4, 1.4], '#6b4423', {
          material: 'Wood',
          group: 'Foliage',
        }),
        part(`Tree ${i + 1} Top`, 'Sphere', [-30 + i * 12, 7, 44], [6, 6, 6], '#2f7d4f', {
          group: 'Foliage',
        }),
      );
    }
    return parts;
  },
  furniture(p) {
    const { primary, secondary } = p;
    return [
      part('Seat', 'Block', [0, 1.6, 0], [4, 0.5, 4], primary, { material: 'Wood', group: 'Body' }),
      part('Backrest', 'Block', [-1.8, 2.8, 0], [0.5, 2.4, 4], primary, { material: 'Wood', group: 'Body' }),
      ...[
        [1.6, 1.6],
        [1.6, -1.6],
        [-1.6, 1.6],
        [-1.6, -1.6],
      ].map(([x, z], i) =>
        part(`Leg ${i + 1}`, 'Cylinder', [x, 0.7, z], [1.4, 0.4, 0.4], secondary, {
          material: 'Wood',
          group: 'Legs',
        }),
      ),
    ];
  },
};

function quadruped(p, opts) {
  const { primary, secondary, accent } = p;
  const b = opts.body;
  const l = opts.legs;
  const h = opts.head;
  const parts = [
    part('Body', 'Block', [0, l + b * 0.45, 0], [b * 1.5, b * 0.7, b * 0.75], primary, { group: 'Body' }),
    part('Chest', 'Block', [b * 0.7, l + b * 0.4, 0], [b * 0.5, b * 0.6, b * 0.7], secondary, {
      group: 'Body',
    }),
    part('Head', 'Block', [b * 1.15, l + b * 0.85, 0], [h, h, h * 0.9], primary, { group: 'Head' }),
    part('Snout', 'Block', [b * 1.15 + h * 0.6, l + b * 0.75, 0], [h * 0.5, h * 0.4, h * 0.5], secondary, {
      group: 'Head',
    }),
    part('Eye Left', 'Sphere', [b * 1.15 + h * 0.45, l + b * 0.95, h * 0.3], [0.2, 0.2, 0.2], '#0f172a', {
      group: 'Head',
    }),
    part('Eye Right', 'Sphere', [b * 1.15 + h * 0.45, l + b * 0.95, -h * 0.3], [0.2, 0.2, 0.2], '#0f172a', {
      group: 'Head',
    }),
  ];
  const earShape = opts.ears === 'horns' ? 'Wedge' : 'Block';
  const earSize = opts.ears === 'floppy' ? [0.35, 0.9, 0.55] : [0.4, 0.8, 0.4];
  parts.push(
    part('Ear Left', earShape, [b * 1.1, l + b * 1.2, h * 0.35], earSize, secondary, {
      rotation: [0, 0, opts.ears === 'floppy' ? 28 : 0],
      group: 'Head',
    }),
    part('Ear Right', earShape, [b * 1.1, l + b * 1.2, -h * 0.35], earSize, secondary, {
      rotation: [0, 0, opts.ears === 'floppy' ? 28 : 0],
      group: 'Head',
    }),
  );
  const tailLen = opts.tail === 'long' ? 2.6 : opts.tail === 'bushy' ? 2.2 : 1.2;
  parts.push(
    part('Tail', 'Block', [-b * 1.05, l + b * 0.6, 0], [tailLen, 0.45, 0.45], secondary, {
      rotation: [0, 0, -18],
      group: 'Tail',
    }),
  );
  if (opts.tail === 'bushy') {
    parts.push(
      part('Tail Tip', 'Sphere', [-b * 1.05 - tailLen * 0.55, l + b * 0.9, 0], [1, 1, 1], accent, {
        group: 'Tail',
      }),
    );
  }
  const legOffsets = [
    [b * 0.55, b * 0.28],
    [b * 0.55, -b * 0.28],
    [-b * 0.55, b * 0.28],
    [-b * 0.55, -b * 0.28],
  ];
  legOffsets.forEach(([x, z], i) => {
    parts.push(
      part(`Leg ${i + 1}`, 'Block', [x, l / 2, z], [0.5, l, 0.5], secondary, { group: 'Legs' }),
    );
  });
  return parts;
}

const KEYWORD_BUILDERS = [
  [/\b(sniper|marksman)\b/i, 'sniper'],
  [/\b(assault rifle|rifle|ak47|ak-47|m4|smg|gun|firearm)\b/i, 'rifle'],
  [/\b(pistol|handgun|revolver|glock|deagle)\b/i, 'pistol'],
  [/\b(blaster|sci-?fi (gun|weapon)|plasma|laser (gun|rifle)|raygun)\b/i, 'blaster'],
  [/\b(sword|katana|blade|saber|dagger)\b/i, 'sword'],
  [/\b(knife|karambit|machete)\b/i, 'knife'],
  [/\b(dragon|wyvern)\b/i, 'dragon'],
  [/\b(dog|puppy|wolf|husky)\b/i, 'dog'],
  [/\b(cat|kitten|kitty)\b/i, 'cat'],
  [/\b(fox|fennec)\b/i, 'fox'],
  [/\b(bird|owl|phoenix|parrot|eagle)\b/i, 'bird'],
  [/\b(zombie|undead|walker)\b/i, 'zombie'],
  [/\b(character|npc|avatar|player|humanoid|r6|r15)\b/i, 'character'],
  [/\b(castle|fortress|keep|citadel)\b/i, 'castle'],
  [/\b(house|building|home|cabin|shop building)\b/i, 'house'],
  [/\b(tree|forest|pine)\b/i, 'tree'],
  [/\b(rock|boulder|stone|cliff)\b/i, 'rock'],
  [/\b(car|vehicle|truck|jeep|race)\b/i, 'car'],
  [/\b(map|environment|terrain|world|island|simulator map|obstacle)\b/i, 'map'],
  [/\b(chair|table|furniture|bench|desk)\b/i, 'furniture'],
];

export function detectBuilder(prompt) {
  for (const [re, key] of KEYWORD_BUILDERS) {
    if (re.test(prompt)) return key;
  }
  return 'character';
}

export function buildModel(kind, prompt = '', name) {
  const builder = BUILDERS[kind] ? kind : detectBuilder(prompt);
  const p = paletteFrom(prompt);
  const parts = BUILDERS[builder](p);
  const groups = [...new Set(parts.map((pt) => pt.group))];
  return {
    name: name || titleFrom(prompt, builder),
    builder,
    units: 'studs',
    parts,
    groups,
    meta: {
      engine: 'template',
      palette: p,
      note: 'Procedurally built from RoForge template geometry. Import the .rbxmx for parts, or the .obj/.glb for a mesh pipeline.',
    },
  };
}

function titleFrom(prompt, fallback) {
  const cleaned = String(prompt || '')
    .replace(/[^a-z0-9\s-]/gi, ' ')
    .trim()
    .split(/\s+/)
    .slice(0, 4)
    .join(' ');
  if (!cleaned) return fallback.replace(/^./, (c) => c.toUpperCase());
  return cleaned.replace(/\b\w/g, (c) => c.toUpperCase());
}

/* ------------------------------------------------------------------ */
/* Validation of AI produced part lists                                */
/* ------------------------------------------------------------------ */

export function validateModel(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('Model payload was not an object.');
  const source = Array.isArray(raw.parts) ? raw.parts : [];
  if (!source.length) throw new Error('Model payload contained no parts.');
  const parts = source.slice(0, 120).map((pt, i) => {
    const position = Array.isArray(pt.position) ? pt.position : [0, 0, 0];
    const size = Array.isArray(pt.size) ? pt.size : [1, 1, 1];
    return part(
      String(pt.name || `Part ${i + 1}`).slice(0, 40),
      pt.shape,
      [num(position[0]), num(position[1]), num(position[2])],
      [clamp(num(size[0], 1), 0.05, 200), clamp(num(size[1], 1), 0.05, 200), clamp(num(size[2], 1), 0.05, 200)],
      pt.color,
      {
        material: pt.material,
        transparency: pt.transparency,
        rotation: Array.isArray(pt.rotation) ? pt.rotation : [0, 0, 0],
        group: String(pt.group || 'Body').slice(0, 30),
      },
    );
  });
  return {
    name: String(raw.name || 'AI Model').slice(0, 60),
    builder: 'ai',
    units: 'studs',
    parts,
    groups: [...new Set(parts.map((p) => p.group))],
    meta: { engine: 'ai', note: 'Part list generated by the configured AI model and validated by RoForge.' },
  };
}

/* ------------------------------------------------------------------ */
/* Geometry                                                            */
/* ------------------------------------------------------------------ */

function rotMatrix(deg) {
  const [rx, ry, rz] = deg.map((d) => (d * Math.PI) / 180);
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const cz = Math.cos(rz);
  const sz = Math.sin(rz);
  // Roblox applies X, then Y, then Z.
  return [
    [cy * cz, sx * sy * cz - cx * sz, cx * sy * cz + sx * sz],
    [cy * sz, sx * sy * sz + cx * cz, cx * sy * sz - sx * cz],
    [-sy, sx * cy, cx * cy],
  ];
}

function transform(matrix, v, offset) {
  return [
    matrix[0][0] * v[0] + matrix[0][1] * v[1] + matrix[0][2] * v[2] + offset[0],
    matrix[1][0] * v[0] + matrix[1][1] * v[1] + matrix[1][2] * v[2] + offset[1],
    matrix[2][0] * v[0] + matrix[2][1] * v[1] + matrix[2][2] * v[2] + offset[2],
  ];
}

function boxTris(size) {
  const [x, y, z] = size.map((s) => s / 2);
  const c = [
    [-x, -y, -z],
    [x, -y, -z],
    [x, y, -z],
    [-x, y, -z],
    [-x, -y, z],
    [x, -y, z],
    [x, y, z],
    [-x, y, z],
  ];
  const faces = [
    [0, 1, 2, 3],
    [5, 4, 7, 6],
    [4, 0, 3, 7],
    [1, 5, 6, 2],
    [3, 2, 6, 7],
    [4, 5, 1, 0],
  ];
  const tris = [];
  for (const [a, b, cc, d] of faces) {
    tris.push([c[a], c[b], c[cc]], [c[a], c[cc], c[d]]);
  }
  return tris;
}

function cylinderTris(size, segments = 18) {
  const [height, d1, d2] = size;
  const r1 = d1 / 2;
  const r2 = d2 / 2;
  const h = height / 2;
  const tris = [];
  for (let i = 0; i < segments; i += 1) {
    const a0 = (i / segments) * Math.PI * 2;
    const a1 = ((i + 1) / segments) * Math.PI * 2;
    const x0 = Math.cos(a0) * r1;
    const z0 = Math.sin(a0) * r2;
    const x1 = Math.cos(a1) * r1;
    const z1 = Math.sin(a1) * r2;
    tris.push(
      [[x0, -h, z0], [x1, -h, z1], [x1, h, z1]],
      [[x0, -h, z0], [x1, h, z1], [x0, h, z0]],
      [[0, h, 0], [x0, h, z0], [x1, h, z1]],
      [[0, -h, 0], [x1, -h, z1], [x0, -h, z0]],
    );
  }
  return tris;
}

function sphereTris(size, rings = 10, segments = 16) {
  const [dx, dy, dz] = size.map((s) => s / 2);
  const tris = [];
  const point = (theta, phi) => [
    Math.sin(theta) * Math.cos(phi) * dx,
    Math.cos(theta) * dy,
    Math.sin(theta) * Math.sin(phi) * dz,
  ];
  for (let r = 0; r < rings; r += 1) {
    const t0 = (r / rings) * Math.PI;
    const t1 = ((r + 1) / rings) * Math.PI;
    for (let s = 0; s < segments; s += 1) {
      const p0 = (s / segments) * Math.PI * 2;
      const p1 = ((s + 1) / segments) * Math.PI * 2;
      const a = point(t0, p0);
      const b = point(t1, p0);
      const c = point(t1, p1);
      const d = point(t0, p1);
      tris.push([a, b, c], [a, c, d]);
    }
  }
  return tris;
}

function wedgeTris(size) {
  const [x, y, z] = size.map((s) => s / 2);
  const c = [
    [-x, -y, -z],
    [x, -y, -z],
    [x, y, -z],
    [-x, -y, z],
    [x, -y, z],
    [x, y, z],
  ];
  return [
    [c[0], c[1], c[2]],
    [c[3], c[5], c[4]],
    [c[0], c[3], c[4]],
    [c[0], c[4], c[1]],
    [c[0], c[2], c[5]],
    [c[0], c[5], c[3]],
    [c[1], c[4], c[5]],
    [c[1], c[5], c[2]],
  ];
}

function partTris(p) {
  if (p.shape === 'Cylinder') return cylinderTris(p.size);
  if (p.shape === 'Sphere') return sphereTris(p.size);
  if (p.shape === 'Wedge') return wedgeTris(p.size);
  return boxTris(p.size);
}

const toRgb = (c) => [
  parseInt(c.slice(1, 3), 16) / 255,
  parseInt(c.slice(3, 5), 16) / 255,
  parseInt(c.slice(5, 7), 16) / 255,
];

/* ------------------------------------------------------------------ */
/* Exporters                                                           */
/* ------------------------------------------------------------------ */

export function toObj(model, { mtlName = 'roforge.mtl' } = {}) {
  const lines = [`# RoForge export — ${model.name}`, `mtllib ${mtlName}`];
  const materials = new Map();
  let vertex = 1;
  model.parts.forEach((p) => {
    const matKey = `${p.color}_${p.material}`;
    if (!materials.has(matKey)) materials.set(matKey, `mat_${materials.size + 1}`);
    const matName = materials.get(matKey);
    lines.push(`o ${p.name.replace(/\s+/g, '_')}`, `usemtl ${matName}`);
    const matrix = rotMatrix(p.rotation);
    for (const tri of partTris(p)) {
      const vs = tri.map((v) => transform(matrix, v, p.position));
      vs.forEach((v) => lines.push(`v ${v[0].toFixed(4)} ${v[1].toFixed(4)} ${v[2].toFixed(4)}`));
      const e1 = [vs[1][0] - vs[0][0], vs[1][1] - vs[0][1], vs[1][2] - vs[0][2]];
      const e2 = [vs[2][0] - vs[0][0], vs[2][1] - vs[0][1], vs[2][2] - vs[0][2]];
      const n = [
        e1[1] * e2[2] - e1[2] * e2[1],
        e1[2] * e2[0] - e1[0] * e2[2],
        e1[0] * e2[1] - e1[1] * e2[0],
      ];
      const len = Math.hypot(...n) || 1;
      lines.push(`vn ${(n[0] / len).toFixed(4)} ${(n[1] / len).toFixed(4)} ${(n[2] / len).toFixed(4)}`);
      const nIdx = vertex; // one normal per triangle vertex set
      lines.push(`f ${vertex}//${nIdx} ${vertex + 1}//${nIdx} ${vertex + 2}//${nIdx}`);
      vertex += 3;
    }
  });
  const mtl = [
    `# RoForge materials — ${model.name}`,
    ...Array.from(materials.entries()).map(([key, name]) => {
      const [color, material] = key.split('_');
      const [r, g, b] = toRgb(color);
      return [
        `newmtl ${name}`,
        `Kd ${r.toFixed(4)} ${g.toFixed(4)} ${b.toFixed(4)}`,
        'Ka 0.05 0.05 0.05',
        material === 'Metal' ? 'Ks 0.9 0.9 0.9' : 'Ks 0.15 0.15 0.15',
        `Ns ${material === 'Metal' ? 120 : 24}`,
        'illum 2',
        '',
      ].join('\n');
    }),
  ].join('\n');
  return { obj: lines.join('\n'), mtl };
}

/** Minimal but valid binary glTF (GLB) writer with one material per part colour. */
export function toGlb(model) {
  const groups = new Map();
  for (const p of model.parts) {
    const key = `${p.color}_${p.material}_${p.transparency}`;
    if (!groups.has(key)) groups.set(key, { color: p.color, material: p.material, transparency: p.transparency, tris: [] });
    const matrix = rotMatrix(p.rotation);
    const g = groups.get(key);
    for (const tri of partTris(p)) {
      g.tris.push(tri.map((v) => transform(matrix, v, p.position)));
    }
  }
  const chunks = [];
  const bufferViews = [];
  const accessors = [];
  const materials = [];
  const primitives = [];
  let offset = 0;

  const pushBufferView = (buffer, target) => {
    const pad = (4 - (buffer.length % 4)) % 4;
    const padded = pad ? Buffer.concat([buffer, Buffer.alloc(pad)]) : buffer;
    const index = bufferViews.length;
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: buffer.length, ...(target ? { target } : {}) });
    chunks.push(padded);
    offset += padded.length;
    return index;
  };

  for (const g of groups.values()) {
    const positions = [];
    const normals = [];
    const indices = [];
    let vi = 0;
    for (const tri of g.tris) {
      const e1 = tri[1].map((v, i) => v - tri[0][i]);
      const e2 = tri[2].map((v, i) => v - tri[0][i]);
      const n = [
        e1[1] * e2[2] - e1[2] * e2[1],
        e1[2] * e2[0] - e1[0] * e2[2],
        e1[0] * e2[1] - e1[1] * e2[0],
      ];
      const len = Math.hypot(...n) || 1;
      for (const v of tri) {
        positions.push(v[0], v[1], v[2]);
        normals.push(n[0] / len, n[1] / len, n[2] / len);
        indices.push(vi);
        vi += 1;
      }
    }
    if (!indices.length) continue;
    const posView = pushBufferView(Buffer.from(new Float32Array(positions).buffer), 34962);
    const normView = pushBufferView(Buffer.from(new Float32Array(normals).buffer), 34962);
    const idxView = pushBufferView(Buffer.from(new Uint32Array(indices).buffer), 34963);
    const posAccessor = accessors.push({
      bufferView: posView,
      componentType: 5126,
      count: positions.length / 3,
      type: 'VEC3',
      min: [Math.min(...positions.filter((_, i) => i % 3 === 0)), Math.min(...positions.filter((_, i) => i % 3 === 1)), Math.min(...positions.filter((_, i) => i % 3 === 2))],
      max: [Math.max(...positions.filter((_, i) => i % 3 === 0)), Math.max(...positions.filter((_, i) => i % 3 === 1)), Math.max(...positions.filter((_, i) => i % 3 === 2))],
    }) - 1;
    const normAccessor = accessors.push({
      bufferView: normView,
      componentType: 5126,
      count: normals.length / 3,
      type: 'VEC3',
    }) - 1;
    const idxAccessor = accessors.push({
      bufferView: idxView,
      componentType: 5125,
      count: indices.length,
      type: 'SCALAR',
    }) - 1;
    const [r, g2, b] = toRgb(g.color);
    const matIndex = materials.push({
      name: `${g.material}_${g.color.slice(1)}`,
      pbrMetallicRoughness: {
        baseColorFactor: [r, g2, b, 1 - g.transparency],
        metallicFactor: g.material === 'Metal' ? 0.9 : 0.05,
        roughnessFactor: g.material === 'Metal' ? 0.3 : 0.7,
      },
      emissiveFactor: g.material === 'Neon' ? [r * 0.8, g2 * 0.8, b * 0.8] : [0, 0, 0],
      alphaMode: g.transparency > 0 ? 'BLEND' : 'OPAQUE',
      doubleSided: true,
    }) - 1;
    primitives.push({
      attributes: { POSITION: posAccessor, NORMAL: normAccessor },
      indices: idxAccessor,
      material: matIndex,
    });
  }

  const binary = Buffer.concat(chunks);
  const gltf = {
    asset: { version: '2.0', generator: 'RoForge' },
    scene: 0,
    scenes: [{ nodes: [0], name: model.name }],
    nodes: [{ mesh: 0, name: model.name }],
    meshes: [{ name: model.name, primitives }],
    materials,
    accessors,
    bufferViews,
    buffers: [{ byteLength: binary.length }],
  };
  let json = Buffer.from(JSON.stringify(gltf), 'utf8');
  const jsonPad = (4 - (json.length % 4)) % 4;
  if (jsonPad) json = Buffer.concat([json, Buffer.alloc(jsonPad, 0x20)]);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + json.length + 8 + binary.length, 8);
  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(json.length, 0);
  jsonHeader.writeUInt32LE(0x4e4f534a, 4);
  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(binary.length, 0);
  binHeader.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([header, jsonHeader, json, binHeader, binary]);
}

const xmlEscape = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function cframeXml(p) {
  const m = rotMatrix(p.rotation);
  return `<CoordinateFrame name="CFrame"><X>${p.position[0]}</X><Y>${p.position[1]}</Y><Z>${p.position[2]}</Z>` +
    `<R00>${m[0][0].toFixed(6)}</R00><R01>${m[0][1].toFixed(6)}</R01><R02>${m[0][2].toFixed(6)}</R02>` +
    `<R10>${m[1][0].toFixed(6)}</R10><R11>${m[1][1].toFixed(6)}</R11><R12>${m[1][2].toFixed(6)}</R12>` +
    `<R20>${m[2][0].toFixed(6)}</R20><R21>${m[2][1].toFixed(6)}</R21><R22>${m[2][2].toFixed(6)}</R22>` +
    '</CoordinateFrame>';
}

export function toRbxmx(model) {
  const items = model.parts
    .map((p, i) => {
      const [r, g, b] = toRgb(p.color).map((v) => Math.round(v * 255));
      const colorUint = ((255 << 24) | (r << 16) | (g << 8) | b) >>> 0;
      return `  <Item class="Part" referent="RBX${i + 1}">
    <Properties>
      <string name="Name">${xmlEscape(p.name)}</string>
      <bool name="Anchored">true</bool>
      <bool name="CanCollide">true</bool>
      <Vector3 name="size"><X>${p.size[0]}</X><Y>${p.size[1]}</Y><Z>${p.size[2]}</Z></Vector3>
      ${cframeXml(p)}
      <Color3uint8 name="Color3uint8">${colorUint}</Color3uint8>
      <token name="Material">${ROBLOX_MATERIAL[p.material] ?? 272}</token>
      <token name="shape">${ROBLOX_SHAPE[p.shape] ?? 1}</token>
      <float name="Transparency">${p.transparency}</float>
      <float name="Reflectance">${p.material === 'Metal' ? 0.12 : 0}</float>
    </Properties>
  </Item>`;
    })
    .join('\n');
  return `<roblox xmlns:xmime="http://www.w3.org/2005/05/xmlmime" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="http://www.roblox.com/roblox.xsd" version="4">
  <Item class="Model" referent="RBX0">
    <Properties>
      <string name="Name">${xmlEscape(model.name)}</string>
    </Properties>
${items}
  </Item>
</roblox>`;
}

/** Luau helper that recreates the model at runtime (useful for procedural spawns). */
export function toLuau(model) {
  const rows = model.parts
    .map(
      (p) =>
        `\t{ name = "${p.name}", shape = Enum.PartType.${p.shape === 'Sphere' ? 'Ball' : p.shape}, size = Vector3.new(${p.size.join(', ')}), ` +
        `cf = CFrame.new(${p.position.join(', ')}) * CFrame.Angles(math.rad(${p.rotation.join('), math.rad(')})), ` +
        `color = Color3.fromRGB(${toRgb(p.color).map((v) => Math.round(v * 255)).join(', ')}), material = Enum.Material.${p.material}, transparency = ${p.transparency} },`,
    )
    .join('\n');
  return `--!strict
-- ${model.name} — generated by RoForge (procedural part builder)
-- Drop this ModuleScript into ReplicatedStorage and call RoForgeModel.Build(parent)

local RoForgeModel = {}

local PARTS = {
${rows}
}

function RoForgeModel.Build(parent: Instance?, pivot: CFrame?): Model
	local model = Instance.new("Model")
	model.Name = "${model.name.replace(/"/g, '')}"
	local base = pivot or CFrame.new()
	for _, data in PARTS do
		local part = Instance.new("Part")
		part.Name = data.name
		part.Shape = data.shape
		part.Size = data.size
		part.CFrame = base * data.cf
		part.Color = data.color
		part.Material = data.material
		part.Transparency = data.transparency
		part.Anchored = true
		part.CanCollide = true
		part.TopSurface = Enum.SurfaceType.Smooth
		part.BottomSurface = Enum.SurfaceType.Smooth
		part.Parent = model
	end
	model.PrimaryPart = model:FindFirstChildWhichIsA("BasePart")
	model.Parent = parent or workspace
	return model
end

return RoForgeModel
`;
}
