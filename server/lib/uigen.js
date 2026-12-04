/**
 * RoForge UI Designer engine.
 *
 * A UI project is a JSON tree of Roblox GUI instances. The same tree powers:
 *  - the browser preview (rendered with HTML/CSS),
 *  - the exported Luau ScreenGui builder,
 *  - the .rbxmx GUI package.
 */

let counter = 0;
const uid = () => `n${++counter}`;

export const GUI_CLASSES = [
  'ScreenGui',
  'Frame',
  'ScrollingFrame',
  'TextLabel',
  'TextButton',
  'ImageLabel',
  'ImageButton',
];

export const FONTS = [
  'Gotham',
  'GothamMedium',
  'GothamBold',
  'GothamBlack',
  'SourceSans',
  'SourceSansBold',
  'Roboto',
  'RobotoMono',
  'Cartoon',
  'Code',
  'Fantasy',
  'Antique',
  'Arcade',
  'Bangers',
  'Creepster',
  'DenkOne',
  'Fondamento',
  'FredokaOne',
  'GrenzeGotisch',
  'IndieFlower',
  'JosefinSans',
  'Jura',
  'Kalam',
  'LuckiestGuy',
  'Merriweather',
  'Michroma',
  'Nunito',
  'Oswald',
  'PatrickHand',
  'PermanentMarker',
  'RobotoCondensed',
  'Sarpanch',
  'SciFi',
  'SpecialElite',
  'TitilliumWeb',
  'Ubuntu',
  'Unknown',
];

const hex = (c, fallback = '#0b1224') =>
  typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c) ? c.toLowerCase() : fallback;
const num = (v, f = 0) => (Number.isFinite(Number(v)) ? Number(v) : f);
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const pair = (v, fallback) =>
  Array.isArray(v) && v.length === 2 ? [+num(v[0]), +num(v[1])] : fallback;

export function node(cls, name, props = {}, children = []) {
  return {
    id: uid(),
    class: GUI_CLASSES.includes(cls) ? cls : 'Frame',
    name,
    props: {
      Position: pair(props.Position, [0, 0]),
      Size: pair(props.Size, [0.5, 400]),
      AnchorPoint: pair(props.AnchorPoint, [0, 0]),
      BackgroundColor3: hex(props.BackgroundColor3, '#101a33'),
      BackgroundTransparency: clamp01(num(props.BackgroundTransparency, 0)),
      BorderSizePixel: num(props.BorderSizePixel, 0),
      ClipsDescendants: Boolean(props.ClipsDescendants),
      Visible: props.Visible !== false,
      Text: props.Text ?? '',
      TextColor3: hex(props.TextColor3, '#e8efff'),
      TextSize: num(props.TextSize, 18),
      Font: FONTS.includes(props.Font) ? props.Font : 'Gotham',
      TextXAlignment: props.TextXAlignment || 'Center',
      TextYAlignment: props.TextYAlignment || 'Center',
      Image: props.Image || '',
      ZIndex: num(props.ZIndex, 1),
      Scrollable: props.Scrollable !== false,
      CanvasSize: pair(props.CanvasSize, [0, 0]),
      Layout: props.Layout || null,
      Corner: props.Corner ?? 0,
      Stroke: props.Stroke || null,
      Gradient: props.Gradient || null,
      Padding: props.Padding ?? 0,
      AspectRatio: props.AspectRatio ?? 0,
    },
    children,
  };
}

/* ------------------------------------------------------------------ */
/* Templates                                                           */
/* ------------------------------------------------------------------ */

const INK = '#050b18';
const PANEL = '#0c1730';
const CARD = '#132245';
const ACCENT = '#3b82f6';
const TEXT = '#e8efff';
const MUTED = '#8fa3c8';

function shell(name, title, body, { width = 0.62, height = 0.72 } = {}) {
  return node('ScreenGui', name, {}, [
    node('Frame', 'Backdrop', {
      Size: [1, 0],
      BackgroundColor3: INK,
      BackgroundTransparency: 0.45,
    }),
    node(
      'Frame',
      'Window',
      {
        Size: [width, 0],
        Position: [0.5, 0],
        AnchorPoint: [0.5, 0],
        BackgroundColor3: PANEL,
        BackgroundTransparency: 0.08,
        Corner: 18,
        Stroke: { Thickness: 1.5, Color: '#2f4d8f', Transparency: 0.2 },
        Gradient: { Color: ['#14294f', '#0a1428'], Rotation: 90 },
      },
      [
        node('Frame', 'Header', {
          Size: [1, 74],
          BackgroundColor3: '#101d3a',
          BackgroundTransparency: 0.1,
          Corner: 18,
        }, [
          node('TextLabel', 'Title', {
            Size: [0.6, 40],
            Position: [0.03, 0],
            BackgroundTransparency: 1,
            Text: title,
            TextSize: 26,
            Font: 'GothamBold',
            TextColor3: TEXT,
            TextXAlignment: 'Left',
          }),
          node('TextButton', 'Close', {
            Size: [0, 40],
            Position: [0.96, 0],
            AnchorPoint: [1, 0],
            BackgroundColor3: '#1b2b52',
            Text: '✕',
            TextSize: 20,
            Corner: 10,
          }),
        ]),
        node('Frame', 'Content', {
          Size: [0.94, 0.78],
          Position: [0.03, 0.13],
          BackgroundTransparency: 1,
        }, body),
      ],
    ),
  ]);
}

function card(name, props, children = []) {
  return node('Frame', name, {
    BackgroundColor3: CARD,
    BackgroundTransparency: 0.05,
    Corner: 14,
    Stroke: { Thickness: 1, Color: '#2a4478', Transparency: 0.45 },
    ...props,
  }, children);
}

export const UI_TEMPLATES = [
  {
    id: 'ui-shop',
    name: 'Simulator Shop',
    category: 'Shop',
    description: 'Tabbed shop with upgrade cards, prices and a purchase action.',
    build: () =>
      shell('SimulatorShop', 'Upgrades Shop', [
        node('ScrollingFrame', 'ItemList', {
          Size: [0.62, 1],
          BackgroundTransparency: 1,
          Scrollable: true,
          CanvasSize: [0, 720],
          Layout: { Type: 'UIListLayout', Padding: 12, FillDirection: 'Vertical' },
        }, ['Speed', 'Power', 'Luck', 'Rebirth'].map((label, i) =>
          card(`${label}Card`, { Size: [0.98, 120] }, [
            node('TextLabel', `${label}Title`, {
              Size: [0.5, 28],
              Position: [0.03, 10],
              BackgroundTransparency: 1,
              Text: label,
              TextSize: 22,
              Font: 'GothamBold',
              TextXAlignment: 'Left',
              TextColor3: TEXT,
            }),
            node('TextLabel', `${label}Desc`, {
              Size: [0.55, 22],
              Position: [0.03, 40],
              BackgroundTransparency: 1,
              Text: i === 3 ? 'Reset for a permanent multiplier' : `Increase ${label.toLowerCase()} permanently`,
              TextSize: 15,
              TextXAlignment: 'Left',
              TextColor3: MUTED,
            }),
            node('TextButton', `${label}Buy`, {
              Size: [0.3, 44],
              Position: [0.66, 38],
              BackgroundColor3: ACCENT,
              Text: `${(i + 1) * 250} Coins`,
              TextSize: 17,
              Font: 'GothamBold',
              Corner: 10,
              Stroke: { Thickness: 1, Color: '#7fb0ff', Transparency: 0.3 },
            }),
          ]),
        )),
        node('Frame', 'Sidebar', {
          Size: [0.34, 1],
          Position: [0.66, 0],
          BackgroundColor3: '#0e1c39',
          Corner: 14,
          BackgroundTransparency: 0.1,
        }, [
          node('TextLabel', 'CoinsLabel', {
            Size: [0.86, 28],
            Position: [0.07, 18],
            BackgroundTransparency: 1,
            Text: 'Coins: 0',
            TextSize: 20,
            Font: 'GothamBold',
            TextXAlignment: 'Left',
            TextColor3: '#facc15',
          }),
          node('TextLabel', 'RebirthLabel', {
            Size: [0.86, 24],
            Position: [0.07, 52],
            BackgroundTransparency: 1,
            Text: 'Rebirths: 0',
            TextSize: 16,
            TextXAlignment: 'Left',
            TextColor3: MUTED,
          }),
          node('TextButton', 'RebirthButton', {
            Size: [0.86, 50],
            Position: [0.07, 0.82],
            BackgroundColor3: '#7c3aed',
            Text: 'REBIRTH',
            TextSize: 18,
            Font: 'GothamBold',
            Corner: 12,
            Stroke: { Thickness: 1, Color: '#c4b5fd', Transparency: 0.35 },
          }),
        ]),
      ]),
  },
  {
    id: 'ui-inventory',
    name: 'Professional Inventory',
    category: 'Inventory',
    description: 'Grid inventory with search, rarity borders and item detail panel.',
    build: () =>
      shell('Inventory', 'Inventory', [
        node('Frame', 'Toolbar', {
          Size: [1, 54],
          BackgroundColor3: '#0e1c39',
          Corner: 12,
          BackgroundTransparency: 0.1,
        }, [
          node('TextBox', 'Search', {
            Size: [0.5, 38],
            Position: [0.015, 8],
            BackgroundColor3: '#0a1428',
            Text: 'Search items...',
            TextSize: 16,
            TextXAlignment: 'Left',
            Corner: 8,
          }),
          node('TextButton', 'SortButton', {
            Size: [0.2, 38],
            Position: [0.78, 8],
            BackgroundColor3: ACCENT,
            Text: 'Sort: Rarity',
            TextSize: 15,
            Corner: 8,
          }),
        ]),
        node('ScrollingFrame', 'Grid', {
          Size: [0.68, 0.86],
          Position: [0, 0.12],
          BackgroundTransparency: 1,
          Scrollable: true,
          CanvasSize: [0, 640],
          Layout: { Type: 'UIGridLayout', Padding: 10, CellSize: [110, 110] },
        }, Array.from({ length: 8 }).map((_, i) =>
          card(`Slot${i + 1}`, {
            Size: [110, 110],
            Stroke: { Thickness: 2, Color: i % 3 === 0 ? '#facc15' : '#3b82f6', Transparency: 0.2 },
          }, [
            node('ImageLabel', 'Icon', {
              Size: [0.8, 0.62],
              Position: [0.1, 0.08],
              BackgroundTransparency: 1,
              Image: '',
            }),
            node('TextLabel', 'Count', {
              Size: [0.9, 18],
              Position: [0.05, 0.8],
              BackgroundTransparency: 1,
              Text: `x${(i + 1) * 3}`,
              TextSize: 14,
              Font: 'GothamBold',
              TextColor3: TEXT,
            }),
          ]),
        )),
        card('Details', {
          Size: [0.28, 0.86],
          Position: [0.7, 0.12],
        }, [
          node('TextLabel', 'ItemName', {
            Size: [0.86, 28],
            Position: [0.07, 16],
            BackgroundTransparency: 1,
            Text: 'Select an item',
            TextSize: 20,
            Font: 'GothamBold',
            TextXAlignment: 'Left',
            TextColor3: TEXT,
          }),
          node('TextLabel', 'ItemDesc', {
            Size: [0.86, 120],
            Position: [0.07, 50],
            BackgroundTransparency: 1,
            Text: 'Item details appear here.',
            TextSize: 15,
            TextXAlignment: 'Left',
            TextYAlignment: 'Top',
            TextColor3: MUTED,
          }),
          node('TextButton', 'Equip', {
            Size: [0.86, 48],
            Position: [0.07, 0.86],
            BackgroundColor3: ACCENT,
            Text: 'EQUIP',
            TextSize: 18,
            Font: 'GothamBold',
            Corner: 10,
          }),
        ]),
      ]),
  },
  {
    id: 'ui-hud',
    name: 'Game HUD',
    category: 'HUD',
    description: 'Corner-anchored HUD with health, currency and ability slots.',
    build: () =>
      node('ScreenGui', 'GameHUD', { IgnoreGuiInset: true }, [
        card('PlayerCard', {
          Size: [0, 320],
          Position: [0.02, 0.03],
        }, [
          node('TextLabel', 'PlayerName', {
            Size: [0.9, 24],
            Position: [0.05, 10],
            BackgroundTransparency: 1,
            Text: 'Player',
            TextSize: 18,
            Font: 'GothamBold',
            TextXAlignment: 'Left',
            TextColor3: TEXT,
          }),
          node('Frame', 'HealthBack', {
            Size: [0.9, 16],
            Position: [0.05, 42],
            BackgroundColor3: '#1f2a44',
            Corner: 8,
          }, [
            node('Frame', 'HealthFill', {
              Size: [1, 1],
              BackgroundColor3: '#22c55e',
              Corner: 8,
              Gradient: { Color: ['#4ade80', '#16a34a'], Rotation: 90 },
            }),
          ]),
          node('TextLabel', 'HealthText', {
            Size: [0.9, 18],
            Position: [0.05, 62],
            BackgroundTransparency: 1,
            Text: '100 / 100',
            TextSize: 13,
            TextXAlignment: 'Left',
            TextColor3: MUTED,
          }),
        ]),
        card('Currency', {
          Size: [0, 200],
          Position: [0.98, 0.03],
          AnchorPoint: [1, 0],
        }, [
          node('TextLabel', 'Coins', {
            Size: [0.9, 26],
            Position: [0.05, 12],
            BackgroundTransparency: 1,
            Text: '0 Coins',
            TextSize: 20,
            Font: 'GothamBold',
            TextXAlignment: 'Left',
            TextColor3: '#facc15',
          }),
          node('TextLabel', 'Gems', {
            Size: [0.9, 22],
            Position: [0.05, 44],
            BackgroundTransparency: 1,
            Text: '0 Gems',
            TextSize: 17,
            TextXAlignment: 'Left',
            TextColor3: '#38bdf8',
          }),
        ]),
        node('Frame', 'AbilityBar', {
          Size: [0, 460],
          Position: [0.5, 0.94],
          AnchorPoint: [0.5, 1],
          BackgroundTransparency: 1,
        }, Array.from({ length: 5 }).map((_, i) =>
          card(`Slot${i + 1}`, {
            Size: [76, 76],
            Position: [i * 88, 0],
          }, [
            node('TextLabel', 'Key', {
              Size: [1, 20],
              Position: [0, 6],
              BackgroundTransparency: 1,
              Text: String(i + 1),
              TextSize: 16,
              Font: 'GothamBold',
              TextColor3: MUTED,
            }),
            node('TextLabel', 'Cooldown', {
              Size: [1, 24],
              Position: [0, 34],
              BackgroundTransparency: 1,
              Text: 'RDY',
              TextSize: 14,
              TextColor3: '#22c55e',
            }),
          ]),
        )),
      ]),
  },
  {
    id: 'ui-admin',
    name: 'Admin Panel',
    category: 'Admin',
    description: 'Player list, command console and audit log for moderators.',
    build: () =>
      shell('AdminPanel', 'Admin Panel', [
        card('Players', { Size: [0.3, 1] }, [
          node('TextLabel', 'PlayersTitle', {
            Size: [0.86, 24],
            Position: [0.07, 12],
            BackgroundTransparency: 1,
            Text: 'Players',
            TextSize: 18,
            Font: 'GothamBold',
            TextXAlignment: 'Left',
            TextColor3: TEXT,
          }),
          node('ScrollingFrame', 'PlayerList', {
            Size: [0.86, 0.8],
            Position: [0.07, 0.12],
            BackgroundTransparency: 1,
            Scrollable: true,
            CanvasSize: [0, 600],
            Layout: { Type: 'UIListLayout', Padding: 6, FillDirection: 'Vertical' },
          }, ['Builderman', 'Shedletsky', 'Guest'].map((p) =>
            node('TextButton', `Player_${p}`, {
              Size: [1, 40],
              BackgroundColor3: '#0e1c39',
              Text: p,
              TextSize: 15,
              TextXAlignment: 'Left',
              Corner: 8,
            }),
          )),
        ]),
        card('Console', { Size: [0.66, 1], Position: [0.32, 0] }, [
          node('TextLabel', 'ConsoleTitle', {
            Size: [0.9, 24],
            Position: [0.05, 12],
            BackgroundTransparency: 1,
            Text: 'Command console',
            TextSize: 18,
            Font: 'GothamBold',
            TextXAlignment: 'Left',
            TextColor3: TEXT,
          }),
          node('ScrollingFrame', 'Output', {
            Size: [0.9, 0.55],
            Position: [0.05, 0.12],
            BackgroundColor3: '#050b18',
            BackgroundTransparency: 0.2,
            Corner: 10,
            Scrollable: true,
            CanvasSize: [0, 400],
          }, [
            node('TextLabel', 'OutputText', {
              Size: [0.94, 380],
              Position: [0.03, 8],
              BackgroundTransparency: 1,
              Text: '[RoForge] Admin console ready.',
              TextSize: 14,
              Font: 'Code',
              TextXAlignment: 'Left',
              TextYAlignment: 'Top',
              TextColor3: '#7dd3fc',
            }),
          ]),
          node('TextBox', 'Command', {
            Size: [0.72, 42],
            Position: [0.05, 0.86],
            BackgroundColor3: '#0a1428',
            Text: 'command player args...',
            TextSize: 15,
            TextXAlignment: 'Left',
            Corner: 8,
          }),
          node('TextButton', 'Run', {
            Size: [0.16, 42],
            Position: [0.79, 0.86],
            BackgroundColor3: ACCENT,
            Text: 'Run',
            TextSize: 16,
            Font: 'GothamBold',
            Corner: 8,
          }),
        ]),
      ], { width: 0.78, height: 0.66 }),
  },
  {
    id: 'ui-rebirth',
    name: 'Rebirth Menu',
    category: 'Progression',
    description: 'Rebirth confirmation with multiplier preview and requirement list.',
    build: () =>
      shell('RebirthMenu', 'Rebirth', [
        card('Preview', { Size: [0.42, 1] }, [
          node('TextLabel', 'NextMultiplier', {
            Size: [0.9, 34],
            Position: [0.05, 20],
            BackgroundTransparency: 1,
            Text: 'x2.0 Multiplier',
            TextSize: 26,
            Font: 'GothamBlack',
            TextColor3: '#a855f7',
          }),
          node('TextLabel', 'Requirements', {
            Size: [0.9, 140],
            Position: [0.05, 70],
            BackgroundTransparency: 1,
            Text: 'Requires 10,000 Coins\nKeeps pets, resets upgrades',
            TextSize: 15,
            TextXAlignment: 'Left',
            TextYAlignment: 'Top',
            TextColor3: MUTED,
          }),
          node('TextButton', 'ConfirmRebirth', {
            Size: [0.9, 52],
            Position: [0.05, 0.84],
            BackgroundColor3: '#7c3aed',
            Text: 'REBIRTH NOW',
            TextSize: 19,
            Font: 'GothamBold',
            Corner: 12,
            Stroke: { Thickness: 1.5, Color: '#c4b5fd', Transparency: 0.3 },
          }),
        ]),
        card('Stats', { Size: [0.54, 1], Position: [0.44, 0] }, [
          node('TextLabel', 'StatsTitle', {
            Size: [0.9, 24],
            Position: [0.05, 16],
            BackgroundTransparency: 1,
            Text: 'Current progress',
            TextSize: 18,
            Font: 'GothamBold',
            TextXAlignment: 'Left',
            TextColor3: TEXT,
          }),
          node('TextLabel', 'StatsBody', {
            Size: [0.9, 200],
            Position: [0.05, 50],
            BackgroundTransparency: 1,
            Text: 'Coins: 0\nRebirths: 0\nMultiplier: x1.0\nBest Pet: None',
            TextSize: 16,
            TextXAlignment: 'Left',
            TextYAlignment: 'Top',
            TextColor3 = undefined,
          }),
        ]),
      ], { width: 0.6, height: 0.6 }),
  },
  {
    id: 'ui-trade',
    name: 'Trading Interface',
    category: 'Social',
    description: 'Two-sided trade window with offers, confirm state and timer.',
    build: () =>
      shell('TradingInterface', 'Trade', [
        card('YourOffer', { Size: [0.46, 0.82] }, [
          node('TextLabel', 'YourTitle', {
            Size: [0.9, 24],
            Position: [0.05, 12],
            BackgroundTransparency: 1,
            Text: 'Your offer',
            TextSize: 18,
            Font: 'GothamBold',
            TextXAlignment: 'Left',
            TextColor3: TEXT,
          }),
          node('ScrollingFrame', 'YourItems', {
            Size: [0.9, 0.72],
            Position: [0.05, 0.14],
            BackgroundTransparency: 1,
            Scrollable: true,
            CanvasSize: [0, 480],
            Layout: { Type: 'UIGridLayout', Padding: 8, CellSize: [86, 86] },
          }, Array.from({ length: 4 }).map((_, i) => card(`YourSlot${i + 1}`, { Size: [86, 86] }))),
        ]),
        card('TheirOffer', { Size: [0.46, 0.82], Position: [0.5, 0] }, [
          node('TextLabel', 'TheirTitle', {
            Size: [0.9, 24],
            Position: [0.05, 12],
            BackgroundTransparency: 1,
            Text: 'Their offer',
            TextSize: 18,
            Font: 'GothamBold',
            TextXAlignment: 'Left',
            TextColor3: TEXT,
          }),
          node('ScrollingFrame', 'TheirItems', {
            Size: [0.9, 0.72],
            Position: [0.05, 0.14],
            BackgroundTransparency: 1,
            Scrollable: true,
            CanvasSize: [0, 480],
            Layout: { Type: 'UIGridLayout', Padding: 8, CellSize: [86, 86] },
          }, Array.from({ length: 4 }).map((_, i) => card(`TheirSlot${i + 1}`, { Size: [86, 86] }))),
        ]),
        node('TextButton', 'AcceptTrade', {
          Size: [0.5, 52],
          Position: [0.25, 0.88],
          BackgroundColor3: '#16a34a',
          Text: 'ACCEPT TRADE',
          TextSize: 19,
          Font: 'GothamBold',
          Corner: 12,
        }),
      ], { width: 0.7, height: 0.66 }),
  },
  {
    id: 'ui-pets',
    name: 'Pet Collection',
    category: 'Collection',
    description: 'Pet index with equipped team slots and rarity filter.',
    build: () =>
      shell('PetCollection', 'Pet Collection', [
        node('Frame', 'Team', {
          Size: [1, 96],
          BackgroundColor3: '#0e1c39',
          Corner: 12,
          BackgroundTransparency: 0.1,
        }, Array.from({ length: 4 }).map((_, i) =>
          card(`TeamSlot${i + 1}`, {
            Size: [80, 80],
            Position: [12 + i * 90, 8],
            Stroke: { Thickness: 2, Color: '#3b82f6', Transparency: 0.25 },
          }),
        )),
        node('ScrollingFrame', 'PetGrid', {
          Size: [1, 0.78],
          Position: [0, 0.15],
          BackgroundTransparency: 1,
          Scrollable: true,
          CanvasSize: [0, 560],
          Layout: { Type: 'UIGridLayout', Padding: 10, CellSize: [96, 96] },
        }, Array.from({ length: 10 }).map((_, i) =>
          card(`Pet${i + 1}`, {
            Size: [96, 96],
            Stroke: { Thickness: 2, Color: i % 4 === 0 ? '#facc15' : '#2a4478', Transparency: 0.3 },
          }, [
            node('TextLabel', 'PetName', {
              Size: [0.92, 18],
              Position: [0.04, 0.76],
              BackgroundTransparency: 1,
              Text: `Pet ${i + 1}`,
              TextSize: 12,
              TextColor3: TEXT,
            }),
          ]),
        )),
      ]),
  },
  {
    id: 'ui-settings',
    name: 'Settings Menu',
    category: 'System',
    description: 'Settings rows with toggles, sliders and a reset action.',
    build: () =>
      shell('SettingsMenu', 'Settings', [
        node('ScrollingFrame', 'Rows', {
          Size: [1, 0.82],
          BackgroundTransparency: 1,
          Scrollable: true,
          CanvasSize: [0, 520],
          Layout: { Type: 'UIListLayout', Padding: 10, FillDirection: 'Vertical' },
        }, ['Music', 'Sound Effects', 'Shadows', 'Camera Shake', 'Show FPS'].map((label) =>
          card(`${label}Row`, { Size: [1, 64] }, [
            node('TextLabel', 'Label', {
              Size: [0.6, 24],
              Position: [0.03, 20],
              BackgroundTransparency: 1,
              Text: label,
              TextSize: 17,
              TextXAlignment: 'Left',
              TextColor3: TEXT,
            }),
            node('TextButton', 'Toggle', {
              Size: [0, 76],
              Position: [0.94, 0],
              AnchorPoint: [1, 0],
              BackgroundColor3: '#16a34a',
              Text: 'ON',
              TextSize: 15,
              Font: 'GothamBold',
              Corner: 20,
            }),
          ]),
        )),
        node('TextButton', 'ResetDefaults', {
          Size: [0.3, 44],
          Position: [0.03, 0.9],
          BackgroundColor3: '#334155',
          Text: 'Reset to defaults',
          TextSize: 15,
          Corner: 10,
        }),
      ], { width: 0.55, height: 0.7 }),
  },
];

/* ------------------------------------------------------------------ */
/* Normalisation of AI output                                          */
/* ------------------------------------------------------------------ */

export function normalizeLayout(raw, depth = 0) {
  if (!raw || typeof raw !== 'object' || depth > 8) return null;
  const cls = GUI_CLASSES.includes(raw.class) ? raw.class : 'Frame';
  const props = raw.props && typeof raw.props === 'object' ? raw.props : {};
  const children = Array.isArray(raw.children)
    ? raw.children.map((c) => normalizeLayout(c, depth + 1)).filter(Boolean).slice(0, 60)
    : [];
  const layout = props.Layout && typeof props.Layout === 'object'
    ? {
        Type: ['UIListLayout', 'UIGridLayout'].includes(props.Layout.Type) ? props.Layout.Type : 'UIListLayout',
        Padding: num(props.Layout.Padding, 8),
        CellSize: pair(props.Layout.CellSize, [100, 100]),
        FillDirection: ['Vertical', 'Horizontal'].includes(props.Layout.FillDirection)
          ? props.Layout.FillDirection
          : 'Vertical',
      }
    : null;
  return node(cls, String(raw.name || cls).slice(0, 40), {
    ...props,
    Layout: layout,
    Corner: num(props.Corner, 0),
    Stroke:
      props.Stroke && typeof props.Stroke === 'object'
        ? {
            Thickness: num(props.Stroke.Thickness, 1),
            Color: hex(props.Stroke.Color, '#3b82f6'),
            Transparency: clamp01(num(props.Stroke.Transparency, 0.3)),
          }
        : null,
    Gradient:
      props.Gradient && typeof props.Gradient === 'object'
        ? {
            Color: [
              hex(Array.isArray(props.Gradient.Color) ? props.Gradient.Color[0] : '#14294f', '#14294f'),
              hex(Array.isArray(props.Gradient.Color) ? props.Gradient.Color[1] : '#0a1428', '#0a1428'),
            ],
            Rotation: num(props.Gradient.Rotation, 90),
          }
        : null,
  }, children);
}

export function wrapInScreenGui(raw) {
  const normalized = normalizeLayout(raw);
  if (!normalized) throw new Error('AI returned an unusable UI layout.');
  if (normalized.class === 'ScreenGui') return normalized;
  return node('ScreenGui', 'GeneratedUI', {}, [normalized]);
}

export function countNodes(n) {
  return 1 + (n.children || []).reduce((sum, c) => sum + countNodes(c), 0);
}

export function flatten(n, out = []) {
  out.push(n);
  (n.children || []).forEach((c) => flatten(c, out));
  return out;
}

/* ------------------------------------------------------------------ */
/* Luau export                                                         */
/* ------------------------------------------------------------------ */

const rgb = (c) => {
  const v = hex(c);
  return `Color3.fromRGB(${parseInt(v.slice(1, 3), 16)}, ${parseInt(v.slice(3, 5), 16)}, ${parseInt(v.slice(5, 7), 16)})`;
};
const udim2 = (v) => `UDim2.new(${v[0]}, 0, ${v[1]}, 0)`;

function propsLuau(n, varName) {
  const p = n.props;
  const lines = [];
  const push = (k, v) => lines.push(`\t${varName}.${k} = ${v}`);
  push('Name', JSON.stringify(n.name));
  push('Position', udim2(p.Position));
  push('Size', udim2(p.Size));
  push('AnchorPoint', `Vector2.new(${p.AnchorPoint[0]}, ${p.AnchorPoint[1]})`);
  if (n.class !== 'ScreenGui') {
    push('BackgroundColor3', rgb(p.BackgroundColor3));
    push('BackgroundTransparency', p.BackgroundTransparency);
    push('BorderSizePixel', p.BorderSizePixel);
  }
  if (['Frame', 'ScrollingFrame'].includes(n.class)) push('ClipsDescendants', p.ClipsDescendants);
  if (['TextLabel', 'TextButton', 'TextBox'].includes(n.class)) {
    push('Text', JSON.stringify(p.Text));
    push('TextColor3', rgb(p.TextColor3));
    push('TextSize', p.TextSize);
    push('Font', `Enum.Font.${p.Font}`);
    push('TextXAlignment', `Enum.TextXAlignment.${p.TextXAlignment}`);
    push('TextYAlignment', `Enum.TextYAlignment.${p.TextYAlignment}`);
  }
  if (['ImageLabel', 'ImageButton'].includes(n.class)) push('Image', JSON.stringify(p.Image));
  if (n.class === 'ScrollingFrame') {
    push('ScrollBarThickness', 6);
    push('CanvasSize', udim2(p.CanvasSize));
    push('AutomaticCanvasSize', 'Enum.AutomaticSize.Y');
  }
  push('Visible', p.Visible);
  push('ZIndex', p.ZIndex);
  return lines.join('\n');
}

function modifiersLuau(n, varName) {
  const p = n.props;
  const out = [];
  if (p.Corner > 0) {
    out.push(
      `\tlocal corner_${varName} = Instance.new("UICorner")\n\tcorner_${varName}.CornerRadius = UDim.new(0, ${p.Corner})\n\tcorner_${varName}.Parent = ${varName}`,
    );
  }
  if (p.Stroke) {
    out.push(
      `\tlocal stroke_${varName} = Instance.new("UIStroke")\n\tstroke_${varName}.Thickness = ${p.Stroke.Thickness}\n\tstroke_${varName}.Color = ${rgb(p.Stroke.Color)}\n\tstroke_${varName}.Transparency = ${p.Stroke.Transparency}\n\tstroke_${varName}.Parent = ${varName}`,
    );
  }
  if (p.Gradient) {
    out.push(
      `\tlocal grad_${varName} = Instance.new("UIGradient")\n\tgrad_${varName}.Color = ColorSequence.new(${rgb(p.Gradient.Color[0])}, ${rgb(p.Gradient.Color[1])})\n\tgrad_${varName}.Rotation = ${p.Gradient.Rotation}\n\tgrad_${varName}.Parent = ${varName}`,
    );
  }
  if (p.Padding > 0) {
    out.push(
      `\tlocal pad_${varName} = Instance.new("UIPadding")\n\tpad_${varName}.PaddingTop = UDim.new(0, ${p.Padding})\n\tpad_${varName}.PaddingBottom = UDim.new(0, ${p.Padding})\n\tpad_${varName}.PaddingLeft = UDim.new(0, ${p.Padding})\n\tpad_${varName}.PaddingRight = UDim.new(0, ${p.Padding})\n\tpad_${varName}.Parent = ${varName}`,
    );
  }
  if (p.Layout) {
    if (p.Layout.Type === 'UIGridLayout') {
      out.push(
        `\tlocal layout_${varName} = Instance.new("UIGridLayout")\n\tlayout_${varName}.CellSize = UDim2.new(0, ${p.Layout.CellSize[0]}, 0, ${p.Layout.CellSize[1]})\n\tlayout_${varName}.CellPadding = UDim2.new(0, ${p.Layout.Padding}, 0, ${p.Layout.Padding})\n\tlayout_${varName}.Parent = ${varName}`,
      );
    } else {
      out.push(
        `\tlocal layout_${varName} = Instance.new("UIListLayout")\n\tlayout_${varName}.Padding = UDim.new(0, ${p.Layout.Padding})\n\tlayout_${varName}.FillDirection = Enum.FillDirection.${p.Layout.FillDirection}\n\tlayout_${varName}.Parent = ${varName}`,
      );
    }
  }
  if (p.AspectRatio > 0) {
    out.push(
      `\tlocal aspect_${varName} = Instance.new("UIAspectRatioConstraint")\n\taspect_${varName}.AspectRatio = ${p.AspectRatio}\n\taspect_${varName}.Parent = ${varName}`,
    );
  }
  return out.join('\n');
}

function buildLuau(n, parentVar, depth, out) {
  const varName = `v_${n.name.replace(/[^A-Za-z0-9]/g, '') || 'Node'}_${depth}_${Math.random().toString(36).slice(2, 6)}`;
  const instanceClass = n.class === 'ScreenGui' ? 'ScreenGui' : n.class === 'TextBox' ? 'TextBox' : n.class;
  out.push(
    `\tlocal ${varName} = Instance.new("${instanceClass}")\n${propsLuau(n, varName)}\n${modifiersLuau(n, varName)}\n\t${varName}.Parent = ${parentVar}`,
  );
  (n.children || []).forEach((child) => buildLuau(child, varName, depth + 1, out));
  return varName;
}

export function toLuau(ui, { includeController = true } = {}) {
  const out = [];
  const root = ui.class === 'ScreenGui' ? ui : node('ScreenGui', 'GeneratedUI', {}, [ui]);
  const lines = [];
  lines.push(`--!strict
-- ${root.name} — generated by RoForge UI Designer
-- Place this LocalScript in StarterPlayer/StarterPlayerScripts.
-- It builds the complete ScreenGui at runtime; no manual instance setup needed.

local Players = game:GetService("Players")
local TweenService = game:GetService("TweenService")
local player = Players.LocalPlayer
local playerGui = player:WaitForChild("PlayerGui")

local function build(): ScreenGui
${buildLuau(root, 'playerGui', 0, out).replace(/^\tlocal v_/, '\tlocal root = ') && out.join('\n\n')}
\troot.ResetOnSpawn = false
\treturn root
end

local gui = build()
`);
  if (includeController) {
    lines.push(`
-- ---------------------------------------------------------------------------
-- Wiring: hooks up every button/toggle created above.
-- ---------------------------------------------------------------------------
local function find(name: string): Instance?
\treturn gui:FindFirstChild(name, true)
end

for _, buttonName in { ${flatten(root)
      .filter((n) => n.class === 'TextButton')
      .map((n) => JSON.stringify(n.name))
      .join(', ')} } do
\tlocal button = find(buttonName)
\tif button and button:IsA("TextButton") then
\t\tbutton.Activated = nil
\t\tbutton.MouseButton1Click:Connect(function()
\t\t\tprint("[${root.name}] clicked:", buttonName)
\t\t\tTweenService:Create(button, TweenInfo.new(0.12), { BackgroundTransparency = 0.25 }):Play()
\t\t\ttask.delay(0.12, function()
\t\t\t\tTweenService:Create(button, TweenInfo.new(0.18), { BackgroundTransparency = button:GetAttribute("BaseTransparency") or 0 }):Play()
\t\t\tend)
\t\tend)
\tend
end

-- Open/close animation
local window = gui:FindFirstChild("Window", true) or gui:FindFirstChildWhichIsA("Frame")
if window and window:IsA("GuiObject") then
\twindow.BackgroundTransparency = 1
\tTweenService:Create(window, TweenInfo.new(0.28, Enum.EasingStyle.Quad), { BackgroundTransparency = 0.08 }):Play()
end
`);
  }
  return lines.join('\n');
}

export function toRbxmx(ui) {
  const root = ui.class === 'ScreenGui' ? ui : node('ScreenGui', 'GeneratedUI', {}, [ui]);
  let referent = 0;
  const item = (n) => {
    const id = referent++;
    const p = n.props;
    const children = (n.children || []).map(item).join('\n');
    const modifierItems = [];
    if (p.Corner > 0) {
      modifierItems.push(
        `<Item class="UICorner" referent="RBX${referent++}"><Properties><UDim name="CornerRadius"><S>0</S><O>${p.Corner}</O></UDim></Properties></Item>`,
      );
    }
    if (p.Stroke) {
      modifierItems.push(
        `<Item class="UIStroke" referent="RBX${referent++}"><Properties><float name="Thickness">${p.Stroke.Thickness}</float><Color3 name="Color">${rgbTuple(p.Stroke.Color)}</Color3><float name="Transparency">${p.Stroke.Transparency}</float></Properties></Item>`,
      );
    }
    if (p.Layout) {
      modifierItems.push(
        p.Layout.Type === 'UIGridLayout'
          ? `<Item class="UIGridLayout" referent="RBX${referent++}"><Properties><UDim2 name="CellSize"><XS>0</XS><XO>${p.Layout.CellSize[0]}</XO><YS>0</YS><YO>${p.Layout.CellSize[1]}</YO></UDim2><UDim2 name="CellPadding"><XS>0</XS><XO>${p.Layout.Padding}</XO><YS>0</YS><YO>${p.Layout.Padding}</YO></UDim2></Properties></Item>`
          : `<Item class="UIListLayout" referent="RBX${referent++}"><Properties><UDim name="Padding"><S>0</S><O>${p.Layout.Padding}</O></UDim></Properties></Item>`,
      );
    }
    const textProps = ['TextLabel', 'TextButton', 'TextBox'].includes(n.class)
      ? `<string name="Text">${escapeXml(p.Text)}</string><Color3 name="TextColor3">${rgbTuple(p.TextColor3)}</Color3><int name="TextSize">${p.TextSize}</int>`
      : '';
    return `<Item class="${n.class === 'TextBox' ? 'TextBox' : n.class}" referent="RBX${id}">
  <Properties>
    <string name="Name">${escapeXml(n.name)}</string>
    <UDim2 name="Position"><XS>${p.Position[0]}</XS><XO>0</XO><YS>${p.Position[1]}</YS><YO>0</YO></UDim2>
    <UDim2 name="Size"><XS>${p.Size[0]}</XS><XO>0</XO><YS>${p.Size[1]}</YS><YO>0</YO></UDim2>
    <Vector2 name="AnchorPoint"><X>${p.AnchorPoint[0]}</X><Y>${p.AnchorPoint[1]}</Y></Vector2>
    ${n.class === 'ScreenGui' ? '' : `<Color3 name="BackgroundColor3">${rgbTuple(p.BackgroundColor3)}</Color3><float name="BackgroundTransparency">${p.BackgroundTransparency}</float>`}
    ${textProps}
    <bool name="Visible">${p.Visible}</bool>
    <int name="ZIndex">${p.ZIndex}</int>
  </Properties>
${modifierItems.join('\n')}
${children}
</Item>`;
  };
  return `<roblox version="4">\n${item(root)}\n</roblox>`;
}

const rgbTuple = (c) => {
  const v = hex(c);
  return `<R>${(parseInt(v.slice(1, 3), 16) / 255).toFixed(4)}</R><G>${(parseInt(v.slice(3, 5), 16) / 255).toFixed(4)}</G><B>${(parseInt(v.slice(5, 7), 16) / 255).toFixed(4)}</B>`;
};

const escapeXml = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
