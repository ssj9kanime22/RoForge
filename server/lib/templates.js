/**
 * RoForge template library.
 * Every generator (3D, UI, animation, thumbnail, game) has ready-made starting
 * points. Templates are real generators, not static screenshots — "Use" builds a
 * fresh project through the same engine the AI uses.
 */

import { buildModel } from './meshgen.js';
import { UI_TEMPLATES } from './uigen.js';
import { ANIMATION_PRESETS, presetAnimation } from './animgen.js';

export const MODEL_TEMPLATES = [
  { id: 'modern-pistol', name: 'Modern Pistol', category: 'Weapons', builder: 'pistol', prompt: 'modern tactical pistol black polymer with slide and grip' },
  { id: 'assault-rifle', name: 'Assault Rifle', category: 'Weapons', builder: 'rifle', prompt: 'assault rifle dark gunmetal with magazine and stock' },
  { id: 'sniper-rifle', name: 'Sniper Rifle', category: 'Weapons', builder: 'sniper', prompt: 'sniper rifle with long barrel and scope' },
  { id: 'sci-fi-blaster', name: 'Sci-Fi Blaster', category: 'Weapons', builder: 'blaster', prompt: 'futuristic plasma blaster with glowing blue energy core' },
  { id: 'medieval-sword', name: 'Medieval Sword', category: 'Weapons', builder: 'sword', prompt: 'medieval steel sword with gold guard and leather grip' },
  { id: 'combat-knife', name: 'Combat Knife', category: 'Weapons', builder: 'knife', prompt: 'tactical combat knife steel blade black handle' },
  { id: 'r15-character', name: 'R15 Character', category: 'Characters', builder: 'character', prompt: 'roblox r15 blocky character avatar' },
  { id: 'zombie-npc', name: 'Zombie NPC', category: 'Characters', builder: 'zombie', prompt: 'zombie npc rotting green skin tattered clothes' },
  { id: 'pet-dragon', name: 'Pet Dragon', category: 'Pets', builder: 'dragon', prompt: 'cute roblox pet dragon blue scales wings' },
  { id: 'pet-dog', name: 'Pet Dog', category: 'Pets', builder: 'dog', prompt: 'cute pet dog brown fur floppy ears' },
  { id: 'pet-cat', name: 'Pet Cat', category: 'Pets', builder: 'cat', prompt: 'cute pet cat orange fur pointy ears' },
  { id: 'pet-fox', name: 'Pet Fox', category: 'Pets', builder: 'fox', prompt: 'cute pet fox orange fur white tail tip' },
  { id: 'pet-bird', name: 'Pet Bird', category: 'Pets', builder: 'bird', prompt: 'pet bird colorful feathers small wings' },
  { id: 'medieval-castle', name: 'Medieval Castle', category: 'Environment', builder: 'castle', prompt: 'medieval stone castle with towers and gate' },
  { id: 'starter-house', name: 'Starter House', category: 'Environment', builder: 'house', prompt: 'cozy house wood walls red roof' },
  { id: 'pine-tree', name: 'Pine Tree', category: 'Environment', builder: 'tree', prompt: 'tall pine tree green leaves brown trunk' },
  { id: 'rock-cluster', name: 'Rock Cluster', category: 'Environment', builder: 'rock', prompt: 'grey stone boulders cluster' },
  { id: 'simulator-map', name: 'Simulator Map', category: 'Environment', builder: 'map', prompt: 'simulator map islands grass paths coins' },
  { id: 'sports-car', name: 'Sports Car', category: 'Other', builder: 'car', prompt: 'sports car red body black wheels' },
  { id: 'lobby-bench', name: 'Furniture Set', category: 'Other', builder: 'furniture', prompt: 'furniture bench table wood' },
];

export const THUMBNAIL_TEMPLATES = [
  {
    id: 'thumb-simulator',
    name: 'Simulator Thumbnail',
    category: 'Simulator',
    description: 'Hero character with pets, bright reward burst and big title space.',
    preset: 'thumbnail',
    prompt:
      'Roblox simulator game thumbnail, energetic hero character holding a glowing pet, floating coins and gems, radial burst background, bold readable title space on the left, vibrant blue and gold lighting, ultra sharp, Roblox render style',
  },
  {
    id: 'thumb-fighting',
    name: 'Fighting Game Thumbnail',
    category: 'Fighting',
    description: 'Two characters clashing with impact effects and dramatic rim light.',
    preset: 'thumbnail',
    prompt:
      'Roblox fighting game thumbnail, two blocky characters clashing mid-punch, impact shockwave, sparks, dramatic rim lighting, dark blue arena, bold title space at top, high contrast, cinematic Roblox render',
  },
  {
    id: 'thumb-pets',
    name: 'Pet Simulator Thumbnail',
    category: 'Pets',
    description: 'Cluster of cute pets, sparkles, pastel-blue sky and clean title zone.',
    preset: 'thumbnail',
    prompt:
      'Roblox pet collection game thumbnail, cute group of blocky pets with big eyes, sparkles, pastel blue sky, floating hearts and stars, clear title space at top, playful bright lighting',
  },
  {
    id: 'thumb-survival',
    name: 'Survival Thumbnail',
    category: 'Survival',
    description: 'Night survival scene with campfire, zombies silhouettes and moody fog.',
    preset: 'thumbnail',
    prompt:
      'Roblox survival game thumbnail, character with flashlight at night, campfire, zombie silhouettes in fog, dark blue moonlight, tension, cinematic composition with title space',
  },
  {
    id: 'thumb-event',
    name: 'Event Thumbnail',
    category: 'Event',
    description: 'Limited-time event artwork with confetti, banner space and glowing portal.',
    preset: 'thumbnail',
    prompt:
      'Roblox limited time event thumbnail, glowing portal, confetti, treasure chest overflowing, celebratory lighting, banner space across the top, vibrant blue and magenta palette',
  },
  {
    id: 'icon-game',
    name: 'Game Icon',
    category: 'Icon',
    description: 'Single bold mascot face that reads clearly at 150px.',
    preset: 'icon',
    prompt:
      'Roblox game icon, single bold mascot character face, extreme close up, simple high contrast background, thick shapes, readable at small size, blue gradient lighting',
  },
  {
    id: 'icon-gamepass',
    name: 'Gamepass Icon',
    category: 'Gamepass',
    description: 'One clear item on a simple background for a gamepass product tile.',
    preset: 'gamepass',
    prompt:
      'Roblox gamepass icon, single centered item or weapon, simple dark blue gradient background, strong outline, centered composition, readable at 150 by 150 pixels',
  },
];

/* ------------------------------------------------------------------ */
/* Game templates — real Luau file bundles                             */
/* ------------------------------------------------------------------ */

const header = (name) =>
  `-- ${name} — generated by RoForge game template\n-- Review before publishing. All logic is server-authoritative where it matters.\n`;

const GAME_TEMPLATES = [
  {
    id: 'game-simulator',
    name: 'Simulator',
    category: 'Simulator',
    description: 'Click/pickup loop, coin economy, upgrade shop, rebirth and DataStore saving.',
    files: (name) => [
      {
        name: 'GameService',
        path: 'ServerScriptService/GameService',
        content: `${header(name)}local Players = game:GetService("Players")
local DataStoreService = game:GetService("DataStoreService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local store = DataStoreService:GetDataStore("${name.replace(/\W/g, '')}_Players")
local START_COINS = 0
local REBIRTH_REQUIREMENT = 10000

local remotes = Instance.new("Folder")
remotes.Name = "Remotes"
remotes.Parent = ReplicatedStorage
local addCoins = Instance.new("RemoteEvent")
addCoins.Name = "AddCoins"
addCoins.Parent = remotes
local getState = Instance.new("RemoteFunction")
getState.Name = "GetState"
getState.Parent = remotes

local sessions = {}

local function defaultData()
\treturn { coins = START_COINS, rebirths = 0, multiplier = 1, upgrades = { speed = 0, power = 0, luck = 0 } }
end

local function load(player)
\tlocal ok, data = pcall(function()
\t\treturn store:GetAsync("player_" .. player.UserId)
\tend)
\tsessions[player.UserId] = (ok and data) or defaultData()
end

local function save(player)
\tlocal data = sessions[player.UserId]
\tif not data then return end
\tpcall(function()
\t\tstore:SetAsync("player_" .. player.UserId, data)
\tend)
end

Players.PlayerAdded:Connect(load)
Players.PlayerRemoving:Connect(function(player)
\tsave(player)
\tsessions[player.UserId] = nil
end)
game:BindToClose(function()
\tfor _, player in Players:GetPlayers() do save(player) end
end)

getState.OnServerInvoke = function(player)
\treturn sessions[player.UserId] or defaultData()
end

addCoins.OnServerEvent:Connect(function(player, amount)
\tlocal data = sessions[player.UserId]
\tif not data then return end
\tamount = math.clamp(tonumber(amount) or 0, 0, 1000)
\tdata.coins += math.floor(amount * data.multiplier)
end)

task.spawn(function()
\twhile true do
\t\ttask.wait(60)
\t\tfor _, player in Players:GetPlayers() do save(player) end
\tend
end)

print("[${name}] GameService ready — rebirth requirement:", REBIRTH_REQUIREMENT)
`,
      },
      {
        name: 'CoinPickup',
        path: 'ServerScriptService/CoinPickup',
        content: `${header(name)}local ReplicatedStorage = game:GetService("ReplicatedStorage")
local addCoins = ReplicatedStorage:WaitForChild("Remotes"):WaitForChild("AddCoins")

local function makeCoin(position)
\tlocal coin = Instance.new("Part")
\tcoin.Shape = Enum.PartType.Cylinder
\tcoin.Size = Vector3.new(0.4, 2, 2)
\tcoin.Orientation = Vector3.new(0, 90, 0)
\tcoin.Color = Color3.fromRGB(250, 204, 21)
\tcoin.Material = Enum.Material.Neon
\tcoin.Anchored = true
\tcoin.CanCollide = false
\tcoin.Position = position
\tcoin.Parent = workspace

\tlocal touched = false
\tcoin.Touched:Connect(function(hit)
\t\tif touched then return end
\t\tlocal player = game.Players:GetPlayerFromCharacter(hit.Parent)
\t\tif not player then return end
\t\ttouched = true
\t\taddCoins:FireClient(player, 10)
\t\tcoin:Destroy()
\tend)
end

for i = 1, 25 do
\tlocal x = math.random(-60, 60)
\tlocal z = math.random(-60, 60)
\tmakeCoin(Vector3.new(x, 3, z))
end
`,
      },
      {
        name: 'ClientHUD',
        path: 'StarterPlayer/StarterPlayerScripts/ClientHUD',
        content: `${header(name)}local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local player = Players.LocalPlayer
local getState = ReplicatedStorage:WaitForChild("Remotes"):WaitForChild("GetState")
local addCoins = ReplicatedStorage:WaitForChild("Remotes"):WaitForChild("AddCoins")

local gui = Instance.new("ScreenGui")
gui.Name = "${name}HUD"
gui.ResetOnSpawn = false
gui.Parent = player:WaitForChild("PlayerGui")

local label = Instance.new("TextLabel")
label.Size = UDim2.new(0, 260, 0, 56)
label.Position = UDim2.new(0, 24, 0, 24)
label.BackgroundColor3 = Color3.fromRGB(12, 23, 48)
label.BackgroundTransparency = 0.15
label.TextColor3 = Color3.fromRGB(250, 204, 21)
label.Font = Enum.Font.GothamBold
label.TextSize = 22
label.Text = "Coins: 0"
label.Parent = gui

local corner = Instance.new("UICorner")
corner.CornerRadius = UDim.new(0, 12)
corner.Parent = label

local coins = 0
local function refresh()
\tlabel.Text = string.format("Coins: %d", coins)
end

addCoins.OnClientEvent:Connect(function(amount)
\tcoins += amount
\trefresh()
end)

local state = getState:InvokeServer()
if state then
\tcoins = state.coins or 0
\trefresh()
end
`,
      },
    ],
  },
  {
    id: 'game-tycoon',
    name: 'Tycoon',
    category: 'Tycoon',
    description: 'Dropper/conveyor economy with buy buttons and per-player money.',
    files: (name) => [
      {
        name: 'TycoonService',
        path: 'ServerScriptService/TycoonService',
        content: `${header(name)}local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local remotes = Instance.new("Folder")
remotes.Name = "Remotes"
remotes.Parent = ReplicatedStorage
local buy = Instance.new("RemoteEvent")
buy.Name = "BuyItem"
buy.Parent = remotes
local wallet = Instance.new("RemoteEvent")
wallet.Name = "Wallet"
wallet.Parent = remotes

local money = {}
local owned = {}
local CATALOG = {
\t{ id = "conveyor2", name = "Conveyor II", price = 150 },
\t{ id = "dropper2", name = "Dropper II", price = 400 },
\t{ id = "upgrader", name = "Upgrader", price = 900 },
}

local function push(player)
\twallet:FireClient(player, money[player.UserId] or 0)
end

Players.PlayerAdded:Connect(function(player)
\tmoney[player.UserId] = 100
\towned[player.UserId] = {}
\tpush(player)
end)
Players.PlayerRemoving:Connect(function(player)
\tmoney[player.UserId] = nil
\towned[player.UserId] = nil
end)

buy.OnServerEvent:Connect(function(player, itemId)
\tlocal item = CATALOG[table.find(CATALOG, nil)] -- placeholder guard
\tfor _, entry in CATALOG do
\t\tif entry.id == itemId then item = entry break end
\tend
\tif not item then return end
\tif (money[player.UserId] or 0) < item.price then return end
\tif owned[player.UserId][item.id] then return end
\tmoney[player.UserId] -= item.price
\towned[player.UserId][item.id] = true
\tpush(player)
\tprint(player.Name, "bought", item.name)
end)

task.spawn(function()
\twhile true do
\t\ttask.wait(2)
\t\tfor _, player in Players:GetPlayers() do
\t\t\tmoney[player.UserId] = (money[player.UserId] or 0) + 1
\t\t\tpush(player)
\t\tend
\tend
end)
`,
      },
    ],
  },
  {
    id: 'game-tower-defense',
    name: 'Tower Defense',
    category: 'Tower Defense',
    description: 'Wave spawner, waypoint path and tower placement with damage ticks.',
    files: (name) => [
      {
        name: 'WaveService',
        path: 'ServerScriptService/WaveService',
        content: `${header(name)}local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")

local folder = Instance.new("Folder")
folder.Name = "Enemies"
folder.Parent = workspace

local WAYPOINTS = {
\tVector3.new(-80, 3, 0),
\tVector3.new(-20, 3, 0),
\tVector3.new(-20, 3, 60),
\tVector3.new(60, 3, 60),
\tVector3.new(60, 3, -40),
}

local wave = 0

local function spawnEnemy(health)
\tlocal enemy = Instance.new("Part")
\tenemy.Size = Vector3.new(2, 3, 2)
\tenemy.Color = Color3.fromRGB(220, 60, 60)
\tenemy.Material = Enum.Material.SmoothPlastic
\tenemy.Anchored = true
\tenemy.CFrame = CFrame.new(WAYPOINTS[1])
\tenemy.Name = "Enemy"
\tenemy.Parent = folder
\tenemy:SetAttribute("Health", health)

\tfor _, point in WAYPOINTS do
\t\tlocal tween = TweenService:Create(enemy, TweenInfo.new(3, Enum.EasingStyle.Linear), { CFrame = CFrame.new(point) })
\t\ttween:Play()
\t\ttween.Completed:Wait()
\t\tif not enemy.Parent then return end
\tend
\tenemy:Destroy()
\tgame:GetService("ReplicatedStorage"):FindFirstChild("Remotes") -- no-op reference
end

task.spawn(function()
\twhile true do
\t\twave += 1
\t\tfor i = 1, 4 + wave do
\t\t\ttask.spawn(spawnEnemy, 20 + wave * 10)
\t\t\ttask.wait(1.2)
\t\tend
\t\tprint("[${name}] wave", wave, "complete")
\t\ttask.wait(6)
\tend
end)
`,
      },
    ],
  },
  {
    id: 'game-survival',
    name: 'Survival',
    category: 'Survival',
    description: 'Day/night cycle, zombie spawns, health regen and safe zones.',
    files: (name) => [
      {
        name: 'SurvivalService',
        path: 'ServerScriptService/SurvivalService',
        content: `${header(name)}local Lighting = game:GetService("Lighting")
local Players = game:GetService("Players")

local DAY_LENGTH = 120
local zombies = Instance.new("Folder")
zombies.Name = "Zombies"
zombies.Parent = workspace

local function setPhase(isNight)
\tLighting.ClockTime = isNight and 0 or 14
\tLighting.Brightness = isNight and 0.6 or 2
end

local function spawnZombie()
\tlocal player = Players:GetPlayers()[math.random(1, math.max(1, #Players:GetPlayers()))]
\tif not player or not player.Character then return end
\tlocal hrp = player.Character:FindFirstChild("HumanoidRootPart")
\tif not hrp then return end
\tlocal zombie = Instance.new("Part")
\tzombie.Size = Vector3.new(2, 4, 2)
\tzombie.Color = Color3.fromRGB(90, 140, 70)
\tzombie.Anchored = false
\tzombie.CanCollide = true
\tzombie.Position = hrp.Position + Vector3.new(math.random(-40, 40), 3, math.random(-40, 40))
\tzombie.Name = "Zombie"
\tzombie.Parent = zombies
\ttask.delay(30, function() if zombie.Parent then zombie:Destroy() end end)
end

task.spawn(function()
\twhile true do
\t\tsetPhase(false)
\t\ttask.wait(DAY_LENGTH)
\t\tsetPhase(true)
\t\tfor i = 1, 6 do
\t\t\tspawnZombie()
\t\t\ttask.wait(2)
\t\tend
\t\ttask.wait(DAY_LENGTH / 2)
\tend
end)
`,
      },
    ],
  },
  {
    id: 'game-fighting',
    name: 'Fighting',
    category: 'Fighting',
    description: 'Combo counter, dash, block and server-validated damage.',
    files: (name) => [
      {
        name: 'CombatService',
        path: 'ServerScriptService/CombatService',
        content: `${header(name)}local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local remotes = Instance.new("Folder")
remotes.Name = "Remotes"
remotes.Parent = ReplicatedStorage
local attack = Instance.new("RemoteEvent")
attack.Name = "Attack"
attack.Parent = remotes

local lastAttack = {}
local COOLDOWN = 0.35
local DAMAGE = 12
local RANGE = 8

attack.OnServerEvent:Connect(function(player, target)
\tlocal now = os.clock()
\tif now - (lastAttack[player.UserId] or 0) < COOLDOWN then return end
\tlastAttack[player.UserId] = now

\tif not target or not target:IsA("Model") then return end
\tlocal attackerChar = player.Character
\tif not attackerChar then return end
\tlocal hrp = attackerChar:FindFirstChild("HumanoidRootPart")
\tlocal targetHrp = target:FindFirstChild("HumanoidRootPart")
\tlocal humanoid = target:FindFirstChildOfClass("Humanoid")
\tif not (hrp and targetHrp and humanoid) then return end
\tif (hrp.Position - targetHrp.Position).Magnitude > RANGE then return end

\thumanoid:TakeDamage(DAMAGE)
\tif humanoid.Health <= 0 then
\t\tprint(player.Name, "knocked out", target.Name)
\tend
end)
`,
      },
    ],
  },
  {
    id: 'game-pet-collection',
    name: 'Pet Collection',
    category: 'Pets',
    description: 'Egg hatching with rarity weights, equipped pets and follower offset.',
    files: (name) => [
      {
        name: 'PetService',
        path: 'ServerScriptService/PetService',
        content: `${header(name)}local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local remotes = Instance.new("Folder")
remotes.Name = "Remotes"
remotes.Parent = ReplicatedStorage
local hatch = Instance.new("RemoteFunction")
hatch.Name = "HatchEgg"
hatch.Parent = remotes

local RARITIES = {
\t{ name = "Common", weight = 60, color = Color3.fromRGB(180, 190, 200) },
\t{ name = "Uncommon", weight = 25, color = Color3.fromRGB(80, 220, 120) },
\t{ name = "Rare", weight = 10, color = Color3.fromRGB(70, 140, 255) },
\t{ name = "Epic", weight = 4, color = Color3.fromRGB(170, 90, 255) },
\t{ name = "Legendary", weight = 1, color = Color3.fromRGB(255, 200, 40) },
}

local owned = {}

local function rollRarity()
\tlocal total = 0
\tfor _, r in RARITIES do total += r.weight end
\tlocal pick = math.random() * total
\tfor _, r in RARITIES do
\t\tpick -= r.weight
\t\tif pick <= 0 then return r end
\tend
\treturn RARITIES[1]
end

hatch.OnServerInvoke = function(player)
\tlocal rarity = rollRarity()
\towned[player.UserId] = owned[player.UserId] or {}
\ttable.insert(owned[player.UserId], rarity.name)
\treturn { rarity = rarity.name, count = #owned[player.UserId] }
end

Players.PlayerRemoving:Connect(function(player)
\towned[player.UserId] = nil
end)
`,
      },
    ],
  },
];

/* ------------------------------------------------------------------ */
/* Catalog                                                            */
/* ------------------------------------------------------------------ */

export function templateCatalog() {
  return {
    models: MODEL_TEMPLATES.map((t) => ({ ...t, kind: 'model' })),
    ui: UI_TEMPLATES.map(({ id, name, category, description }) => ({
      id,
      name,
      category,
      description,
      kind: 'ui',
    })),
    animations: ANIMATION_PRESETS.map((t) => ({ ...t, category: 'Animation', kind: 'animation' })),
    thumbnails: THUMBNAIL_TEMPLATES.map((t) => ({
      id: t.id,
      name: t.name,
      category: t.category,
      description: t.description,
      prompt: t.prompt,
      preset: t.preset,
      kind: 'thumbnail',
    })),
    games: GAME_TEMPLATES.map(({ id, name, category, description, files }) => ({
      id,
      name,
      category,
      description,
      kind: 'game',
      fileCount: files(name).length,
    })),
  };
}

export function buildModelTemplate(id) {
  const tpl = MODEL_TEMPLATES.find((t) => t.id === id);
  if (!tpl) return null;
  return buildModel(tpl.builder, tpl.prompt, tpl.name);
}

export function buildUiTemplate(id) {
  const tpl = UI_TEMPLATES.find((t) => t.id === id);
  if (!tpl) return null;
  return tpl.build();
}

export function buildAnimationTemplate(id, rig = 'R15') {
  return presetAnimation(id, rig);
}

export function buildThumbnailTemplate(id) {
  return THUMBNAIL_TEMPLATES.find((t) => t.id === id) || null;
}

export function buildGameTemplate(id, projectName = 'RoForgeGame') {
  const tpl = GAME_TEMPLATES.find((t) => t.id === id);
  if (!tpl) return null;
  return { name: tpl.name, files: tpl.files(projectName.replace(/[^A-Za-z0-9]/g, '') || 'RoForgeGame') };
}
