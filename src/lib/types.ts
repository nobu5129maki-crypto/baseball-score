export type Side = "first" | "second";
export type Half = "top" | "bottom";
export type Base = 1 | 2 | 3;
export type Dest = 1 | 2 | 3 | 4 | "out";

export type Position =
  | "P"
  | "C"
  | "1B"
  | "2B"
  | "3B"
  | "SS"
  | "LF"
  | "CF"
  | "RF"
  | "DH";

/** グラウンドに立つ守備位置（DH除く） */
export const FIELD_POSITIONS: Position[] = [
  "P",
  "C",
  "1B",
  "2B",
  "3B",
  "SS",
  "LF",
  "CF",
  "RF",
];

/** DH制の打順9枠（投手は打順外） */
export const DH_LINEUP_POSITIONS: Position[] = [
  "DH",
  "C",
  "1B",
  "2B",
  "3B",
  "SS",
  "LF",
  "CF",
  "RF",
];

export const POSITIONS: Position[] = [...FIELD_POSITIONS, "DH"];

/** DH制で打順外投手を交代するときの order */
export const PITCHER_ORDER = 0;

export const POSITION_LABELS: Record<Position, string> = {
  P: "ピッチャー",
  C: "キャッチャー",
  "1B": "ファースト",
  "2B": "セカンド",
  "3B": "サード",
  SS: "ショート",
  LF: "レフト",
  CF: "センター",
  RF: "ライト",
  DH: "指名打者",
};

export const POSITION_SHORT: Record<Position, string> = {
  P: "投",
  C: "捕",
  "1B": "一",
  "2B": "二",
  "3B": "三",
  SS: "遊",
  LF: "左",
  CF: "中",
  RF: "右",
  DH: "指",
};

/** スコアブック用の守備番号（1投〜9右）。DHは番号なしのため 0 */
export const POSITION_NUMBERS: Record<Position, number> = {
  P: 1,
  C: 2,
  "1B": 3,
  "2B": 4,
  "3B": 5,
  SS: 6,
  LF: 7,
  CF: 8,
  RF: 9,
  DH: 0,
};

export const SCOREBOARD_INNINGS = 12;

export type PitchKind = "ball" | "strike" | "foul";

/** ヒットの当たり方。アウトのゴロ／フライ／ライナーとは別に、安打側で持つ */
export type BattedBall = "ground" | "fly" | "line";

export type PlayResult =
  | "single"
  | "double"
  | "triple"
  | "homerun"
  | "strikeout"
  | "strikeout_looking"
  | "strikeout_swinging"
  | "dropped_third"
  | "walk"
  | "hbp"
  | "groundout"
  | "flyout"
  | "lineout"
  | "gidp"
  | "error"
  | "fielders_choice"
  | "sac_bunt"
  | "sac_fly"
  | "runner_hit"
  | "catcher_interference"
  | "offensive_interference"
  | "preceding_out"
  | "out_of_box"
  | "double_touch"
  | "thrown_bat"
  | "bunt_strikeout"
  | "batting_out_of_order";

export type RunnerMove = {
  playerId: string;
  from: 0 | 1 | 2 | 3;
  to: Dest;
};

export type PitchEvent = {
  id: string;
  seq: number;
  t: "pitch";
  kind: PitchKind;
};

export type PlayEvent = {
  id: string;
  seq: number;
  t: "play";
  result: PlayResult;
  moves: RunnerMove[];
  field?: Position;
  /** ヒットのゴロ／フライ／ライナー。古い試合には無い */
  batted?: BattedBall;
  /** 送球やこぼれ球がベンチなどに入り、ボールデッドになった */
  deadBall?: boolean;
  /** 打球を処理した野手。失策の field と別のとき（例: 遊ゴロを一塁が後逸） */
  fieldedBy?: Position;
  /** 盗塁・暴投・捕逸と一緒に付いた四球・三振・振り逃げ。戻すときは投球もまとめて消す */
  fromDelivery?: boolean;
};

/** 盗塁・暴投などの前に投げていた球。古い記録には無い */
export type DeliveredPitch = "ball" | "strike";

export type StealEvent = {
  id: string;
  seq: number;
  t: "steal";
  from: Base;
  to: Dest;
  pitch?: DeliveredPitch;
};

export type WpEvent = {
  id: string;
  seq: number;
  t: "wp";
  holdFirst?: boolean;
  pitch?: DeliveredPitch;
  /** 四球で進まない走者だけ。無いときは従来どおり全員が進む */
  moves?: RunnerMove[];
};
export type PbEvent = {
  id: string;
  seq: number;
  t: "pb";
  holdFirst?: boolean;
  pitch?: DeliveredPitch;
  moves?: RunnerMove[];
};
export type BkEvent = { id: string; seq: number; t: "bk" };

/** 送球やこぼれ球がベンチなどに入り、いる走者がそれぞれ進んだ。打席は終わらない */
export type BenchDeadEvent = {
  id: string;
  seq: number;
  t: "bench";
  moves: RunnerMove[];
};

export type PickoffEvent = {
  id: string;
  seq: number;
  t: "pickoff";
  from: Base;
};

export type SubEvent = {
  id: string;
  seq: number;
  t: "sub";
  side: Side;
  order: number;
  playerId: string;
  playerName: string;
  position: Position;
  number?: string;
};

export type PinchRunnerEvent = {
  id: string;
  seq: number;
  t: "pr";
  base: Base;
  playerId: string;
  playerName: string;
  position: Position;
  number?: string;
};

export type EndEvent = { id: string; seq: number; t: "end_game" };

export type GameEvent =
  | PitchEvent
  | PlayEvent
  | StealEvent
  | WpEvent
  | PbEvent
  | BkEvent
  | BenchDeadEvent
  | PickoffEvent
  | SubEvent
  | PinchRunnerEvent
  | EndEvent;

export type ThrowsHand = "right" | "left";
export type BatsSide = "right" | "left" | "switch";
export type AgeKind = "grade" | "age";

export type PlayerProfile = {
  throws?: ThrowsHand;
  bats?: BatsSide;
  ageKind?: AgeKind;
  grade?: string;
  age?: number;
};

export type LineupSlot = {
  order: number;
  playerId: string;
  playerName: string;
  position: Position;
  number?: string;
} & PlayerProfile;

/** DH制の打順外投手 */
export type PitcherOnly = {
  playerId: string;
  playerName: string;
  number?: string;
} & PlayerProfile;

export type GameStatus = "lineup" | "in_progress" | "ended";

export type Game = {
  id: string;
  myTeamId: string;
  myTeamName: string;
  opponentName: string;
  /** 大会名・リーグ名など（任意） */
  tournament?: string;
  venue?: string;
  mySide: Side;
  /** true のとき指名打者制（投手は打順外） */
  useDh?: boolean;
  /**
   * 攻撃側のその回の得点がこの数に達したら、3アウト前でも攻守交代する。
   * 未設定なら使わない。
   */
  runChangeAt?: number;
  scheduledInnings: number;
  date: string;
  startTime?: string;
  endTime?: string;
  status: GameStatus;
  firstLineup: LineupSlot[];
  secondLineup: LineupSlot[];
  /** useDh 時の先攻投手（打順外） */
  firstPitcher?: PitcherOnly;
  /** useDh 時の後攻投手（打順外） */
  secondPitcher?: PitcherOnly;
  /** 相手がアプリ未使用のとき、手入力した控え */
  opponentBench?: PitcherOnly[];
  events: GameEvent[];
  createdAt: number;
  updatedAt: number;
};

export type Team = {
  id: string;
  name: string;
  createdAt: number;
};

export type Player = {
  id: string;
  /** 最初に所属した自チーム。1部と2部の両方にいるときは teamIds も見る */
  teamId: string;
  /** 1部・2部など、この選手が所属する自チーム。未設定なら teamId だけ */
  teamIds?: string[];
  name: string;
  number: string;
  /** チームごとの背番号。未設定のチームは number を使う */
  numbersByTeam?: Record<string, string>;
  kana?: string;
  createdAt: number;
} & PlayerProfile;

export type RosterPack = {
  id: string;
  name: string;
  players: Array<{ name: string; number: string; kana?: string } & PlayerProfile>;
  createdAt: number;
};

export type Settings = {
  id: "app";
  leftHanded: boolean;
  /** ホーム・新規試合・成績で使う自チーム（1部・2部など複数可） */
  activeTeamId?: string;
};

export type RunnerOnBase = {
  playerId: string;
  playerName: string;
  battingOrder: number;
};

export type GameState = {
  inning: number;
  half: Half;
  outs: number;
  balls: number;
  strikes: number;
  bases: [RunnerOnBase | null, RunnerOnBase | null, RunnerOnBase | null];
  lineupIndex: { first: number; second: number };
  scores: { first: number[]; second: number[] };
  hits: { first: number; second: number };
  errors: { first: number; second: number };
  pitchCountAtBat: number;
  pitchesThrown: { first: number; second: number };
  /** 投手が野手に回って再登板したとき、続きから数えるための選手別の投球数 */
  pitchesByPlayer: { first: Record<string, number>; second: Record<string, number> };
  useDh: boolean;
  firstLineup: LineupSlot[];
  secondLineup: LineupSlot[];
  firstPitcher?: PitcherOnly;
  secondPitcher?: PitcherOnly;
  ended: boolean;
  regulationComplete: boolean;
  bottomUnplayed: boolean;
  /** 直前のプレーで得点による攻守交代が起きたとき、その回に入った得点 */
  runChangeNotice?: number;
};

export type AppSettings = Settings;
