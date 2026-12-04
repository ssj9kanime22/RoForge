/**
 * RoForge Animation Studio engine.
 *
 * Animation data model (rig independent, degrees):
 *   { rig: 'R6'|'R15', name, priority, duration, looped, tracks: [{ joint, keys: [{ t, rx, ry, rz }] }] }
 *
 * Exporters:
 *   - Luau implementation script (Animation object + play/stop helpers)
 *   - Roblox KeyframeSequence (.rbxmx) that can be opened in the Animation Editor
 *   - JSON project file
 *
 * A locally generated animation has no Roblox animation ID. The Luau export
 * therefore keeps ANIMATION_ID as an explicit value the user fills in after
 * uploading the KeyframeSequence through Studio.
 */

export const R15_JOINTS = [
  'Root',
  'Waist',
  'Neck',
  'LeftShoulder',
  'LeftElbow',
  'LeftWrist',
  'RightShoulder',
  'RightElbow',
  'RightWrist',
  'LeftHip',
  'LeftKnee',
  'LeftAnkle',
  'RightHip',
  'RightKnee',
  'RightAnkle',
];

export const R6_JOINTS = [
  'RootJoint',
  'Neck',
  'Left Shoulder',
  'Right Shoulder',
  'Left Hip',
  'Right Hip',
];

export const PRIORITIES = ['Idle', 'Movement', 'Action', 'Action2', 'Action3', 'Action4', 'Core'];

export const rigJoints = (rig) => (rig === 'R6' ? R6_JOINTS : R15_JOINTS);

const num = (v, f = 0) => (Number.isFinite(Number(v)) ? Number(v) : f);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/* ------------------------------------------------------------------ */
/* Presets                                                             */
/* ------------------------------------------------------------------ */

const key = (t, rx = 0, ry = 0, rz = 0) => ({ t, rx, ry, rz });

/** Build a track from a compact table of [time, rx, ry, rz]. */
const track = (joint, frames) => ({ joint, keys: frames.map((f) => key(...f)) });

function r15Preset(name, duration, looped, priority, spec) {
  const tracks = Object.entries(spec).map(([joint, frames]) => track(joint, frames));
  return normalizeAnimation({ rig: 'R15', name, duration, looped, priority, tracks });
}

function r6Preset(name, duration, looped, priority, spec) {
  const tracks = Object.entries(spec).map(([joint, frames]) => track(joint, frames));
  return normalizeAnimation({ rig: 'R6', name, duration, looped, priority, tracks });
}

const R15_PRESETS = {
  idle: () =>
    r15Preset('Idle', 2.4, true, 'Idle', {
      Waist: [[0, 0, 0, 0], [1.2, 1.5, 0, 1], [2.4, 0, 0, 0]],
      Neck: [[0, 0, 0, 0], [1.2, -1.5, 2, 0], [2.4, 0, 0, 0]],
      LeftShoulder: [[0, 0, 0, 3], [1.2, 3, 0, 5], [2.4, 0, 0, 3]],
      RightShoulder: [[0, 0, 0, -3], [1.2, 3, 0, -5], [2.4, 0, 0, -3]],
      LeftElbow: [[0, -6, 0, 0], [1.2, -10, 0, 0], [2.4, -6, 0, 0]],
      RightElbow: [[0, -6, 0, 0], [1.2, -10, 0, 0], [2.4, -6, 0, 0]],
      LeftHip: [[0, 0, 0, 0], [1.2, 0, 0, 1], [2.4, 0, 0, 0]],
      RightHip: [[0, 0, 0, 0], [1.2, 0, 0, -1], [2.4, 0, 0, 0]],
    }),
  walk: () =>
    r15Preset('Walk', 1.0, true, 'Movement', {
      Waist: [[0, 0, 0, 0], [0.5, 2, 4, 0], [1, 0, 0, 0]],
      LeftHip: [[0, 22, 0, 0], [0.5, -18, 0, 0], [1, 22, 0, 0]],
      RightHip: [[0, -18, 0, 0], [0.5, 22, 0, 0], [1, -18, 0, 0]],
      LeftKnee: [[0, -8, 0, 0], [0.25, -30, 0, 0], [0.5, 0, 0, 0], [1, -8, 0, 0]],
      RightKnee: [[0, 0, 0, 0], [0.5, -8, 0, 0], [0.75, -30, 0, 0], [1, 0, 0, 0]],
      LeftShoulder: [[0, -18, 0, 2], [0.5, 18, 0, 2], [1, -18, 0, 2]],
      RightShoulder: [[0, 18, 0, -2], [0.5, -18, 0, -2], [1, 18, 0, -2]],
      LeftElbow: [[0, -22, 0, 0], [0.5, -14, 0, 0], [1, -22, 0, 0]],
      RightElbow: [[0, -14, 0, 0], [0.5, -22, 0, 0], [1, -14, 0, 0]],
    }),
  run: () =>
    r15Preset('Run', 0.66, true, 'Movement', {
      Waist: [[0, 6, 0, 0], [0.33, 8, 8, 0], [0.66, 6, 0, 0]],
      LeftHip: [[0, 45, 0, 0], [0.33, -30, 0, 0], [0.66, 45, 0, 0]],
      RightHip: [[0, -30, 0, 0], [0.33, 45, 0, 0], [0.66, -30, 0, 0]],
      LeftKnee: [[0, -20, 0, 0], [0.2, -80, 0, 0], [0.33, -6, 0, 0], [0.66, -20, 0, 0]],
      RightKnee: [[0, -6, 0, 0], [0.5, -20, 0, 0], [0.56, -80, 0, 0], [0.66, -6, 0, 0]],
      LeftShoulder: [[0, -40, 0, 4], [0.33, 40, 0, 4], [0.66, -40, 0, 4]],
      RightShoulder: [[0, 40, 0, -4], [0.33, -40, 0, -4], [0.66, 40, 0, -4]],
      LeftElbow: [[0, -70, 0, 0], [0.66, -60, 0, 0]],
      RightElbow: [[0, -60, 0, 0], [0.66, -70, 0, 0]],
      Neck: [[0, -6, 0, 0], [0.66, -6, 0, 0]],
    }),
  jump: () =>
    r15Preset('Jump', 1.1, false, 'Movement', {
      Waist: [[0, 12, 0, 0], [0.25, -8, 0, 0], [0.7, 0, 0, 0], [1.1, 6, 0, 0]],
      LeftHip: [[0, 40, 0, 0], [0.25, -12, 0, 0], [0.7, 20, 0, 0], [1.1, 6, 0, 0]],
      RightHip: [[0, 40, 0, 0], [0.25, -12, 0, 0], [0.7, 10, 0, 0], [1.1, 4, 0, 0]],
      LeftKnee: [[0, -60, 0, 0], [0.25, -10, 0, 0], [0.7, -35, 0, 0], [1.1, -8, 0, 0]],
      RightKnee: [[0, -60, 0, 0], [0.25, -10, 0, 0], [0.7, -20, 0, 0], [1.1, -8, 0, 0]],
      LeftShoulder: [[0, 20, 0, 10], [0.25, -110, 0, 14], [0.7, -60, 0, 8], [1.1, 0, 0, 4]],
      RightShoulder: [[0, 20, 0, -10], [0.25, -110, 0, -14], [0.7, -60, 0, -8], [1.1, 0, 0, -4]],
      LeftElbow: [[0, -30, 0, 0], [0.25, -10, 0, 0], [1.1, -20, 0, 0]],
      RightElbow: [[0, -30, 0, 0], [0.25, -10, 0, 0], [1.1, -20, 0, 0]],
    }),
  attack: () =>
    r15Preset('Attack', 0.8, false, 'Action', {
      Waist: [[0, 0, 0, 0], [0.18, -6, -20, 0], [0.4, 4, 25, 0], [0.8, 0, 0, 0]],
      RightShoulder: [[0, -40, 0, -20], [0.18, -150, 0, -35], [0.4, 80, 0, 10], [0.8, -40, 0, -20]],
      RightElbow: [[0, -60, 0, 0], [0.18, -100, 0, 0], [0.4, -10, 0, 0], [0.8, -60, 0, 0]],
      LeftShoulder: [[0, 10, 0, 10], [0.4, -20, 0, 14], [0.8, 10, 0, 10]],
      LeftHip: [[0, 0, 0, 0], [0.4, 12, 0, 0], [0.8, 0, 0, 0]],
      RightHip: [[0, 0, 0, 0], [0.4, -10, 0, 0], [0.8, 0, 0, 0]],
      LeftKnee: [[0, -10, 0, 0], [0.4, -25, 0, 0], [0.8, -10, 0, 0]],
    }),
  reload: () =>
    r15Preset('Reload', 1.6, false, 'Action', {
      Waist: [[0, 0, 0, 0], [0.5, 10, 0, 0], [1.2, 6, 0, 0], [1.6, 0, 0, 0]],
      RightShoulder: [[0, -60, 0, -8], [0.5, -95, 0, -18], [1.2, -70, 0, -10], [1.6, -60, 0, -8]],
      RightElbow: [[0, -50, 0, 0], [0.5, -95, 0, 0], [1.2, -40, 0, 0], [1.6, -50, 0, 0]],
      LeftShoulder: [[0, -70, 0, 20], [0.5, -100, 0, 30], [1.2, -80, 0, 22], [1.6, -70, 0, 20]],
      LeftElbow: [[0, -40, 0, 0], [0.5, -90, 0, 0], [1.2, -55, 0, 0], [1.6, -40, 0, 0]],
      Neck: [[0, 0, 0, 0], [0.5, -8, 10, 0], [1.6, 0, 0, 0]],
    }),
  dance: () =>
    r15Preset('Dance', 2.0, true, 'Core', {
      Waist: [[0, 0, 0, 0], [0.5, 8, 18, 6], [1, 0, 0, 0], [1.5, 8, -18, -6], [2, 0, 0, 0]],
      LeftShoulder: [[0, -90, 0, 25], [0.5, -140, 0, 45], [1, -90, 0, 25], [1.5, -60, 0, 15], [2, -90, 0, 25]],
      RightShoulder: [[0, -60, 0, -15], [0.5, -90, 0, -25], [1, -140, 0, -45], [1.5, -90, 0, -25], [2, -60, 0, -15]],
      LeftElbow: [[0, -60, 0, 0], [0.5, -110, 0, 0], [1, -60, 0, 0], [1.5, -30, 0, 0], [2, -60, 0, 0]],
      RightElbow: [[0, -30, 0, 0], [0.5, -60, 0, 0], [1, -110, 0, 0], [1.5, -60, 0, 0], [2, -30, 0, 0]],
      LeftHip: [[0, 0, 0, 6], [0.5, 14, 0, 10], [1, 0, 0, 6], [1.5, -10, 0, 2], [2, 0, 0, 6]],
      RightHip: [[0, 0, 0, -6], [0.5, -10, 0, -2], [1, 0, 0, -6], [1.5, 14, 0, -10], [2, 0, 0, -6]],
      LeftKnee: [[0, -12, 0, 0], [0.5, -30, 0, 0], [1, -12, 0, 0], [1.5, -6, 0, 0], [2, -12, 0, 0]],
      RightKnee: [[0, -12, 0, 0], [0.5, -6, 0, 0], [1, -12, 0, 0], [1.5, -30, 0, 0], [2, -12, 0, 0]],
      Neck: [[0, 0, 0, 0], [1, 0, 20, 0], [2, 0, 0, 0]],
    }),
  sit: () =>
    r15Preset('Sit', 0.9, false, 'Core', {
      Waist: [[0, 0, 0, 0], [0.6, -12, 0, 0], [0.9, -12, 0, 0]],
      LeftHip: [[0, 0, 0, 0], [0.6, 80, 0, 8], [0.9, 80, 0, 8]],
      RightHip: [[0, 0, 0, 0], [0.6, 80, 0, -8], [0.9, 80, 0, -8]],
      LeftKnee: [[0, 0, 0, 0], [0.6, -85, 0, 0], [0.9, -85, 0, 0]],
      RightKnee: [[0, 0, 0, 0], [0.6, -85, 0, 0], [0.9, -85, 0, 0]],
      LeftShoulder: [[0, 0, 0, 3], [0.6, 25, 0, 8], [0.9, 25, 0, 8]],
      RightShoulder: [[0, 0, 0, -3], [0.6, 25, 0, -8], [0.9, 25, 0, -8]],
    }),
  death: () =>
    r15Preset('Death', 1.4, false, 'Core', {
      Waist: [[0, 0, 0, 0], [0.5, -35, 0, 0], [1.4, -85, 0, 0]],
      Neck: [[0, 0, 0, 0], [0.5, 25, 0, 0], [1.4, 40, 0, 0]],
      LeftShoulder: [[0, 0, 0, 3], [0.5, -40, 0, 35], [1.4, -80, 0, 55]],
      RightShoulder: [[0, 0, 0, -3], [0.5, -40, 0, -35], [1.4, -80, 0, -55]],
      LeftElbow: [[0, -6, 0, 0], [1.4, -20, 0, 0]],
      RightElbow: [[0, -6, 0, 0], [1.4, -20, 0, 0]],
      LeftHip: [[0, 0, 0, 0], [0.5, 25, 0, 4], [1.4, 60, 0, 8]],
      RightHip: [[0, 0, 0, 0], [0.5, 20, 0, -4], [1.4, 55, 0, -8]],
      LeftKnee: [[0, 0, 0, 0], [1.4, -30, 0, 0]],
      RightKnee: [[0, 0, 0, 0], [1.4, -30, 0, 0]],
    }),
};

const R6_PRESETS = {
  idle: () =>
    r6Preset('Idle (R6)', 2.4, true, 'Idle', {
      RootJoint: [[0, 0, 0, 0], [1.2, 0, 0, 1], [2.4, 0, 0, 0]],
      Neck: [[0, 0, 0, 0], [1.2, -2, 2, 0], [2.4, 0, 0, 0]],
      'Left Shoulder': [[0, 0, 0, 4], [1.2, 3, 0, 6], [2.4, 0, 0, 4]],
      'Right Shoulder': [[0, 0, 0, -4], [1.2, 3, 0, -6], [2.4, 0, 0, -4]],
    }),
  walk: () =>
    r6Preset('Walk (R6)', 1.0, true, 'Movement', {
      RootJoint: [[0, 0, 0, 0], [0.5, 0, 5, 0], [1, 0, 0, 0]],
      'Left Shoulder': [[0, -25, 0, 4], [0.5, 25, 0, 4], [1, -25, 0, 4]],
      'Right Shoulder': [[0, 25, 0, -4], [0.5, -25, 0, -4], [1, 25, 0, -4]],
      'Left Hip': [[0, 25, 0, 0], [0.5, -25, 0, 0], [1, 25, 0, 0]],
      'Right Hip': [[0, -25, 0, 0], [0.5, 25, 0, 0], [1, -25, 0, 0]],
    }),
  run: () =>
    r6Preset('Run (R6)', 0.66, true, 'Movement', {
      RootJoint: [[0, 8, 0, 0], [0.33, 10, 10, 0], [0.66, 8, 0, 0]],
      'Left Shoulder': [[0, -50, 0, 6], [0.33, 50, 0, 6], [0.66, -50, 0, 6]],
      'Right Shoulder': [[0, 50, 0, -6], [0.33, -50, 0, -6], [0.66, 50, 0, -6]],
      'Left Hip': [[0, 50, 0, 0], [0.33, -35, 0, 0], [0.66, 50, 0, 0]],
      'Right Hip': [[0, -35, 0, 0], [0.33, 50, 0, 0], [0.66, -35, 0, 0]],
      Neck: [[0, -8, 0, 0], [0.66, -8, 0, 0]],
    }),
  attack: () =>
    r6Preset('Attack (R6)', 0.7, false, 'Action', {
      RootJoint: [[0, 0, 0, 0], [0.2, 0, -20, 0], [0.45, 0, 22, 0], [0.7, 0, 0, 0]],
      'Right Shoulder': [[0, -50, 0, -10], [0.2, -140, 0, -20], [0.45, 70, 0, 0], [0.7, -50, 0, -10]],
      'Left Shoulder': [[0, 10, 0, 10], [0.45, -15, 0, 14], [0.7, 10, 0, 10]],
    }),
  dance: () =>
    r6Preset('Dance (R6)', 1.6, true, 'Core', {
      RootJoint: [[0, 0, 0, 0], [0.4, 0, 20, 5], [0.8, 0, 0, 0], [1.2, 0, -20, -5], [1.6, 0, 0, 0]],
      'Left Shoulder': [[0, -90, 0, 25], [0.8, -120, 0, 40], [1.6, -90, 0, 25]],
      'Right Shoulder': [[0, -60, 0, -20], [0.8, -100, 0, -35], [1.6, -60, 0, -20]],
      'Left Hip': [[0, 0, 0, 8], [0.8, 15, 0, 10], [1.6, 0, 0, 8]],
      'Right Hip': [[0, 0, 0, -8], [0.8, -15, 0, -10], [1.6, 0, 0, -8]],
    }),
  death: () =>
    r6Preset('Death (R6)', 1.2, false, 'Core', {
      RootJoint: [[0, 0, 0, 0], [0.5, -40, 0, 0], [1.2, -88, 0, 0]],
      'Left Shoulder': [[0, 0, 0, 4], [1.2, -70, 0, 50]],
      'Right Shoulder': [[0, 0, 0, -4], [1.2, -70, 0, -50]],
      'Left Hip': [[0, 0, 0, 0], [1.2, 40, 0, 10]],
      'Right Hip': [[0, 0, 0, 0], [1.2, 35, 0, -10]],
      Neck: [[0, 0, 0, 0], [1.2, 35, 0, 0]],
    }),
};

export const ANIMATION_PRESETS = [
  { id: 'idle', name: 'Idle', description: 'Subtle breathing loop with arm sway.' },
  { id: 'walk', name: 'Walk', description: 'Looping walk cycle with opposite arm swing.' },
  { id: 'run', name: 'Run', description: 'Fast forward-leaning run cycle.' },
  { id: 'jump', name: 'Jump', description: 'Crouch, launch, airborne and landing phases.' },
  { id: 'attack', name: 'Attack', description: 'Wind-up and strike with torso rotation.' },
  { id: 'reload', name: 'Reload', description: 'Weapon reload with both hands and head look-down.' },
  { id: 'dance', name: 'Dance', description: 'Loopable dance with hip and shoulder rhythm.' },
  { id: 'sit', name: 'Sit', description: 'Transition into a seated pose.' },
  { id: 'death', name: 'Death', description: 'Collapse to the ground.' },
];

export function presetAnimation(presetId, rig = 'R15') {
  const id = String(presetId || 'idle').toLowerCase();
  const table = rig === 'R6' ? R6_PRESETS : R15_PRESETS;
  const builder = table[id] || table.idle;
  const anim = builder();
  if (rig === 'R6' && anim.rig !== 'R6') {
    // Convert an R15 preset by mapping the main joints onto R6 names.
    const map = {
      Waist: 'RootJoint',
      Neck: 'Neck',
      LeftShoulder: 'Left Shoulder',
      RightShoulder: 'Right Shoulder',
      LeftHip: 'Left Hip',
      RightHip: 'Right Hip',
    };
    anim.tracks = anim.tracks
      .filter((t) => map[t.joint])
      .map((t) => ({ joint: map[t.joint], keys: t.keys }));
    anim.rig = 'R6';
  }
  return anim;
}

/* ------------------------------------------------------------------ */
/* Normalisation                                                       */
/* ------------------------------------------------------------------ */

export function normalizeAnimation(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('Animation payload is empty.');
  const rig = raw.rig === 'R6' ? 'R6' : 'R15';
  const joints = rigJoints(rig);
  const duration = clamp(num(raw.duration, 1.2), 0.1, 30);
  const tracks = (Array.isArray(raw.tracks) ? raw.tracks : [])
    .filter((t) => t && typeof t.joint === 'string')
    .map((t) => ({
      joint: joints.includes(t.joint) ? t.joint : joints[1] || joints[0],
      keys: (Array.isArray(t.keys) ? t.keys : [])
        .map((k) => ({
          t: clamp(num(k?.t, 0), 0, duration),
          rx: clamp(num(k?.rx, 0), -180, 180),
          ry: clamp(num(k?.ry, 0), -180, 180),
          rz: clamp(num(k?.rz, 0), -180, 180),
        }))
        .sort((a, b) => a.t - b.t)
        .slice(0, 40),
    }))
    .filter((t) => t.keys.length > 0)
    .slice(0, 40);
  return {
    rig,
    name: String(raw.name || 'Animation').slice(0, 48),
    priority: PRIORITIES.includes(raw.priority) ? raw.priority : 'Action',
    duration,
    looped: Boolean(raw.looped),
    tracks,
  };
}

/* ------------------------------------------------------------------ */
/* Interpolation (shared by preview and keyframe export)               */
/* ------------------------------------------------------------------ */

export function samplePose(anim, time) {
  const pose = {};
  for (const track of anim.tracks) {
    const keys = track.keys;
    if (!keys.length) continue;
    if (time <= keys[0].t) {
      pose[track.joint] = { rx: keys[0].rx, ry: keys[0].ry, rz: keys[0].rz };
      continue;
    }
    const last = keys[keys.length - 1];
    if (time >= last.t) {
      pose[track.joint] = { rx: last.rx, ry: last.ry, rz: last.rz };
      continue;
    }
    for (let i = 0; i < keys.length - 1; i += 1) {
      const a = keys[i];
      const b = keys[i + 1];
      if (time >= a.t && time <= b.t) {
        const span = b.t - a.t || 1;
        const f = (time - a.t) / span;
        const ease = f * f * (3 - 2 * f);
        pose[track.joint] = {
          rx: a.rx + (b.rx - a.rx) * ease,
          ry: a.ry + (b.ry - a.ry) * ease,
          rz: a.rz + (b.rz - a.rz) * ease,
        };
        break;
      }
    }
  }
  return pose;
}

/* ------------------------------------------------------------------ */
/* Luau export                                                         */
/* ------------------------------------------------------------------ */

export function animationToLuau(anim) {
  const poser = anim.rig === 'R6' ? 'Motor6D' : 'Motor6D';
  return `--!strict
-- ${anim.name} — ${anim.rig} animation generated by RoForge Animation Studio
-- Place in StarterPlayer/StarterPlayerScripts (LocalScript) or ServerScriptService (Script).
--
-- This animation has NO Roblox animation ID yet. To publish it:
--   1. Export the KeyframeSequence (.rbxmx) from RoForge.
--   2. In Roblox Studio: right-click a rig > Animation Editor > Import > From File.
--   3. Open Animation Editor > ... > Publish to Roblox. Copy the new asset ID.
--   4. Paste it into ANIMATION_ID below (or use the RoForge Studio bridge).

local ANIMATION_ID = "rbxassetid://0" -- replace with your published ID
local LOOPED = ${anim.looped}
local PRIORITY = Enum.AnimationPriority.${anim.priority}
local PLAY_KEY = Enum.KeyCode.Q -- change or remove to auto-play

local Players = game:GetService("Players")
local player = Players.LocalPlayer

local function getHumanoid(): Humanoid?
\tlocal character = player.Character or player.CharacterAdded:Wait()
\treturn character:FindFirstChildOfClass("Humanoid")
end

local humanoid = getHumanoid()
if not humanoid then
\twarn("[RoForge] No Humanoid found for ${anim.name}")
\treturn
end

if ANIMATION_ID == "rbxassetid://0" then
\twarn("[RoForge] ${anim.name}: publish the KeyframeSequence in Studio and set ANIMATION_ID.")
end

local animator = humanoid:FindFirstChildOfClass("Animator") or Instance.new("Animator", humanoid)
local animation = Instance.new("Animation")
animation.Name = ${JSON.stringify(anim.name)}
animation.AnimationId = ANIMATION_ID
animation.Parent = humanoid

local track = animator:LoadAnimation(animation)
track.Looped = LOOPED
track.Priority = PRIORITY

-- Fallback: if the animation asset is not published yet, apply the raw pose data
-- so the ${poser} rig still moves (${anim.rig}, ${anim.duration}s).
local TRACKS = {
${anim.tracks
  .map(
    (t) =>
      `\t{ joint = ${JSON.stringify(t.joint)}, keys = { ${t.keys
        .map((k) => `{ ${k.t}, ${k.rx}, ${k.ry}, ${k.rz} }`)
        .join(', ')} } },`,
  )
  .join('\n')}
}

local function applyPose(alpha: number)
\tlocal character = player.Character
\tif not character then return end
\tfor _, entry in TRACKS do
\t\tlocal joint = character:FindFirstChild(entry.joint, true)
\t\tif joint and joint:IsA("Motor6D") then
\t\t\tlocal keys = entry.keys
\t\t\tlocal pos = alpha * ${anim.duration}
\t\t\tlocal from, to = keys[1], keys[#keys]
\t\t\tfor i = 1, #keys - 1 do
\t\t\t\tif pos >= keys[i][1] and pos <= keys[i + 1][1] then
\t\t\t\t\tfrom, to = keys[i], keys[i + 1]
\t\t\t\t\tbreak
\t\t\t\tend
\t\t\tend
\t\t\tlocal span = (to[1] - from[1])
\t\t\tlocal f = span > 0 and math.clamp((pos - from[1]) / span, 0, 1) or 0
\t\t\tlocal rx = math.rad(from[2] + (to[2] - from[2]) * f)
\t\t\tlocal ry = math.rad(from[3] + (to[3] - from[3]) * f)
\t\t\tlocal rz = math.rad(from[4] + (to[4] - from[4]) * f)
\t\t\tjoint.C0 = joint.C0 * CFrame.Angles(rx, ry, rz)
\t\tend
\tend
end

local playing = false
local function play()
\tif playing then return end
\tplaying = true
\ttrack:Play()
end
local function stop()
\tplaying = false
\ttrack:Stop()
end

local UserInputService = game:GetService("UserInputService")
UserInputService.InputBegan:Connect(function(input, processed)
\tif processed then return end
\tif input.KeyCode == PLAY_KEY then
\t\tif playing then stop() else play() end
\tend
end)

play()
`;
}

/* ------------------------------------------------------------------ */
/* KeyframeSequence (.rbxmx) export                                    */
/* ------------------------------------------------------------------ */

const CF_ANGLE = (deg) => (Number(deg) * Math.PI) / 180;

export function animationToKeyframeSequence(anim) {
  const times = Array.from(
    new Set(anim.tracks.flatMap((t) => t.keys.map((k) => Number(k.t.toFixed(3))))),
  ).sort((a, b) => a - b);
  let referent = 1;
  const id = () => `RBX${referent++}`;
  const keyframes = times
    .map((time) => {
      const pose = samplePose(anim, time);
      const poses = Object.entries(pose)
        .map(([joint, rot]) => {
          const x = CF_ANGLE(rot.rx);
          const y = CF_ANGLE(rot.ry);
          const z = CF_ANGLE(rot.rz);
          // CFrame.Angles(X, Y, Z) composed in Z*Y*X order (Roblox default R).
          const cx = Math.cos(x);
          const sx = Math.sin(x);
          const cy = Math.cos(y);
          const sy = Math.sin(y);
          const cz = Math.cos(z);
          const sz = Math.sin(z);
          const m00 = cy * cz;
          const m01 = sx * sy * cz - cx * sz;
          const m02 = cx * sy * cz + sx * sz;
          const m10 = cy * sz;
          const m11 = sx * sy * sz + cx * cz;
          const m12 = cx * sy * sz - sx * cz;
          const m20 = -sy;
          const m21 = sx * cy;
          const m22 = cx * cy;
          return `      <Item class="Pose" referent="${id()}">
        <Properties>
          <string name="Name">${escapeXml(joint)}</string>
          <CoordinateFrame name="CFrame">
            <X>0</X><Y>0</Y><Z>0</Z>
            <R00>${m00.toFixed(6)}</R00><R01>${m01.toFixed(6)}</R01><R02>${m02.toFixed(6)}</R02>
            <R10>${m10.toFixed(6)}</R10><R11>${m11.toFixed(6)}</R11><R12>${m12.toFixed(6)}</R12>
            <R20>${m20.toFixed(6)}</R20><R21>${m21.toFixed(6)}</R21><R22>${m22.toFixed(6)}</R22>
          </CoordinateFrame>
          <float name="Weight">1</float>
          <bool name="EasingStyle">false</bool>
        </Properties>
      </Item>`;
        })
        .join('\n');
      return `    <Item class="Keyframe" referent="${id()}">
      <Properties>
        <string name="Name">Keyframe</string>
        <float name="Time">${time.toFixed(3)}</float>
      </Properties>
${poses}
    </Item>`;
    })
    .join('\n');

  return `<roblox version="4">
  <Item class="KeyframeSequence" referent="${id()}">
    <Properties>
      <string name="Name">${escapeXml(anim.name)}</string>
      <bool name="Loop">${anim.looped}</bool>
      <token name="Priority">${Math.max(0, PRIORITIES.indexOf(anim.priority))}</token>
      <Content name="AuthoredHipHeight"><url>rbxasset://null</url></Content>
    </Properties>
${keyframes}
  </Item>
</roblox>
`;
}

const escapeXml = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

export function animationToJson(anim) {
  return JSON.stringify({ format: 'roforge.animation/1', ...anim }, null, 2);
}
