/**
 * RoForge Roblox skill system.
 * Each skill contributes focused instructions to the RoForge AI system prompt.
 * The router picks skills from the user's message, the active tool and the project.
 */

const skill = (id, name, category, description, instructions, keywords = []) => ({
  id,
  name,
  category,
  description,
  instructions,
  keywords,
});

export const BUILT_IN_SKILLS = [
  /* ---------------- Roblox development ---------------- */
  skill(
    'studio-dev',
    'Roblox Studio development',
    'Roblox Development',
    'Explorer/Workspace structure, services, instances and Studio workflows.',
    'Always name the exact service and path (e.g. ServerScriptService.ZombieAI). Prefer instances that already exist in the project; do not restructure services unless asked. When creating instances, state their parent and purpose.',
    ['studio', 'workspace', 'explorer', 'service', 'instance'],
  ),
  skill(
    'luau',
    'Luau scripting',
    'Roblox Development',
    'Idiomatic Luau: types, task library, generics and performance.',
    'Write modern Luau with type annotations where helpful. Use task.wait/task.spawn, not wait/spawn. Use table.create for hot loops, avoid deprecated APIs (wait, spawn, delay, Instance.new with parent), and keep scripts self-contained and readable.',
    ['luau', 'script', 'code', 'function', 'module'],
  ),
  skill(
    'serverscript',
    'ServerScript development',
    'Roblox Development',
    'Authoritative server logic and validation.',
    'Server scripts own all authoritative state. Never trust the client; validate every remote argument (type, range, ownership, rate). Keep server scripts in ServerScriptService and explain where each script belongs.',
    ['server', 'serverscriptservice', 'authority', 'leaderstats'],
  ),
  skill(
    'localscript',
    'LocalScript development',
    'Roblox Development',
    'Client input, camera, HUD and prediction.',
    'LocalScripts handle input, camera and UI. Reference instances via PlayerGui, never server-only containers. Keep per-frame work cheap and disconnect connections when the UI is destroyed.',
    ['localscript', 'client', 'input', 'camera', 'playergui'],
  ),
  skill(
    'modulescript',
    'ModuleScript architecture',
    'Roblox Development',
    'Shared modules, require patterns and clean APIs.',
    'Use ModuleScripts for shared logic and return one table. Avoid require cycles, cache modules, and keep public APIs small with explicit return shapes.',
    ['module', 'modulescript', 'require', 'library'],
  ),
  skill(
    'remotes',
    'RemoteEvents and RemoteFunctions',
    'Roblox Development',
    'Client-server communication and validation.',
    'Use one RemoteEvent per feature with an action string rather than many remotes. Validate every argument on the server, rate-limit per player, and never send Instances the client should not control.',
    ['remote', 'remoteevent', 'remotefunction', 'replicatedstorage', 'network'],
  ),
  skill(
    'datastore',
    'DataStore and player data',
    'Roblox Development',
    'Persistence, sessions and safe save patterns.',
    'Use DataStoreService with UpdateAsync for saves, wrap calls in pcall with retries and exponential backoff, bind to Players.PlayerRemoving and game:BindToClose, and never save per-frame.',
    ['datastore', 'save', 'persist', 'session', 'profile'],
  ),
  skill(
    'profile',
    'Profile systems',
    'Roblox Development',
    'ProfileService-style data with session locking.',
    'Session-lock profiles, reconcile defaults for new fields, release on leave, and expose a single data module other systems require. Never mutate the saved template directly.',
    ['profile', 'profile service', 'session lock', 'schema'],
  ),
  skill(
    'monetization',
    'Gamepasses and developer products',
    'Roblox Development',
    'Monetization wiring with MarketplaceService.',
    'Use MarketplaceService:PromptGamePassPurchase / PromptProductPurchase, verify ownership with UserOwnsGamePassAsync on the server, and handle ProcessReceipt idempotently with a purchase history.',
    ['gamepass', 'developer product', 'monetization', 'purchase', 'robux'],
  ),
  skill(
    'multiplayer',
    'Multiplayer systems',
    'Roblox Development',
    'Replication, teams and player lifecycle.',
    'Design around player lifecycle events, replicate only what clients need, and keep shared state on the server with replicated Instances or remotes.',
    ['multiplayer', 'players', 'teams', 'replication'],
  ),
  skill(
    'npc-ai',
    'NPC and zombie AI',
    'Roblox Development',
    'State machines, detection and combat behaviour.',
    'Build NPC AI as an explicit state machine (Idle, Chase, Attack, Dead) driven by a heartbeat, with Humanoid:MoveTo plus pathfinding for navigation. Always include a damage cooldown and a distance check before damaging a player.',
    ['zombie', 'npc', 'ai', 'enemy', 'monster', 'aggro'],
  ),
  skill(
    'pathfinding',
    'Pathfinding',
    'Roblox Development',
    'PathfindingService, waypoints and stuck recovery.',
    'Use PathfindingService:CreatePath with AgentParameters matching the NPC size, compute paths at most a few times per second, follow waypoints with MoveTo and recompute on failure. Add a stuck timeout that picks a new destination.',
    ['pathfinding', 'path', 'waypoint', 'navigate'],
  ),
  skill(
    'combat',
    'Combat systems',
    'Roblox Development',
    'Hitboxes, cooldowns and damage flow.',
    'Server-authoritative damage with cooldowns, hit validation via magnitude or spatial queries, and a single damage API that handles health, effects and death. Never let the client send arbitrary damage values.',
    ['combat', 'damage', 'hitbox', 'weapon', 'attack', 'health'],
  ),
  skill(
    'tools',
    'Tool development',
    'Roblox Development',
    'Tool instances, equipping and server effects.',
    'Tools live in Backpack/StarterPack, handle Activated/Equipped/Unequipped, and trigger server effects through remotes. Validate that the tool is equipped on the server before applying effects.',
    ['tool', 'backpack', 'equip', 'sword tool'],
  ),
  skill(
    'pets',
    'Pet systems',
    'Roblox Development',
    'Pet equipping, following and stat application.',
    'Pets follow with AlignPosition/AlignOrientation or CFrame lerp, are stored by id in player data, and apply multipliers through a single recompute function rather than stacking stats ad hoc.',
    ['pet', 'follower', 'equip pet', 'pet inventory'],
  ),
  skill(
    'trading',
    'Trading systems',
    'Roblox Development',
    'Two-sided trade sessions with validation.',
    'Trades are server-owned sessions with both inventories snapshotted at start, explicit confirm steps, and re-validation before swap. Lock both inventories during the trade and log results.',
    ['trade', 'trading', 'offer', 'swap'],
  ),
  skill(
    'economy',
    'Economy systems',
    'Roblox Development',
    'Currencies, sinks and balancing.',
    'Keep currency in one server module with add/remove/get functions, guard against negative values, and log large transactions. Balance sinks against sources and show players the value of upgrades.',
    ['economy', 'currency', 'coins', 'cash', 'money', 'rebirth'],
  ),
  skill(
    'admin',
    'Admin systems',
    'Roblox Development',
    'Commands, permissions and audit logs.',
    'Admin commands run on the server behind an explicit user-id allowlist, are rate limited, and log every action with the executor. Never expose admin remotes to non-admins.',
    ['admin', 'command', 'ban', 'moderator'],
  ),
  skill(
    'optimization',
    'Game optimization',
    'Roblox Development',
    'Frame budget, streaming and instance counts.',
    'Prefer few large instances over thousands of tiny ones, use RunService events instead of while-true loops, cache service lookups, disable unnecessary collisions/CanTouch, and stream large maps.',
    ['optimize', 'lag', 'performance', 'fps', 'memory'],
  ),
  skill(
    'debugging',
    'Bug detection and debugging',
    'Roblox Development',
    'Root-cause analysis before edits.',
    'Diagnose first: read the whole script, identify the failing line and cause, then make the smallest correct change. Never rewrite working systems to fix a small bug. Return the complete revised script and state where it belongs.',
    ['fix', 'bug', 'error', 'broken', 'not working', 'debug', 'why'],
  ),
  skill(
    'security',
    'Security and anti-exploit',
    'Roblox Development',
    'Server authority and exploit hardening.',
    'Treat every client message as hostile: validate types and ranges, rate limit, never expose server instances, never loadstring client input, and never trust currency or damage values from the client.',
    ['exploit', 'secure', 'anti-cheat', 'hack', 'security'],
  ),

  /* ---------------- UI ---------------- */
  skill(
    'screengui',
    'ScreenGui development',
    'UI Design',
    'ScreenGui hierarchy, scaling and z-order.',
    'Build UI as ScreenGui → container Frame → components with UICorner, UIStroke, UIPadding and UIGradient. Use UDim2 scale for responsiveness, set IgnoreGuiInset correctly, and give every interactive element a name.',
    ['screengui', 'gui', 'ui', 'interface'],
  ),
  skill(
    'hud',
    'HUD design',
    'UI Design',
    'In-game HUD layout and readability.',
    'HUDs use corner-anchored frames with minimal text, high contrast and mobile-safe insets. Keep the play area visible and animate with TweenService rather than per-frame loops.',
    ['hud', 'health bar', 'crosshair', 'minimap'],
  ),
  skill(
    'inventory-ui',
    'Inventory interfaces',
    'UI Design',
    'Grid inventories with scrolling and selection.',
    'Inventory UIs use ScrollingFrame with UIGridLayout and AutomaticCanvasSize, a UIAspectRatioConstraint per slot, selection state styling and an empty state.',
    ['inventory', 'slots', 'grid', 'backpack ui'],
  ),
  skill(
    'shop-ui',
    'Shop interfaces',
    'UI Design',
    'Storefronts, cards and purchase buttons.',
    'Shops show item cards with icon, name, price and a clear action button. Group by category, show affordability, and confirm expensive purchases.',
    ['shop', 'store', 'purchase ui', 'buy'],
  ),
  skill(
    'settings-ui',
    'Settings menus',
    'UI Design',
    'Toggles, sliders and preferences.',
    'Settings use labelled rows with toggles/sliders, persist to data, and apply immediately. Provide a reset-to-default action.',
    ['settings', 'toggle', 'slider', 'preferences'],
  ),
  skill(
    'admin-ui',
    'Admin panels',
    'UI Design',
    'Server-side admin tooling UI.',
    'Admin panels gate on server-verified permission, use a player list plus command output log, and never perform destructive actions without confirmation.',
    ['admin panel', 'moderation ui'],
  ),
  skill(
    'mobile-ui',
    'Mobile UI',
    'UI Design',
    'Touch targets and safe insets.',
    'Design for 44px minimum touch targets, use UIScale or scale-based sizing, keep important actions within thumb reach, and test at 390px width.',
    ['mobile', 'phone', 'touch'],
  ),
  skill(
    'responsive-ui',
    'Responsive layouts',
    'UI Design',
    'Scale, constraints and aspect ratios.',
    'Combine UDim2 scale, UIAspectRatioConstraint, UISizeConstraint and UIListLayout so the layout holds from phone to desktop without manual offsets.',
    ['responsive', 'layout', 'scale'],
  ),
  skill(
    'ui-animation',
    'UI animations',
    'UI Design',
    'Tweens, transitions and polish.',
    'Animate with TweenService (Quad/Back easing, 0.15–0.35s) for open/close and hover states. Never block input during tweens and always cancel stale tweens.',
    ['animate ui', 'tween', 'transition', 'hover'],
  ),
  skill(
    'ui-styling',
    'Professional UI styling',
    'UI Design',
    'Color systems, typography and glass panels.',
    'Use a restrained palette (one accent), consistent corner radii, 8px spacing rhythm, subtle strokes (1px, 20% white) and dark translucent panels with UICorner + UIStroke. Avoid pure black and pure white.',
    ['style', 'design', 'professional', 'theme', 'colors'],
  ),

  /* ---------------- 3D ---------------- */
  skill(
    'modeling',
    '3D modeling',
    '3D Design',
    'Blockout to detail, proportions and pivots.',
    'Model in studs with a clear silhouette: block out large forms, then detail. Keep parts anchored, name them meaningfully, group them, and centre the pivot near the base.',
    ['model', '3d', 'mesh', 'build'],
  ),
  skill(
    'roblox-ready',
    'Roblox-ready models',
    '3D Design',
    'Part budgets, collisions and scale.',
    'Keep models under a few hundred parts, set CanCollide only on the outer shell, avoid tiny parts, and match Roblox scale (a character is ~5 studs tall).',
    ['roblox model', 'parts', 'scale'],
  ),
  skill(
    'weapon-modeling',
    'Weapon modeling',
    '3D Design',
    'Grips, barrels and attachment points.',
    'Weapons need a readable barrel/slide, a grip at a realistic angle, a magazine or energy core, and an attachment point named Handle for Tool usage.',
    ['weapon', 'gun', 'rifle', 'pistol', 'sword'],
  ),
  skill(
    'character-modeling',
    'Character modeling',
    '3D Design',
    'R6/R15 proportions and rigs.',
    'Respect R6 (6 parts) and R15 (15 parts) proportions. Keep limbs aligned to joints so animations look correct, and name joints per the rig.',
    ['character', 'rig', 'r6', 'r15', 'avatar'],
  ),
  skill(
    'pet-modeling',
    'Pet modeling',
    '3D Design',
    'Cute proportions and float behaviour.',
    'Pets read best with a big head, short body and clear ears/tail. Keep them small (2–4 studs) and give them a bobbing idle when floating.',
    ['pet model', 'dragon', 'dog model', 'cat model'],
  ),
  skill(
    'environment',
    'Environment building',
    '3D Design',
    'Maps, composition and play space.',
    'Build environments around gameplay flow: spawn, path, objectives, landmarks. Use terrain-like layering, avoid clutter, and keep the playable area readable.',
    ['map', 'environment', 'terrain', 'level', 'world'],
  ),
  skill(
    'materials',
    'Material creation',
    '3D Design',
    'Material choice, roughness and glow.',
    'Use Neon sparingly for emissive accents, Metal with low reflectance for weapons, and Concrete/Wood for environment. Consistent material language beats variety.',
    ['material', 'neon', 'metal', 'surface'],
  ),
  skill(
    'textures',
    'Texture creation',
    '3D Design',
    'Tileable textures and UV expectations.',
    'Textures should be tileable, power-of-two sized (512/1024), and readable at a distance. State the intended surface and UV mapping when describing a texture.',
    ['texture', 'uv', 'tileable', 'pattern'],
  ),
  skill(
    'mesh-optimization',
    'Mesh optimization',
    '3D Design',
    'Triangle budgets and LODs.',
    'Keep Roblox meshes under ~10k triangles, remove interior faces, merge coplanar parts, and provide a lower-detail variant for distant props.',
    ['optimize mesh', 'triangles', 'lod'],
  ),
  skill(
    'rigging',
    'Model rigging',
    '3D Design',
    'Motor6D joints and attachment naming.',
    'Rig with Motor6D joints parented per Roblox conventions, name joints exactly (RightShoulder, LeftHip…), and keep the HumanoidRootPart as the primary part.',
    ['rig', 'joint', 'motor6d', 'bones'],
  ),

  /* ---------------- Creative ---------------- */
  skill(
    'thumbnails',
    'Roblox thumbnails',
    'Creative Design',
    '16:9 composition, focal point and text.',
    'Thumbnails are 1920×1080, 16:9. Put the focal character on a third, use rim lighting, high contrast, a short bold headline, and leave safe margins so the title is not cropped in Roblox listings.',
    ['thumbnail', 'cover art', 'youtube thumbnail'],
  ),
  skill(
    'game-icons',
    'Game icons',
    'Creative Design',
    '512×512 square icons readable when small.',
    'Icons are 512×512 with one centred subject, no small text, strong silhouette, and enough padding that the Roblox circle/rounded mask never crops the subject.',
    ['icon', 'game icon', 'square logo'],
  ),
  skill(
    'gamepass-art',
    'Gamepass artwork',
    'Creative Design',
    '150×150 artwork with instant readability.',
    'Gamepass icons are 150×150: one object, extreme contrast, no text, 2–3 colours. Design for a 60px preview first.',
    ['gamepass', 'pass icon', '150'],
  ),
  skill(
    'promo-art',
    'Promotional artwork',
    'Creative Design',
    'Event and marketing visuals.',
    'Promo art needs a headline, a hero subject, supporting props and a colour scheme tied to the event. Keep the top-left clear for badges.',
    ['promo', 'marketing', 'event art', 'banner'],
  ),
  skill(
    'logos',
    'Logos',
    'Creative Design',
    'Marks, wordmarks and scalability.',
    'Logos must work at 32px: simple geometry, one accent, no gradients thinner than 2px, and a monochrome variant.',
    ['logo', 'wordmark', 'brand mark'],
  ),
  skill(
    'renders',
    '3D renders',
    'Creative Design',
    'Lighting, camera and post.',
    'Use three-point lighting, a 50mm-equivalent camera, shallow depth of field and subtle bloom for renders. Keep the subject rim-lit against a darker background.',
    ['render', '3d render', 'lighting'],
  ),
  skill(
    'marketing',
    'Marketing graphics',
    'Creative Design',
    'Store pages and social assets.',
    'Marketing graphics carry one message, one call to action, and a visual that matches the game art direction.',
    ['marketing', 'ad', 'social graphic'],
  ),

  /* ---------------- Animation ---------------- */
  skill(
    'r6-animation',
    'R6 animations',
    'Animation',
    'Six-joint rig animation.',
    'R6 animates RootJoint, Neck, Left/Right Shoulder and Left/Right Hip. Keep rotation deltas moderate; R6 has no elbows or knees, so exaggerate torso and hip motion.',
    ['r6', 'r6 animation'],
  ),
  skill(
    'r15-animation',
    'R15 animations',
    'Animation',
    'Fifteen-joint rig with elbows and knees.',
    'R15 animates Waist, Neck, shoulders, elbows, hips and knees. Add secondary motion (head, waist) and offset elbows/knees for natural poses.',
    ['r15', 'r15 animation'],
  ),
  skill(
    'character-animation',
    'Character animations',
    'Animation',
    'Locomotion and action clips.',
    'Locomotion clips loop seamlessly (first pose == last pose) and use AnimationPriority.Core/Movement. Actions are one-shots with Action priority.',
    ['walk animation', 'run animation', 'idle animation', 'jump'],
  ),
  skill(
    'npc-animation',
    'NPC animations',
    'Animation',
    'Enemy and ambient NPC motion.',
    'NPC clips must read from a distance: bigger amplitude, clear anticipation, and a distinct attack tell.',
    ['npc animation', 'zombie animation'],
  ),
  skill(
    'weapon-animation',
    'Weapon animations',
    'Animation',
    'Hold, reload and fire cycles.',
    'Weapon clips keep the support hand planted, use a short recoil kick (2–3 frames) and a reload that returns exactly to the hold pose.',
    ['reload animation', 'shoot animation', 'weapon animation'],
  ),
  skill(
    'pet-animation',
    'Pet animations',
    'Animation',
    'Bounce, fly and celebrate.',
    'Pet clips are short, bouncy and loopable: a gentle bob plus tail/wing motion. Avoid large rotations on tiny rigs.',
    ['pet animation', 'dance animation', 'pet idle'],
  ),
  skill(
    'animation-export',
    'Animation export and implementation',
    'Animation',
    'KeyframeSequence files and Luau playback.',
    'A local KeyframeSequence has no published animation id. Export the KeyframeSequence, upload it in Studio (Animation Editor → Export), then set the resulting rbxassetid in the playback script.',
    ['export animation', 'animation id', 'keyframesequence', 'animation script'],
  ),
];

/* ------------------------------------------------------------------ */
/* Router                                                              */
/* ------------------------------------------------------------------ */

const TOOL_SKILL_MAP = {
  thumbnails: ['thumbnails', 'game-icons', 'ui-styling', 'promo-art'],
  icons: ['game-icons', 'logos', 'ui-styling'],
  gamepass: ['gamepass-art', 'logos', 'ui-styling'],
  textures: ['textures', 'materials'],
  models: ['modeling', 'roblox-ready', 'weapon-modeling'],
  weapons: ['weapon-modeling', 'modeling', 'roblox-ready', 'materials'],
  maps: ['environment', 'modeling', 'optimization'],
  characters: ['character-modeling', 'rigging', 'modeling'],
  pets: ['pet-modeling', 'rigging', 'modeling'],
  ui: ['screengui', 'ui-styling', 'responsive-ui', 'ui-animation'],
  scripts: ['luau', 'debugging', 'serverscript', 'security'],
  animations: ['character-animation', 'r15-animation', 'animation-export'],
  studio: ['studio-dev', 'luau', 'debugging', 'security'],
  chat: ['luau', 'studio-dev', 'debugging'],
};

export function selectSkills({ message = '', tool = 'chat', explicit = [], custom = [] } = {}) {
  const all = [...BUILT_IN_SKILLS, ...custom];
  const selected = new Map();
  const add = (id) => {
    const found = all.find((s) => s.id === id);
    if (found) selected.set(found.id, found);
  };
  (TOOL_SKILL_MAP[tool] || []).forEach(add);
  explicit.forEach(add);
  const text = String(message).toLowerCase();
  if (text.length) {
    for (const s of all) {
      if (s.keywords?.some((k) => text.includes(k.toLowerCase()))) add(s.id);
    }
  }
  if (!selected.size) ['luau', 'studio-dev'].forEach(add);
  return Array.from(selected.values()).slice(0, 12);
}

export function skillCatalog(custom = []) {
  return [...BUILT_IN_SKILLS, ...custom].map((s) => ({
    id: s.id,
    name: s.name,
    category: s.category,
    description: s.description,
    keywords: s.keywords,
    custom: !BUILT_IN_SKILLS.some((b) => b.id === s.id),
  }));
}
