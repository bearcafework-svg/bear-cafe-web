export interface DiscordV2Emoji {
  id?: string;
  name?: string;
  animated?: boolean;
}

export interface DiscordV2Button {
  type: 2;
  style: 1 | 2 | 3 | 4 | 5;
  label?: string;
  emoji?: DiscordV2Emoji;
  custom_id?: string;
  url?: string;
  disabled?: boolean;
}

export interface DiscordV2ActionRow {
  type: 1;
  components: DiscordV2Button[];
}

export interface DiscordV2TextDisplay {
  type: 10;
  content: string;
}

export interface DiscordV2Thumbnail {
  type: 11;
  media: { url: string };
  description?: string;
}

export interface DiscordV2Section {
  type: 9;
  components: DiscordV2TextDisplay[];
  accessory?: DiscordV2Button | DiscordV2Thumbnail;
}

export interface DiscordV2MediaItem {
  media: { url: string };
  description?: string;
}

export interface DiscordV2MediaGallery {
  type: 12;
  items: DiscordV2MediaItem[];
}

export interface DiscordV2Separator {
  type: 14;
  divider?: boolean;
  spacing?: 1 | 2;
}

export interface DiscordV2Container {
  type: 17;
  accent_color?: number;
  components: DiscordV2Component[];
}

export type DiscordV2Component =
  | DiscordV2Container
  | DiscordV2Section
  | DiscordV2TextDisplay
  | DiscordV2MediaGallery
  | DiscordV2Separator
  | DiscordV2ActionRow
  | DiscordV2Button
  | DiscordV2Thumbnail;

export interface DiscordV2Payload {
  flags?: number;
  components: DiscordV2Component[];
}

export interface MinigameSample {
  vars: Record<string, string>;
  /** Optional simulated canvas card (for anti-copy typing / sentence builder games whose Discord attachment URLs expire) */
  canvasCard?: {
    label: string;
    text: string;
    hint?: string;
  };
  /** Optional override for MediaGallery image URL (e.g. flagcdn) */
  mediaUrl?: string;
  /** Optional index or label of correct button for fun interactive preview feedback */
  correctLabel?: string;
}

export interface KumaMinigamePreviewItem {
  number: number;
  icon: string;
  name: string;
  shortName: string;
  description: string;
  audioAttachment?: {
    filename: string;
    duration: string;
  };
  payload: DiscordV2Payload;
  samples: MinigameSample[];
}

const KUMA_INVITE_URL =
  'https://discord.com/oauth2/authorize?client_id=1538896195253178409&permissions=8&scope=bot%20applications.commands';

const REWARD_AND_INVITE_ROW: DiscordV2ActionRow = {
  type: 1,
  components: [
    {
      style: 1,
      type: 2,
      label: '︲รางวัล: 10 แต้ม',
      emoji: {
        id: '1520439075100688614',
        name: 'strawberryv2',
        animated: false,
      },
      custom_id: 'preview_reward',
      disabled: true,
    },
    {
      type: 2,
      style: 5,
      label: '︲เชิญบอทฟรี',
      emoji: {
        id: '1578903645888708818',
        name: '19097stary',
        animated: true,
      },
      url: KUMA_INVITE_URL,
    },
  ],
};

/**
 * Real Discord Components V2 payloads from `bearcafe-bot/components-json/kuma/minigames/`
 * paired with realistic Thai/English preview samples.
 */
export const KUMA_MINIGAME_PREVIEWS: KumaMinigamePreviewItem[] = [
  {
    number: 1,
    icon: '🔢',
    name: 'สุ่มโจทย์คณิตศาสตร์',
    shortName: 'คิดเลขเร็ว',
    description: 'แข่งคิดเลขไวในห้องแชท ใครพิมพ์คำตอบถูกคนแรกรับแต้มทันที',
    payload: {
      flags: 32768,
      components: [
        {
          type: 17,
          components: [
            {
              type: 10,
              content:
                '### <a:bearface:1578424936374992998>︲__` 𝖦𝖺𝗆𝖾 ₊ สุ่มโจทย์คณิตฯ 𓂃 `__\n# `{wordOrQuestion}`\n-# - ระดับ: {level}',
            },
            { type: 14, divider: false, spacing: 1 },
            REWARD_AND_INVITE_ROW,
          ],
        },
      ],
    },
    samples: [
      { vars: { wordOrQuestion: '24 × 3 - 15 = ?', level: 'ง่าย' } },
      { vars: { wordOrQuestion: '128 ÷ 4 + 19 = ?', level: 'ปานกลาง' } },
      { vars: { wordOrQuestion: '(17 + 13) × 4 = ?', level: 'ง่าย' } },
    ],
  },
  {
    number: 2,
    icon: '🕵️',
    name: 'ทายคำจากคำใบ้',
    shortName: 'ทายคำใบ้',
    description: 'อ่านคำใบ้ปริศนาแล้วช่วยกันทายคำตอบให้ไวที่สุด',
    payload: {
      flags: 32768,
      components: [
        {
          type: 17,
          components: [
            {
              type: 10,
              content:
                '### <a:bearface:1578424936374992998>︲__` 𝖦𝖺𝗆𝖾 ₊ ทายคำจากคำใบ้ 𓂃 `__\n# {hint1}\n# {hint2}\n# {hint3}\n-# - ระดับ: ง่าย',
            },
            { type: 14, divider: false, spacing: 1 },
            REWARD_AND_INVITE_ROW,
          ],
        },
      ],
    },
    samples: [
      {
        vars: {
          hint1: '1. เป็นเครื่องดื่มยอดฮิตในคาเฟ่',
          hint2: '2. มีฟองนมนุ่มๆ ด้านบน',
          hint3: '3. ชื่อขึ้นต้นด้วย "ลา..."',
        },
      },
      {
        vars: {
          hint1: '1. เป็นสัตว์เลี้ยงลูกด้วยนมตัวอ้วนกลม',
          hint2: '2. ชอบกินน้ำผึ้งและปลาแซลมอน',
          hint3: '3. เป็นมาสคอตของ Bear Café',
        },
      },
    ],
  },
  {
    number: 3,
    icon: '🔊',
    name: 'ฟังเสียงแล้วพิมพ์ตอบ (ไทย)',
    shortName: 'ฟังเสียงไทย',
    description: 'กดฟังคลิปเสียงภาษาไทยแล้วพิมพ์คำที่ได้ยินให้ถูกต้อง',
    audioAttachment: {
      filename: 'kuma-voice-th.mp3',
      duration: '0:03',
    },
    payload: {
      flags: 32768,
      components: [
        {
          type: 17,
          components: [
            {
              type: 10,
              content:
                '### <a:bearface:1578424936374992998>︲__` 𝖦𝖺𝗆𝖾 ₊ ฟังเสียงแล้วพิมพ์ตอบ (ไทย) 𓂃 `__\n# 🔊 จงฟังไฟล์เสียงในข้อความด้านบน แล้วพิมพ์คำตอบภาษาไทยให้ถูกต้อง',
            },
            { type: 14, divider: false, spacing: 1 },
            REWARD_AND_INVITE_ROW,
          ],
        },
      ],
    },
    samples: [{ vars: {} }],
  },
  {
    number: 4,
    icon: '🎧',
    name: 'ฟังเสียงแล้วพิมพ์ตอบ (อังกฤษ)',
    shortName: 'ฟังเสียง ENG',
    description: 'ฝึกทักษะ Listening ภาษาอังกฤษพร้อมเก็บแต้มสนุกๆ',
    audioAttachment: {
      filename: 'kuma-voice-en.mp3',
      duration: '0:02',
    },
    payload: {
      flags: 32768,
      components: [
        {
          type: 17,
          components: [
            {
              type: 10,
              content:
                '### <a:bearface:1578424936374992998>︲__` 𝖦𝖺𝗆𝖾 ₊ ฟังเสียงแล้วพิมพ์ตอบ (อังกฤษ) 𓂃 `__\n# 🔊 จงฟังไฟล์เสียงในข้อความด้านบน แล้วพิมพ์คำตอบภาษาอังกฤษให้ถูกต้อง',
            },
            { type: 14, divider: false, spacing: 1 },
            REWARD_AND_INVITE_ROW,
          ],
        },
      ],
    },
    samples: [{ vars: {} }],
  },
  {
    number: 5,
    icon: '⚡',
    name: 'พิมพ์คำต่อไปนี้ (ไทย)',
    shortName: 'พิมพ์ไวไทย',
    description: 'วัดความเร็วในการพิมพ์ภาษาไทยให้เป๊ะทุกตัวอักษร (ภาพกันก๊อปวาง)',
    payload: {
      flags: 32768,
      components: [
        {
          type: 17,
          components: [
            {
              type: 10,
              content:
                '### <a:bearface:1578424936374992998>︲__` 𝖦𝖺𝗆𝖾 ₊ พิมพ์คำต่อไปนี้ (ไทย) 𓂃 `__',
            },
            {
              type: 12,
              items: [{ media: { url: 'canvas://typing-th' } }],
            },
            { type: 14, divider: false, spacing: 1 },
            REWARD_AND_INVITE_ROW,
          ],
        },
      ],
    },
    samples: [
      {
        vars: {},
        canvasCard: {
          label: 'พิมพ์คำนี้ให้ไวที่สุด',
          text: 'คาราเมลมัคคิอาโต้',
          hint: 'พิมพ์ตอบในแชทได้เลย (กันก๊อปวาง)',
        },
      },
      {
        vars: {},
        canvasCard: {
          label: 'พิมพ์คำนี้ให้ไวที่สุด',
          text: 'ชมพูพันธุ์ทิพย์',
          hint: 'พิมพ์ตอบในแชทได้เลย (กันก๊อปวาง)',
        },
      },
    ],
  },
  {
    number: 6,
    icon: '⌨️',
    name: 'พิมพ์คำต่อไปนี้ (อังกฤษ)',
    shortName: 'พิมพ์ไว ENG',
    description: 'แข่งพิมพ์คำศัพท์ภาษาอังกฤษไวที่สุดในเซิร์ฟเวอร์',
    payload: {
      flags: 32768,
      components: [
        {
          type: 17,
          components: [
            {
              type: 10,
              content:
                '### <a:bearface:1578424936374992998>︲__` 𝖦𝖺𝗆𝖾 ₊ พิมพ์คำต่อไปนี้ (อังกฤษ) 𓂃 `__',
            },
            {
              type: 12,
              items: [{ media: { url: 'canvas://typing-en' } }],
            },
            { type: 14, divider: false, spacing: 1 },
            REWARD_AND_INVITE_ROW,
          ],
        },
      ],
    },
    samples: [
      {
        vars: {},
        canvasCard: {
          label: 'TYPE THIS WORD FAST',
          text: 'Cappuccino',
          hint: 'Type the exact word in chat',
        },
      },
      {
        vars: {},
        canvasCard: {
          label: 'TYPE THIS WORD FAST',
          text: 'Serendipity',
          hint: 'Type the exact word in chat',
        },
      },
    ],
  },
  {
    number: 7,
    icon: '🌐',
    name: 'ทายคำแปลภาษาไทย',
    shortName: 'แปล TH → EN',
    description: 'เห็นคำศัพท์ภาษาไทยแล้วรีบกดเลือกคำแปลภาษาอังกฤษให้ถูกต้อง',
    payload: {
      flags: 32768,
      components: [
        {
          type: 17,
          components: [
            {
              type: 10,
              content:
                '### <a:bearface:1578424936374992998>︲__` 𝖦𝖺𝗆𝖾 ₊ ทายคำแปลภาษาไทย 𓂃 `__\n# {wordOrQuestion}',
            },
            { type: 14, spacing: 1, divider: false },
            {
              type: 1,
              components: [
                { style: 1, type: 2, label: '{opt1}', custom_id: 'opt_1' },
                { style: 4, type: 2, label: '{opt2}', custom_id: 'opt_2' },
                { style: 3, type: 2, label: '{opt3}', custom_id: 'opt_3' },
              ],
            },
            REWARD_AND_INVITE_ROW,
          ],
        },
      ],
    },
    samples: [
      {
        vars: {
          wordOrQuestion: 'ความอบอุ่น',
          opt1: 'Warmth',
          opt2: 'Thunder',
          opt3: 'Shadow',
        },
        correctLabel: 'Warmth',
      },
      {
        vars: {
          wordOrQuestion: 'ผีเสื้อ',
          opt1: 'Dragonfly',
          opt2: 'Butterfly',
          opt3: 'Firefly',
        },
        correctLabel: 'Butterfly',
      },
    ],
  },
  {
    number: 8,
    icon: '📖',
    name: 'ทายคำแปลภาษาอังกฤษ',
    shortName: 'แปล EN → TH',
    description: 'เห็นคำศัพท์ภาษาอังกฤษแล้วรีบกดเลือกคำแปลภาษาไทย',
    payload: {
      flags: 32768,
      components: [
        {
          type: 17,
          components: [
            {
              type: 10,
              content:
                '### <a:bearface:1578424936374992998>︲__` 𝖦𝖺𝗆𝖾 ₊ ทายคำแปลภาษาอังกฤษ 𓂃 `__\n# {wordOrQuestion}',
            },
            { type: 14, spacing: 1, divider: false },
            {
              type: 1,
              components: [
                { style: 1, type: 2, label: '︲{opt1}', custom_id: 'opt_1' },
                { style: 4, type: 2, label: '︲{opt2}', custom_id: 'opt_2' },
                { style: 3, type: 2, label: '︲{opt3}', custom_id: 'opt_3' },
              ],
            },
            REWARD_AND_INVITE_ROW,
          ],
        },
      ],
    },
    samples: [
      {
        vars: {
          wordOrQuestion: 'Cozy',
          opt1: 'อบอุ่นสบาย',
          opt2: 'รวดเร็ว',
          opt3: 'เสียงดัง',
        },
        correctLabel: '︲อบอุ่นสบาย',
      },
      {
        vars: {
          wordOrQuestion: 'Adventure',
          opt1: 'การนอนหลับ',
          opt2: 'การผจญภัย',
          opt3: 'การทำอาหาร',
        },
        correctLabel: '︲การผจญภัย',
      },
    ],
  },
  {
    number: 9,
    icon: '🔗',
    name: 'เกมต่อคำ',
    shortName: 'ต่อคำ',
    description: 'เลือกคำที่ต่อท้ายคำตั้งต้นได้ถูกต้องและมีความหมาย สนุกได้ทั้งห้อง',
    payload: {
      flags: 32768,
      components: [
        {
          type: 17,
          components: [
            {
              type: 10,
              content:
                '### <a:bearface:1578424936374992998>︲__` 𝖦𝖺𝗆𝖾 ₊ เกมต่อคำ 𓂃 `__\n# {wordOrQuestion}',
            },
            { type: 14, spacing: 1, divider: false },
            {
              type: 1,
              components: [
                { style: 1, type: 2, label: '︲{opt1}', custom_id: 'opt_1' },
                { style: 4, type: 2, label: '︲{opt2}', custom_id: 'opt_2' },
                { style: 3, type: 2, label: '︲{opt3}', custom_id: 'opt_3' },
              ],
            },
            REWARD_AND_INVITE_ROW,
          ],
        },
      ],
    },
    samples: [
      {
        vars: {
          wordOrQuestion: 'กาแฟ → แฟ...',
          opt1: 'แฟชั่น',
          opt2: 'รถยนต์',
          opt3: 'ภูเขา',
        },
        correctLabel: '︲แฟชั่น',
      },
      {
        vars: {
          wordOrQuestion: 'สายลม → ลม...',
          opt1: 'ขนมปัง',
          opt2: 'ลมหนาว',
          opt3: 'ทะเล',
        },
        correctLabel: '︲ลมหนาว',
      },
    ],
  },
  {
    number: 10,
    icon: '⚖️',
    name: 'จริงหรือเท็จ',
    shortName: 'จริง/เท็จ',
    description: 'ทายความรู้รอบตัวและเกร็ดน่ารู้ว่าจริงหรือหลอก',
    payload: {
      flags: 32768,
      components: [
        {
          type: 17,
          components: [
            {
              type: 10,
              content:
                '### <a:bearface:1578424936374992998>︲__` 𝖦𝖺𝗆𝖾 ₊ จริงหรือเท็จ 𓂃 `__\n# {wordOrQuestion}',
            },
            { type: 14, spacing: 1, divider: false },
            {
              type: 1,
              components: [
                { style: 3, type: 2, label: 'จริง', custom_id: 'tf_true' },
                { style: 4, type: 2, label: 'เท็จ', custom_id: 'tf_false' },
              ],
            },
            REWARD_AND_INVITE_ROW,
          ],
        },
      ],
    },
    samples: [
      {
        vars: { wordOrQuestion: 'หมึกยักษ์มีหัวใจทั้งหมด 3 ดวง' },
        correctLabel: 'จริง',
      },
      {
        vars: { wordOrQuestion: 'ดาวศุกร์หมุนรอบตัวเองตามเข็มนาฬิกา' },
        correctLabel: 'จริง',
      },
      {
        vars: { wordOrQuestion: 'เพนกวินสามารถบินได้ระยะทางสั้นๆ' },
        correctLabel: 'เท็จ',
      },
    ],
  },
  {
    number: 11,
    icon: '🧩',
    name: 'เรียงประโยคภาษาอังกฤษ',
    shortName: 'เรียงประโยค',
    description: 'กดปุ่มคำศัพท์ภาษาอังกฤษตามลำดับให้เป็นประโยคที่ถูกต้อง',
    payload: {
      flags: 32768,
      components: [
        {
          type: 17,
          components: [
            {
              type: 10,
              content:
                '### <a:bearface:1578424936374992998>︲__` 𝖦𝖺𝗆𝖾 ₊ เรียงประโยคภาษาอังกฤษ 𓂃 `__\n- ***Tips ʕ≧ᴥ≦ʔ** กดปุ่มคำศัพท์ด้านล่างตามลำดับให้ครบประโยค ใครต่อเสร็จคนแรกชนะ!*',
            },
            {
              type: 12,
              items: [{ media: { url: 'canvas://sentence-builder' } }],
            },
            { type: 14, spacing: 1, divider: false },
            {
              type: 1,
              components: [
                { style: 1, type: 2, label: '{w1}', custom_id: 'sb_0' },
                { style: 1, type: 2, label: '{w2}', custom_id: 'sb_1' },
                { style: 1, type: 2, label: '{w3}', custom_id: 'sb_2' },
                { style: 1, type: 2, label: '{w4}', custom_id: 'sb_3' },
              ],
            },
            REWARD_AND_INVITE_ROW,
          ],
        },
      ],
    },
    samples: [
      {
        vars: { w1: 'coffee', w2: 'I', w3: 'warm', w4: 'love' },
        canvasCard: {
          label: 'แปลว่า: ฉันชอบกาแฟอุ่นๆ',
          text: '____  ____  ____  ____',
          hint: 'เรียงลำดับคำด้านล่างให้ครบประโยค',
        },
      },
      {
        vars: { w1: 'cafe', w2: 'Welcome', w3: 'our', w4: 'to' },
        canvasCard: {
          label: 'แปลว่า: ยินดีต้อนรับสู่คาเฟ่ของเรา',
          text: '____  ____  ____  ____',
          hint: 'เรียงลำดับคำด้านล่างให้ครบประโยค',
        },
      },
    ],
  },
  {
    number: 12,
    icon: '🚩',
    name: 'ทายธงประเทศ',
    shortName: 'ทายธงชาติ',
    description: 'ดูภาพธงชาติแล้วกดเลือกชื่อประเทศให้ไวที่สุด',
    payload: {
      flags: 32768,
      components: [
        {
          type: 17,
          components: [
            {
              type: 10,
              content:
                '### <a:bearface:1578424936374992998>︲__` 𝖦𝖺𝗆𝖾 ₊ ธงในรูปนี้คือประเทศอะไร? 𓂃 `__\n- ***Tips ʕ≧ᴥ≦ʔ** เลือกทายชื่อประเทศจากภาพธงด้านบน ใครตอบถูกคนแรกชนะ!*',
            },
            {
              type: 12,
              items: [{ media: { url: 'https://flagcdn.com/w320/th.png' } }],
            },
            { type: 14, spacing: 1, divider: false },
            {
              type: 1,
              components: [
                { style: 1, type: 2, label: '{opt1}', custom_id: 'flag_0' },
                { style: 4, type: 2, label: '{opt2}', custom_id: 'flag_1' },
                { style: 3, type: 2, label: '{opt3}', custom_id: 'flag_2' },
              ],
            },
            REWARD_AND_INVITE_ROW,
          ],
        },
      ],
    },
    samples: [
      {
        vars: { opt1: 'ประเทศไทย', opt2: 'คอสตาริกา', opt3: 'นอร์เวย์' },
        mediaUrl: 'https://flagcdn.com/w320/th.png',
        correctLabel: 'ประเทศไทย',
      },
      {
        vars: { opt1: 'เกาหลีใต้', opt2: 'ญี่ปุ่น', opt3: 'บังกลาเทศ' },
        mediaUrl: 'https://flagcdn.com/w320/jp.png',
        correctLabel: 'ญี่ปุ่น',
      },
      {
        vars: { opt1: 'ฝรั่งเศส', opt2: 'เนเธอร์แลนด์', opt3: 'อิตาลี' },
        mediaUrl: 'https://flagcdn.com/w320/fr.png',
        correctLabel: 'ฝรั่งเศส',
      },
    ],
  },
  {
    number: 13,
    icon: '🧸',
    name: 'นับจำนวนอีโมจิ',
    shortName: 'นับอีโมจิ',
    description: 'ตาไวแค่ไหน! นับจำนวนอีโมจิเป้าหมายในตารางแล้วกดเลือกคำตอบ',
    payload: {
      flags: 32768,
      components: [
        {
          type: 17,
          components: [
            {
              type: 10,
              content:
                '### <a:bearface:1578424936374992998>︲__` 𝖦𝖺𝗆𝖾 ₊ นับจำนวนอีโมจิ 𓂃 `__\n- ***Tips ʕ≧ᴥ≦ʔ** ดูตารางอีโมจิด้านล่าง แล้วนับจำนวนของอีโมจิเป้าหมาย ใครตอบถูกคนแรกชนะ!*\n  - เป้าหมายที่ต้องนับ︰<:game_squirrel:1564990016885620827>\n# <:game_applebasket:1564990119084163204> <:game_leaf:1564990233152585800> <:game_squirrel:1564990016885620827> <:game_pie:1564990207877587065> <:game_latte:1564990179129692180>\n# <:game_squirrel:1564990016885620827> <:game_pine:1564990058375815189> <:game_pumpkin:1564990088465883146> <:game_snail:1564990257412440124> <:game_mushroom:1564990282133409902>\n# <:game_chestnut:1564989988712620113> <:game_squirrel:1564990016885620827> <:game_pie:1564990207877587065> <:game_leaf:1564990233152585800> <:game_latte:1564990179129692180>\n# <:game_pumpkin:1564990088465883146> <:game_applebasket:1564990119084163204> <:game_squirrel:1564990016885620827> <:game_pine:1564990058375815189> <:game_chestnut:1564989988712620113>',
            },
            { type: 14, spacing: 1, divider: false },
            {
              type: 1,
              components: [
                { style: 1, type: 2, label: '4', custom_id: 'cnt_0' },
                { style: 4, type: 2, label: '5', custom_id: 'cnt_1' },
                { style: 3, type: 2, label: '6', custom_id: 'cnt_2' },
              ],
            },
            REWARD_AND_INVITE_ROW,
          ],
        },
      ],
    },
    samples: [{ vars: {}, correctLabel: '4' }],
  },
  {
    number: 14,
    icon: '🧮',
    name: 'แก้สมการ & ลำดับคณิต',
    shortName: 'แก้สมการ',
    description: 'แก้สมการหาค่า x และเติมตัวเลขในลำดับอนุกรม (แบ่งระดับ ง่าย/ปานกลาง/ยาก)',
    payload: {
      flags: 32768,
      components: [
        {
          type: 17,
          components: [
            {
              type: 10,
              content:
                '### <a:bearface:1578424936374992998>︲__` 𝖦𝖺𝗆𝖾 ₊ แก้สมการ & ลำดับคณิต 𓂃 `__\n# `2x + 5 = 15  (x = ?)`\n-# - ระดับ: ง่าย',
            },
            { type: 14, spacing: 1, divider: false },
            REWARD_AND_INVITE_ROW,
          ],
        },
      ],
    },
    samples: [{ vars: {}, answer: '5' }],
  },
];
