import { FIELD_RESULTS, needsField } from "./rules";
import { POSITION_SHORT, type BattedBall, type PlayResult, type Position } from "./types";

export const PLAY_LABELS: Record<PlayResult, string> = {
  single: "シングル",
  double: "ツーベース",
  triple: "スリーベース",
  homerun: "ホームラン",
  strikeout: "三振",
  strikeout_looking: "見逃し三振",
  strikeout_swinging: "空振り三振",
  dropped_third: "振り逃げ",
  walk: "四球",
  hbp: "死球",
  groundout: "ゴロ",
  flyout: "フライ",
  lineout: "ライナー",
  gidp: "併殺",
  error: "エラー",
  fielders_choice: "野選",
  sac_bunt: "送りバント",
  sac_fly: "犠牲フライ",
  runner_hit: "走者当たり",
  catcher_interference: "打撃妨害",
  offensive_interference: "守備妨害",
  preceding_out: "一塁前に3アウト",
  out_of_box: "ボックスから足が出た",
  double_touch: "バットがもう一度当たった",
  thrown_bat: "投げたバットが当たった",
  bunt_strikeout: "2ストライク後のバント",
  batting_out_of_order: "打順違い",
};

export const PLAY_SHORT: Record<PlayResult, string> = {
  single: "安",
  double: "二",
  triple: "三",
  homerun: "本",
  strikeout: "三振",
  strikeout_looking: "見三",
  strikeout_swinging: "空三",
  dropped_third: "振逃",
  walk: "四",
  hbp: "死",
  groundout: "ゴ",
  flyout: "飛",
  lineout: "直",
  gidp: "併",
  error: "失",
  fielders_choice: "野選",
  sac_bunt: "犠",
  sac_fly: "犠飛",
  runner_hit: "走当",
  catcher_interference: "打妨",
  offensive_interference: "守妨",
  preceding_out: "挟",
  out_of_box: "ボ外",
  double_touch: "二打",
  thrown_bat: "投バ",
  bunt_strikeout: "バ三",
  batting_out_of_order: "順違",
};

export const HIT_RESULTS: PlayResult[] = ["single", "double", "triple", "homerun"];
export const OUT_RESULTS: PlayResult[] = ["groundout", "flyout", "lineout", "gidp"];

export const BATTED_BALLS: BattedBall[] = ["ground", "fly", "line"];
export const BATTED_LABELS: Record<BattedBall, string> = {
  ground: "ゴロ",
  fly: "フライ",
  line: "ライナー",
};
export const BATTED_HINTS: Record<BattedBall, string> = {
  ground: "転がった",
  fly: "上がった",
  line: "直線",
};
export const BATTED_SHORT: Record<BattedBall, string> = {
  ground: "ゴ",
  fly: "飛",
  line: "直",
};

export { FIELD_RESULTS, needsField };

export function isHitResult(result: PlayResult): boolean {
  return HIT_RESULTS.includes(result);
}

export function playLabel(
  result: PlayResult,
  field?: Position,
  batted?: BattedBall,
  detail?: { deadBall?: boolean; fieldedBy?: Position },
): string {
  if (result === "error" && detail?.deadBall) {
    const kind = batted ? BATTED_SHORT[batted] : "";
    const from = detail.fieldedBy ? POSITION_SHORT[detail.fieldedBy] : "";
    const erred = field ? POSITION_SHORT[field] : "";
    if (from && erred && from !== erred) return `${from}${kind}失${erred}`;
    if (from || erred) return `${from || erred}${kind}失`;
    return kind ? `失${kind}` : "失";
  }
  const short = PLAY_SHORT[result];
  const kind = isHitResult(result) && batted ? BATTED_SHORT[batted] : "";
  if (!field) return `${short}${kind}`;
  return `${POSITION_SHORT[field]}${short}${kind}`;
}

/** 打順と区別するため、背番号は #18 と書く */
export function jerseyLabel(number?: string): string {
  const n = number?.trim();
  return n ? `#${n}` : "";
}

export function orderLabel(order: number): string {
  return `${order}番`;
}
