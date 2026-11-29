import { describe, expect, it } from "vitest";
import {
  commitBench,
  commitEnd,
  commitPb,
  commitPickoff,
  commitPinchHitter,
  commitPinchRunner,
  commitPitch,
  commitPlay,
  commitPositionSwap,
  deliveryNote,
  latestOpenPitch,
  commitSteal,
  commitSub,
  commitWp,
  getBatter,
  needsStrikeThreeChoice,
  canDroppedThird,
  needsFieldPosition,
  needsRunnerConfirm,
  playAddsPitch,
  playBlockedReason,
  nextStealBaseOpen,
  previewAfterMoves,
  proposeBench,
  proposeDeadBall,
  proposeMoves,
  proposeOffensiveInterference,
  proposePrecedingOut,
  proposeRundown,
  proposeRunnerHit,
  reduceGame,
  totalRuns,
  undoAtBat,
  undoLast,
} from "./engine";
import { runChangeMessage } from "./run-change";
import { slashFor } from "./stats";
import { gamePitcherStats } from "./pitcher-stats";
import { PITCHER_ORDER } from "./types";
import type { Game, LineupSlot, Position } from "./types";

function slot(order: number, prefix: string, position: Position): LineupSlot {
  return {
    order,
    playerId: `${prefix}${order}`,
    playerName: `${prefix}${order}`,
    position,
  };
}

function lineup(prefix: string): LineupSlot[] {
  const positions: Position[] = ["P", "C", "1B", "2B", "3B", "SS", "LF", "CF", "RF"];
  return positions.map((position, i) => slot(i + 1, prefix, position));
}

function makeGame(): Game {
  return {
    id: "g1",
    myTeamId: "t1",
    myTeamName: "ひまわり",
    opponentName: "相手",
    mySide: "second",
    scheduledInnings: 7,
    date: "2026-08-13",
    status: "in_progress",
    firstLineup: lineup("A"),
    secondLineup: lineup("B"),
    events: [],
    createdAt: 1,
    updatedAt: 1,
  };
}

describe("らくスコア engine", () => {
  it("初期状態は1回表・無走者", () => {
    const state = reduceGame(makeGame());
    expect(state.inning).toBe(1);
    expect(state.half).toBe("top");
    expect(state.outs).toBe(0);
    expect(getBatter(state).playerName).toBe("A1");
    expect(state.scores.first).toHaveLength(12);
  });

  it("ボール4つで四球、打者が1塁", () => {
    let game = makeGame();
    game = commitPitch(game, "ball");
    game = commitPitch(game, "ball");
    game = commitPitch(game, "ball");
    game = commitPitch(game, "ball");
    const state = reduceGame(game);
    expect(state.bases[0]?.playerId).toBe("A1");
    expect(state.balls).toBe(0);
    expect(getBatter(state).playerId).toBe("A2");
    expect(game.events.some((e) => e.t === "play" && e.result === "walk")).toBe(true);
  });

  it("ストライク3つでは三振にせず、三振か振り逃げを待つ", () => {
    let game = makeGame();
    game = commitPitch(game, "strike");
    game = commitPitch(game, "strike");
    game = commitPitch(game, "strike");
    let state = reduceGame(game);
    expect(state.strikes).toBe(3);
    expect(state.outs).toBe(0);
    expect(state.pitchCountAtBat).toBe(3);
    expect(game.events.some((e) => e.t === "play")).toBe(false);
    expect(needsStrikeThreeChoice(state)).toBe(true);
    game = commitPlay(game, "strikeout");
    state = reduceGame(game);
    expect(state.outs).toBe(1);
    expect(state.strikes).toBe(0);
    expect(getBatter(state).playerId).toBe("A2");
  });

  it("3ストライク後に振り逃げすると打者が1塁、球数は3のまま", () => {
    let game = makeGame();
    game = commitPitch(game, "strike");
    game = commitPitch(game, "strike");
    game = commitPitch(game, "strike");
    game = commitPlay(game, "dropped_third");
    const state = reduceGame(game);
    expect(state.bases[0]?.playerId).toBe("A1");
    expect(state.outs).toBe(0);
    expect(state.pitchesThrown.second).toBe(3);
  });

  it("3ストライク後の追加の球は記録しない", () => {
    let game = makeGame();
    game = commitPitch(game, "strike");
    game = commitPitch(game, "strike");
    game = commitPitch(game, "strike");
    const paused = game;
    game = commitPitch(game, "strike");
    game = commitPitch(game, "ball");
    expect(game.events).toEqual(paused.events);
  });

  it("満塁で2死未満は振り逃げできない", () => {
    let game = makeGame();
    game = commitPlay(game, "single");
    game = commitPlay(game, "single");
    game = commitPlay(game, "single");
    const state = reduceGame(game);
    expect(state.bases.every(Boolean)).toBe(true);
    expect(state.outs).toBe(0);
    expect(canDroppedThird(state)).toBe(false);
  });

  it("1塁に走者がいて2死未満なら振り逃げできない", () => {
    const onFirst = reduceGame(commitPlay(makeGame(), "single"));
    expect(onFirst.bases[0]).toBeTruthy();
    expect(onFirst.outs).toBe(0);
    expect(canDroppedThird(onFirst)).toBe(false);
  });

  it("満塁でも2アウトなら振り逃げできる", () => {
    let game = makeGame();
    game = commitPlay(game, "strikeout");
    game = commitPlay(game, "strikeout");
    game = commitPlay(game, "single");
    game = commitPlay(game, "single");
    game = commitPlay(game, "single");
    const state = reduceGame(game);
    expect(state.outs).toBe(2);
    expect(state.bases.every(Boolean)).toBe(true);
    expect(canDroppedThird(state)).toBe(true);
  });

  it("1塁が空なら0アウトでも振り逃げできる", () => {
    expect(canDroppedThird(reduceGame(makeGame()))).toBe(true);
  });

  it("2ストライク後のファウルはストライクが増えない", () => {
    let game = makeGame();
    game = commitPitch(game, "strike");
    game = commitPitch(game, "strike");
    game = commitPitch(game, "foul");
    const state = reduceGame(game);
    expect(state.strikes).toBe(2);
    expect(state.outs).toBe(0);
    expect(state.pitchCountAtBat).toBe(3);
  });

  it("単打で走者が挟殺されても安打は残り、その走者だけアウト", () => {
    let game = commitPlay(makeGame(), "single", [{ playerId: "A1", from: 0, to: 3 }]);
    game = commitPlay(game, "single", [{ playerId: "A2", from: 0, to: 1 }]);
    const before = reduceGame(game);
    const batter = getBatter(before);
    game = commitPlay(game, "single", proposeRundown("single", before, batter, 1));
    const state = reduceGame(game);
    expect(state.hits.first).toBe(3);
    expect(state.outs).toBe(1);
    expect(state.scores.first[0]).toBe(1);
    expect(state.bases[0]?.playerId).toBe(batter.playerId);
    expect(state.bases[2]).toBeNull();
    expect(state.bases.some((runner) => runner?.playerId === "A2")).toBe(false);
    const slash = slashFor(game, batter.playerId);
    expect(slash?.h).toBe(1);
    expect(slash?.ab).toBe(1);
    expect(slash?.rbi).toBe(1);
    expect(slash?.tb).toBe(1);
  });

  it("三塁走者が本塁で挟殺されても単打は残り、点は入らない", () => {
    let game = commitPlay(makeGame(), "single", [{ playerId: "A1", from: 0, to: 3 }]);
    const before = reduceGame(game);
    const batter = getBatter(before);
    game = commitPlay(game, "single", proposeRundown("single", before, batter, 3));
    const state = reduceGame(game);
    expect(state.hits.first).toBe(2);
    expect(state.outs).toBe(1);
    expect(state.scores.first[0]).toBe(0);
    expect(state.bases[0]?.playerId).toBe(batter.playerId);
    expect(state.bases[2]).toBeNull();
    expect(slashFor(game, batter.playerId)?.rbi).toBe(0);
  });

  it("野選の挟殺は安打にしない", () => {
    let game = commitPlay(makeGame(), "single");
    const before = reduceGame(game);
    const batter = getBatter(before);
    game = commitPlay(game, "fielders_choice", proposeRundown("fielders_choice", before, batter, 1));
    const state = reduceGame(game);
    expect(state.hits.first).toBe(1);
    expect(state.outs).toBe(1);
    expect(state.bases[0]?.playerId).toBe(batter.playerId);
    const slash = slashFor(game, batter.playerId);
    expect(slash?.h).toBe(0);
    expect(slash?.ab).toBe(1);
  });

  it("打者が一塁に達する前の挟殺は打数も安打も付かず、次の回の先頭になる", () => {
    let game = commitPlay(makeGame(), "strikeout");
    game = commitPlay(game, "strikeout");
    game = commitPlay(game, "single", [{ playerId: "A3", from: 0, to: 1 }]);
    const before = reduceGame(game);
    const batter = getBatter(before);
    expect(before.outs).toBe(2);
    expect(batter.playerId).toBe("A4");
    game = commitPlay(game, "preceding_out", proposePrecedingOut(before, 1));
    const state = reduceGame(game);
    expect(state.half).toBe("bottom");
    expect(state.outs).toBe(0);
    expect(state.hits.first).toBe(1);
    expect(state.lineupIndex.first).toBe(before.lineupIndex.first);
    expect(state.pitchesThrown.second).toBe(before.pitchesThrown.second + 1);
    const slash = slashFor(game, batter.playerId);
    expect(slash?.ab).toBe(0);
    expect(slash?.h).toBe(0);
  });

  it("単打で打者が1塁", () => {
    const game = commitPlay(makeGame(), "single");
    const state = reduceGame(game);
    expect(state.bases[0]?.playerId).toBe("A1");
    expect(state.hits.first).toBe(1);
    expect(state.pitchesThrown.second).toBe(1);
  });

  it("ゴロアウトも1球として数える", () => {
    const game = commitPlay(makeGame(), "groundout");
    expect(reduceGame(game).pitchesThrown.second).toBe(1);
  });

  it("ボールのあとのヒットは球数が1増える", () => {
    let game = commitPitch(makeGame(), "ball");
    expect(reduceGame(game).pitchesThrown.second).toBe(1);
    game = commitPlay(game, "single");
    expect(reduceGame(game).pitchesThrown.second).toBe(2);
  });

  it("四球はボール4つだけで数え、もう1球足さない", () => {
    let game = makeGame();
    game = commitPitch(game, "ball");
    game = commitPitch(game, "ball");
    game = commitPitch(game, "ball");
    game = commitPitch(game, "ball");
    expect(reduceGame(game).pitchesThrown.second).toBe(4);
    expect(playAddsPitch("walk", { balls: 4, strikes: 0 })).toBe(false);
  });

  it("三振はストライク3つだけで数え、もう1球足さない", () => {
    let game = makeGame();
    game = commitPitch(game, "strike");
    game = commitPitch(game, "strike");
    game = commitPitch(game, "strike");
    game = commitPlay(game, "strikeout");
    expect(reduceGame(game).pitchesThrown.second).toBe(3);
  });

  it("1塁走者ありの単打で1・2塁", () => {
    let game = commitPlay(makeGame(), "single");
    game = commitPlay(game, "single");
    const state = reduceGame(game);
    expect(state.bases[0]?.playerId).toBe("A2");
    expect(state.bases[1]?.playerId).toBe("A1");
  });

  it("満塁本塁打は4点", () => {
    let game = makeGame();
    game = commitPlay(game, "single");
    game = commitPlay(game, "single");
    game = commitPlay(game, "single");
    game = commitPlay(game, "homerun");
    const state = reduceGame(game);
    expect(state.scores.first[0]).toBe(4);
    expect(state.bases.every((b) => b === null)).toBe(true);
    expect(state.hits.first).toBe(4);
  });

  it("満塁四球は押し出し1点で満塁のまま", () => {
    let game = makeGame();
    game = commitPlay(game, "single");
    game = commitPlay(game, "single");
    game = commitPlay(game, "single");
    game = commitPlay(game, "walk");
    const state = reduceGame(game);
    expect(state.scores.first[0]).toBe(1);
    expect(state.bases[0]?.playerId).toBe("A4");
    expect(state.bases[1]?.playerId).toBe("A3");
    expect(state.bases[2]?.playerId).toBe("A2");
  });

  it("3アウトで裏に交代し走者消滅", () => {
    let game = makeGame();
    game = commitPlay(game, "groundout");
    game = commitPlay(game, "groundout");
    game = commitPlay(game, "groundout");
    const state = reduceGame(game);
    expect(state.half).toBe("bottom");
    expect(state.inning).toBe(1);
    expect(state.outs).toBe(0);
    expect(state.bases.every((b) => b === null)).toBe(true);
    expect(getBatter(state).playerId).toBe("B1");
    expect(state.lineupIndex.first).toBe(3);
  });

  it("裏の3アウトで2回表へ", () => {
    let game = makeGame();
    for (let i = 0; i < 6; i++) game = commitPlay(game, "groundout");
    const state = reduceGame(game);
    expect(state.inning).toBe(2);
    expect(state.half).toBe("top");
    expect(getBatter(state).playerId).toBe("A4");
  });

  it("Undo 1球でカウントが戻る", () => {
    let game = commitPitch(makeGame(), "ball");
    game = commitPitch(game, "strike");
    game = { ...game, events: undoLast(game.events) };
    const state = reduceGame(game);
    expect(state.balls).toBe(1);
    expect(state.strikes).toBe(0);
  });

  it("Undo 打席で四球ごと消える", () => {
    let game = makeGame();
    game = commitPitch(game, "ball");
    game = commitPlay(game, "walk");
    game = { ...game, events: undoAtBat(game.events) };
    const state = reduceGame(game);
    expect(state.bases[0]).toBeNull();
    expect(getBatter(state).playerId).toBe("A1");
  });

  it("盗塁で1塁から2塁へ", () => {
    let game = commitPlay(makeGame(), "single");
    game = commitSteal(game, 1, 2);
    const state = reduceGame(game);
    expect(state.bases[0]).toBeNull();
    expect(state.bases[1]?.playerId).toBe("A1");
    expect(getBatter(state).playerId).toBe("A2");
  });

  it("ボックスの外で打つと打者だけアウトで、走者は残る", () => {
    let game = commitPlay(makeGame(), "single");
    const before = reduceGame(game);
    game = commitPlay(game, "out_of_box");
    const state = reduceGame(game);
    expect(state.outs).toBe(1);
    expect(state.bases[0]?.playerId).toBe("A1");
    expect(getBatter(state).playerId).toBe("A3");
    expect(state.hits.first).toBe(1);
    expect(state.pitchesThrown.second).toBe(before.pitchesThrown.second + 1);
    expect(slashFor(game, "A2")?.ab).toBe(1);
    expect(slashFor(game, "A2")?.h).toBe(0);
    expect(needsRunnerConfirm("out_of_box", before)).toBe(false);
    expect(proposeMoves("double_touch", before, getBatter(before))[0]).toMatchObject({
      playerId: "A2",
      to: "out",
    });
    expect(proposeMoves("thrown_bat", before, getBatter(before))).toHaveLength(1);
    expect(proposeMoves("batting_out_of_order", before, getBatter(before))).toHaveLength(1);
  });

  it("2ストライク後のバントファウルは三振で、走者は進まない", () => {
    let game = commitPlay(makeGame(), "single");
    game = commitPitch(game, "strike");
    game = commitPitch(game, "strike");
    const before = reduceGame(game);
    game = commitPlay(game, "bunt_strikeout");
    const state = reduceGame(game);
    expect(state.outs).toBe(1);
    expect(state.bases[0]?.playerId).toBe("A1");
    expect(getBatter(state).playerId).toBe("A3");
    expect(state.pitchesThrown.second).toBe(before.pitchesThrown.second + 1);
    expect(slashFor(game, "A2")?.ab).toBe(1);
    const pitcher = gamePitcherStats(game).find((row) => row.playerId === "B1");
    expect(pitcher?.so).toBe(1);
  });

  it("暴投で走者が進塁し打者は変わらない", () => {
    let game = commitPlay(makeGame(), "single");
    game = commitWp(game);
    const state = reduceGame(game);
    expect(state.bases[1]?.playerId).toBe("A1");
    expect(getBatter(state).playerId).toBe("A2");
    expect(state.hits.first).toBe(1);
  });

  it("捕逸も同様に進塁", () => {
    let game = commitPlay(makeGame(), "single");
    game = commitPb(game);
    expect(reduceGame(game).bases[1]?.playerId).toBe("A1");
  });

  it("盗塁の球はストライクとして球数が増える", () => {
    let game = commitPlay(makeGame(), "single");
    const before = reduceGame(game);
    game = commitSteal(game, 1, 2, "strike");
    const state = reduceGame(game);
    expect(state.bases[1]?.playerId).toBe("A1");
    expect(state.strikes).toBe(1);
    expect(state.balls).toBe(0);
    expect(state.pitchesThrown.second).toBe(before.pitchesThrown.second + 1);
    expect(getBatter(state).playerId).toBe("A2");
    expect(slashFor(game, "A1")?.sb).toBe(1);
  });

  it("先に数えたボールの盗塁は、球数もカウントも増やさない", () => {
    let game = commitPlay(makeGame(), "single");
    game = commitPitch(game, "ball");
    const pitched = reduceGame(game);
    expect(latestOpenPitch(game.events)).toBe("ball");
    game = commitSteal(game, 1, 2);
    const state = reduceGame(game);
    expect(state.balls).toBe(pitched.balls);
    expect(state.strikes).toBe(0);
    expect(state.pitchesThrown.second).toBe(pitched.pitchesThrown.second);
    expect(state.pitchCountAtBat).toBe(pitched.pitchCountAtBat);
    expect(state.bases[1]?.playerId).toBe("A1");
    expect(slashFor(game, "A1")?.sb).toBe(1);
    game = { ...game, events: undoLast(game.events) };
    const undone = reduceGame(game);
    expect(undone.balls).toBe(1);
    expect(undone.bases[0]?.playerId).toBe("A1");
    expect(latestOpenPitch(game.events)).toBe("ball");
  });

  it("打席が終わると、すでに数えた球は引き継がない", () => {
    let game = commitPlay(makeGame(), "single");
    game = commitPitch(game, "strike");
    expect(latestOpenPitch(game.events)).toBe("strike");
    game = commitPlay(game, "groundout");
    expect(latestOpenPitch(game.events)).toBeNull();
  });

  it("盗塁の球はボールとしても数え、戻すと投球ごと消える", () => {
    let game = commitPlay(makeGame(), "single");
    game = commitPitch(game, "ball");
    game = commitSteal(game, 1, 2, "ball");
    const pitched = reduceGame(game);
    expect(pitched.balls).toBe(2);
    expect(pitched.bases[1]?.playerId).toBe("A1");
    game = { ...game, events: undoLast(game.events) };
    const undone = reduceGame(game);
    expect(undone.balls).toBe(1);
    expect(undone.bases[0]?.playerId).toBe("A1");
    expect(undone.pitchesThrown.second).toBe(pitched.pitchesThrown.second - 1);
  });

  it("4つ目のボールで一塁走者を盗塁にしても、押されるだけなので四球", () => {
    let game = commitPlay(makeGame(), "single");
    game = commitPitch(game, "ball");
    game = commitPitch(game, "ball");
    game = commitPitch(game, "ball");
    game = commitSteal(game, 1, 2, "ball");
    const state = reduceGame(game);
    expect(state.balls).toBe(0);
    expect(state.bases[0]?.playerId).toBe("A2");
    expect(state.bases[1]?.playerId).toBe("A1");
    expect(slashFor(game, "A1")?.sb).toBe(0);
    expect(slashFor(game, "A2")?.bb).toBe(1);
  });

  it("4つ目のボールでも、押されない二塁走者の盗塁は残る", () => {
    let game = commitPlay(makeGame(), "single", [{ playerId: "A1", from: 0, to: 2 }]);
    game = commitPitch(game, "ball");
    game = commitPitch(game, "ball");
    game = commitPitch(game, "ball");
    game = commitSteal(game, 2, 3, "ball");
    const state = reduceGame(game);
    expect(state.bases[0]?.playerId).toBe("A2");
    expect(state.bases[2]?.playerId).toBe("A1");
    expect(slashFor(game, "A1")?.sb).toBe(1);
    expect(slashFor(game, "A2")?.bb).toBe(1);
  });

  it("2アウトからの3ストライクは三振だけで、盗塁はつかない", () => {
    let game = commitPlay(makeGame(), "strikeout");
    game = commitPlay(game, "strikeout");
    game = commitPlay(game, "single");
    game = commitPitch(game, "strike");
    game = commitPitch(game, "strike");
    const batter = getBatter(reduceGame(game)).playerId;
    game = commitSteal(game, 1, 2, "strike");
    const state = reduceGame(game);
    expect(state.half).toBe("bottom");
    expect(slashFor(game, "A1")?.sb).toBe(0);
    expect(slashFor(game, batter)?.ab).toBe(1);
  });

  it("3ストライクの盗塁は盗塁と三振の両方", () => {
    let game = commitPlay(makeGame(), "single");
    game = commitPitch(game, "strike");
    game = commitPitch(game, "strike");
    game = commitSteal(game, 1, 2, "strike");
    const state = reduceGame(game);
    expect(state.outs).toBe(1);
    expect(state.bases[1]?.playerId).toBe("A1");
    expect(getBatter(state).playerId).toBe("A3");
    expect(slashFor(game, "A1")?.sb).toBe(1);
  });

  it("暴投の球はボールとして数え、打者は残る", () => {
    let game = commitPlay(makeGame(), "single");
    const before = reduceGame(game);
    game = commitWp(game, { pitch: "ball" });
    const state = reduceGame(game);
    expect(state.bases[1]?.playerId).toBe("A1");
    expect(state.balls).toBe(1);
    expect(state.pitchesThrown.second).toBe(before.pitchesThrown.second + 1);
    expect(getBatter(state).playerId).toBe("A2");
  });

  it("4つ目のボールの暴投は、押されない走者だけ暴投で進む", () => {
    let game = commitPlay(makeGame(), "single", [{ playerId: "A1", from: 0, to: 2 }]);
    game = commitPitch(game, "ball");
    game = commitPitch(game, "ball");
    game = commitPitch(game, "ball");
    game = commitWp(game, { pitch: "ball" });
    const state = reduceGame(game);
    expect(state.bases[0]?.playerId).toBe("A2");
    expect(state.bases[2]?.playerId).toBe("A1");
    expect(slashFor(game, "A2")?.bb).toBe(1);
    expect(slashFor(game, "A2")?.rbi).toBe(0);
  });

  it("満塁の4つ目のボールは四球の打点になり、暴投では重ねない", () => {
    let game = commitPlay(makeGame(), "single");
    game = commitPlay(game, "single");
    game = commitPlay(game, "single");
    game = commitPitch(game, "ball");
    game = commitPitch(game, "ball");
    game = commitPitch(game, "ball");
    const batter = getBatter(reduceGame(game)).playerId;
    game = commitWp(game, { pitch: "ball" });
    const state = reduceGame(game);
    expect(state.scores.first[0]).toBe(1);
    expect(state.bases[0]?.playerId).toBe(batter);
    expect(state.bases[1]?.playerId).toBe("A3");
    expect(state.bases[2]?.playerId).toBe("A2");
    expect(slashFor(game, batter)?.rbi).toBe(1);
    expect(slashFor(game, batter)?.bb).toBe(1);
  });

  it("振り逃げできる3ストライクの暴投は、打者を1塁に出す", () => {
    let game = commitPlay(makeGame(), "single", [{ playerId: "A1", from: 0, to: 2 }]);
    game = commitPitch(game, "strike");
    game = commitPitch(game, "strike");
    game = commitWp(game, { pitch: "strike" });
    const state = reduceGame(game);
    expect(state.outs).toBe(0);
    expect(state.bases[0]?.playerId).toBe("A2");
    expect(state.bases[2]?.playerId).toBe("A1");
    expect(slashFor(game, "A2")?.ab).toBe(1);
  });

  it("1塁に走者がいる3ストライクの暴投は三振で、走者は進む", () => {
    let game = commitPlay(makeGame(), "single");
    game = commitPitch(game, "strike");
    game = commitPitch(game, "strike");
    game = commitWp(game, { pitch: "strike" });
    const state = reduceGame(game);
    expect(state.outs).toBe(1);
    expect(state.bases[0]).toBeNull();
    expect(state.bases[1]?.playerId).toBe("A1");
    expect(getBatter(state).playerId).toBe("A3");
  });

  it("投球の説明はボールとストライクの結果を先に言う", () => {
    const empty = reduceGame(makeGame());
    expect(deliveryNote(empty, "ball", "steal")).toContain("球数が1つ増えて");
    expect(deliveryNote({ ...empty, balls: 3 }, "ball", "wp")).toContain("四球");
    expect(deliveryNote({ ...empty, strikes: 2, outs: 2 }, "strike", "cs")).toContain("盗塁は記録しません");
    expect(deliveryNote({ ...empty, strikes: 2 }, "strike", "pb")).toContain("振り逃げ");
  });

  it("一塁と三塁の暴投で一塁を残すと三塁だけホームに入る", () => {
    let game = commitPlay(makeGame(), "single");
    game = commitSteal(game, 1, 2);
    game = commitPlay(game, "walk");
    game = commitSteal(game, 2, 3);
    const before = reduceGame(game);
    expect(before.bases[0]?.playerId).toBe("A2");
    expect(before.bases[2]?.playerId).toBe("A1");
    game = commitWp(game, { holdFirst: true });
    const state = reduceGame(game);
    expect(state.bases[0]?.playerId).toBe("A2");
    expect(state.bases[1]).toBeNull();
    expect(state.bases[2]).toBeNull();
    expect(state.scores.first[0]).toBe(1);
    expect(getBatter(state).playerId).toBe("A3");
  });

  it("一塁と三塁の暴投で一塁も進塁できる", () => {
    let game = commitPlay(makeGame(), "single");
    game = commitSteal(game, 1, 2);
    game = commitPlay(game, "walk");
    game = commitSteal(game, 2, 3);
    game = commitWp(game);
    const state = reduceGame(game);
    expect(state.bases[0]).toBeNull();
    expect(state.bases[1]?.playerId).toBe("A2");
    expect(state.scores.first[0]).toBe(1);
  });

  it("満塁の捕逸で一塁を残すと二塁は三塁へ進む", () => {
    let game = commitPlay(makeGame(), "single");
    game = commitPlay(game, "single");
    game = commitPlay(game, "single");
    game = commitPb(game, { holdFirst: true });
    const state = reduceGame(game);
    expect(state.bases[0]?.playerId).toBe("A3");
    expect(state.bases[1]).toBeNull();
    expect(state.bases[2]?.playerId).toBe("A2");
    expect(state.scores.first[0]).toBe(1);
  });

  it("エラーは安打にせず失策が守備側に付く", () => {
    const game = commitPlay(makeGame(), "error");
    const state = reduceGame(game);
    expect(state.hits.first).toBe(0);
    expect(state.errors.second).toBe(1);
    expect(state.bases[0]?.playerId).toBe("A1");
  });

  it("ショートゴロをファーストが後逸してボールデッドなら1塁走者は2塁へ", () => {
    let game = commitPlay(makeGame(), "single");
    const before = reduceGame(game);
    expect(before.bases[0]?.playerId).toBe("A1");
    const batter = getBatter(before);
    const moves = proposeDeadBall(before, batter);
    expect(moves).toEqual([
      { playerId: batter.playerId, from: 0, to: 1 },
      { playerId: "A1", from: 1, to: 2 },
    ]);
    game = commitPlay(game, "error", moves, "1B", "ground", { deadBall: true, fieldedBy: "SS" });
    const state = reduceGame(game);
    expect(state.bases[0]?.playerId).toBe("A2");
    expect(state.bases[1]?.playerId).toBe("A1");
    expect(state.bases[2]).toBeNull();
    expect(state.hits.first).toBe(1);
    expect(state.errors.second).toBe(1);
    expect(state.outs).toBe(0);
    expect(getBatter(state).playerId).toBe("A3");
    const play = game.events.at(-1);
    expect(play).toMatchObject({
      t: "play",
      result: "error",
      field: "1B",
      batted: "ground",
      deadBall: true,
      fieldedBy: "SS",
    });
  });

  it("送球がベンチに入ったらいる走者はそれぞれ1つ進み打者はそのまま", () => {
    let game = commitPlay(makeGame(), "single");
    game = commitSteal(game, 1, 2);
    game = commitSteal(game, 2, 3);
    game = commitPlay(game, "walk");
    const before = reduceGame(game);
    expect(before.bases[0]?.playerId).toBe("A2");
    expect(before.bases[2]?.playerId).toBe("A1");
    expect(proposeBench(before).map((m) => [m.playerId, m.from, m.to])).toEqual([
      ["A1", 3, 4],
      ["A2", 1, 2],
    ]);
    const strikes = before.strikes;
    game = commitBench(game);
    const state = reduceGame(game);
    expect(state.bases[0]).toBeNull();
    expect(state.bases[1]?.playerId).toBe("A2");
    expect(state.bases[2]).toBeNull();
    expect(state.scores.first[0]).toBe(1);
    expect(getBatter(state).playerId).toBe("A3");
    expect(state.errors.second).toBe(1);
    expect(state.hits.first).toBe(1);
    expect(state.outs).toBe(0);
    expect(state.strikes).toBe(strikes);
    expect(slashFor(game, "A1")?.r).toBe(1);
    expect(slashFor(game, "A3")?.ab).toBe(0);
  });

  it("満塁のベンチ入りも走者はそれぞれ1つ進む", () => {
    let game = commitPlay(makeGame(), "single");
    game = commitPlay(game, "single");
    game = commitPlay(game, "single");
    game = commitBench(game);
    const state = reduceGame(game);
    expect(state.bases[0]).toBeNull();
    expect(state.bases[1]?.playerId).toBe("A3");
    expect(state.bases[2]?.playerId).toBe("A2");
    expect(state.scores.first[0]).toBe(1);
    expect(getBatter(state).playerId).toBe("A4");
    expect(state.errors.second).toBe(1);
  });

  it("走者がいないボールデッドは打者だけ1塁に出る", () => {
    const game = commitPlay(makeGame(), "error", undefined, "1B", "ground", {
      deadBall: true,
      fieldedBy: "SS",
    });
    const state = reduceGame(game);
    expect(state.bases[0]?.playerId).toBe("A1");
    expect(state.bases[1]).toBeNull();
    expect(state.errors.second).toBe(1);
    expect(state.hits.first).toBe(0);
  });

  it("満塁のボールデッドは3塁走者が生還し打点は付かない", () => {
    let game = commitPlay(makeGame(), "single");
    game = commitPlay(game, "single");
    game = commitPlay(game, "single");
    const before = reduceGame(game);
    game = commitPlay(game, "error", proposeDeadBall(before, getBatter(before)), "1B", "ground", {
      deadBall: true,
      fieldedBy: "SS",
    });
    const state = reduceGame(game);
    expect(state.bases[0]?.playerId).toBe("A4");
    expect(state.bases[1]?.playerId).toBe("A3");
    expect(state.bases[2]?.playerId).toBe("A2");
    expect(state.scores.first[0]).toBe(1);
    expect(state.errors.second).toBe(1);
    expect(slashFor(game, "A4")?.rbi).toBe(0);
    expect(slashFor(game, "A4")?.h).toBe(0);
  });

  it("守備位置の入れ替えで打順は変わらない", () => {
    let game = makeGame();
    const before = reduceGame(game);
    const first = before.firstLineup[0];
    const second = before.firstLineup[1];
    expect(first.position).toBe("P");
    expect(second.position).toBe("C");
    game = commitPositionSwap(game, "first", 1, 2);
    const state = reduceGame(game);
    expect(state.firstLineup[0].playerId).toBe(first.playerId);
    expect(state.firstLineup[0].position).toBe("C");
    expect(state.firstLineup[1].playerId).toBe(second.playerId);
    expect(state.firstLineup[1].position).toBe("P");
  });

  it("交代すると次打者名が変わる", () => {
    let game = makeGame();
    game = commitSub(game, "first", 1, "X9", "控え太郎", "LF");
    const state = reduceGame(game);
    expect(getBatter(state).playerName).toBe("控え太郎");
  });

  it("試合終了フラグが立つ", () => {
    const game = commitEnd(makeGame());
    expect(game.status).toBe("ended");
    expect(reduceGame(game).ended).toBe(true);
  });

  it("試合終了時に終了時間が空なら入れる", () => {
    const game = commitEnd(makeGame(), new Date(2026, 7, 23, 15, 20));
    expect(game.endTime).toBe("15:20");
  });

  it("終了時間が既にあるときは上書きしない", () => {
    const game = commitEnd({ ...makeGame(), endTime: "16:00" }, new Date(2026, 7, 23, 15, 20));
    expect(game.endTime).toBe("16:00");
  });

  it("打撃妨害は打者を1塁に出し、打数にも失策にもしない", () => {
    const game = commitPlay(makeGame(), "catcher_interference");
    const state = reduceGame(game);
    expect(state.bases[0]?.playerId).toBe("A1");
    expect(state.outs).toBe(0);
    expect(state.errors.second).toBe(0);
    expect(state.hits.first).toBe(0);
    expect(getBatter(state).playerId).toBe("A2");
    expect(slashFor(game, "A1")).toMatchObject({ ab: 0, h: 0, bb: 0, ci: 1, rbi: 0 });
  });

  it("満塁の打撃妨害は押し出しで打点が付く", () => {
    let game = makeGame();
    game = commitPlay(game, "single");
    game = commitPlay(game, "single");
    game = commitPlay(game, "single");
    game = commitPlay(game, "catcher_interference");
    const state = reduceGame(game);
    expect(state.scores.first[0]).toBe(1);
    expect(state.bases[0]?.playerId).toBe("A4");
    expect(state.bases[1]?.playerId).toBe("A3");
    expect(state.bases[2]?.playerId).toBe("A2");
    expect(state.errors.second).toBe(0);
    expect(slashFor(game, "A4")).toMatchObject({ ab: 0, ci: 1, rbi: 1 });
  });

  it("打者の守備妨害は打者だけアウトで走者は残る", () => {
    let game = commitPlay(makeGame(), "single");
    game = commitPlay(game, "offensive_interference");
    const state = reduceGame(game);
    expect(state.outs).toBe(1);
    expect(state.bases[0]?.playerId).toBe("A1");
    expect(getBatter(state).playerId).toBe("A3");
    expect(slashFor(game, "A2")).toMatchObject({ ab: 1, h: 0, ci: 0, rbi: 0 });
  });

  it("走者の守備妨害は邪魔した走者がアウト、打者は1塁、詰まっている走者だけ進む", () => {
    let game = commitPlay(makeGame(), "single");
    game = commitPlay(game, "single");
    const before = reduceGame(game);
    const batter = getBatter(before);
    const moves = proposeOffensiveInterference(before, batter, 2);
    expect(moves).toEqual([
      { playerId: "A1", from: 2, to: "out" },
      { playerId: batter.playerId, from: 0, to: 1 },
      { playerId: "A2", from: 1, to: 2 },
    ]);
    game = commitPlay(game, "offensive_interference", moves);
    const state = reduceGame(game);
    expect(state.outs).toBe(1);
    expect(state.bases[0]?.playerId).toBe("A3");
    expect(state.bases[1]?.playerId).toBe("A2");
    expect(state.bases[2]).toBeNull();
    expect(state.hits.first).toBe(2);
  });

  it("2アウトで走者が守備妨害すると、その走者でチェンジになり打者は出塁しない", () => {
    let game = commitPlay(makeGame(), "groundout");
    game = commitPlay(game, "groundout");
    game = commitPlay(game, "single");
    const before = reduceGame(game);
    expect(before.outs).toBe(2);
    const batter = getBatter(before);
    const moves = proposeOffensiveInterference(before, batter, 1);
    expect(moves).toEqual([{ playerId: "A3", from: 1, to: "out" }]);
    game = commitPlay(game, "offensive_interference", moves);
    const state = reduceGame(game);
    expect(state.half).toBe("bottom");
    expect(state.outs).toBe(0);
    expect(state.bases.every((b) => b == null)).toBe(true);
    expect(getBatter(state).playerId).toBe("B1");
    expect(slashFor(game, "A4")).toMatchObject({ ab: 1, h: 0, ci: 0 });
  });

  it("満塁四球の提案は押し出しを含む", () => {
    let game = makeGame();
    game = commitPlay(game, "single");
    game = commitPlay(game, "single");
    game = commitPlay(game, "single");
    const state = reduceGame(game);
    const moves = proposeMoves("walk", state, getBatter(state));
    expect(moves.some((m) => m.to === 4)).toBe(true);
  });

  it("二塁走者はツーベースでも三塁で止められる", () => {
    let game = commitPlay(makeGame(), "double");
    const r2 = reduceGame(game).bases[1];
    expect(r2?.playerId).toBe("A1");
    const before = reduceGame(game);
    const batter = getBatter(before);
    const custom = [
      { playerId: batter.playerId, from: 0 as const, to: 2 as const },
      { playerId: r2!.playerId, from: 2 as const, to: 3 as const },
    ];
    const preview = previewAfterMoves(before, custom, batter);
    expect(preview.bases[1]?.playerId).toBe(batter.playerId);
    expect(preview.bases[2]?.playerId).toBe("A1");
    expect(preview.scored).toHaveLength(0);
    game = commitPlay(game, "double", custom);
    const state = reduceGame(game);
    expect(state.bases[1]?.playerId).toBe(batter.playerId);
    expect(state.bases[2]?.playerId).toBe("A1");
    expect(state.scores.first[0]).toBe(0);
  });

  it("振り逃げは打者が1塁に生きる", () => {
    const state = reduceGame(commitPlay(makeGame(), "dropped_third"));
    expect(state.outs).toBe(0);
    expect(state.bases[0]?.playerId).toBe("A1");
  });

  it("併殺は打者と走者がアウトになる", () => {
    let game = commitPlay(makeGame(), "single");
    game = commitPlay(game, "gidp");
    const state = reduceGame(game);
    expect(state.outs).toBe(2);
    expect(state.bases[0]).toBeNull();
    expect(state.bases[1]).toBeNull();
    expect(state.bases[2]).toBeNull();
    expect(getBatter(state).playerId).toBe("A3");
  });

  it("牽制アウトで走者が消える", () => {
    let game = commitPlay(makeGame(), "single");
    game = commitPickoff(game, 1);
    const state = reduceGame(game);
    expect(state.outs).toBe(1);
    expect(state.bases[0]).toBeNull();
    expect(getBatter(state).playerId).toBe("A2");
  });

  it("一塁に代走を出せる", () => {
    let game = commitPlay(makeGame(), "single");
    game = commitPinchRunner(game, 1, "PR1", "代走太", "LF");
    const state = reduceGame(game);
    expect(state.bases[0]?.playerName).toBe("代走太");
    expect(state.firstLineup[0].playerName).toBe("代走太");
  });

  it("代打すると今の打者が交代しカウントは残る", () => {
    let game = makeGame();
    game = commitPitch(game, "strike");
    game = commitPitch(game, "ball");
    game = commitPinchHitter(game, "PH1", "代打太");
    const state = reduceGame(game);
    expect(getBatter(state).playerId).toBe("PH1");
    expect(getBatter(state).playerName).toBe("代打太");
    expect(getBatter(state).order).toBe(1);
    expect(getBatter(state).position).toBe("P");
    expect(state.strikes).toBe(1);
    expect(state.balls).toBe(1);
  });

  it("本塁打と安打は打球方向が必要", () => {
    expect(needsFieldPosition("homerun")).toBe(true);
    expect(needsFieldPosition("single")).toBe(true);
    expect(needsFieldPosition("strikeout")).toBe(false);
    expect(needsFieldPosition("strikeout_looking")).toBe(false);
    expect(needsFieldPosition("strikeout_swinging")).toBe(false);
    expect(needsFieldPosition("walk")).toBe(false);
  });

  it("見逃し三振と空振り三振はどちらも打者アウト", () => {
    expect(reduceGame(commitPlay(makeGame(), "strikeout_looking")).outs).toBe(1);
    expect(reduceGame(commitPlay(makeGame(), "strikeout_swinging")).outs).toBe(1);
  });

  it("走者がいても見逃し・空振り三振は走者確認しない", () => {
    const onFirst = reduceGame(commitPlay(makeGame(), "single"));
    expect(needsRunnerConfirm("strikeout_looking", onFirst)).toBe(false);
    expect(needsRunnerConfirm("strikeout_swinging", onFirst)).toBe(false);
    expect(proposeMoves("strikeout_looking", onFirst, onFirst.firstLineup[1])[0].to).toBe("out");
  });

  it("交代すると前の選手の背番号は残さない", () => {
    const start = makeGame();
    start.firstLineup[0] = { ...start.firstLineup[0], number: "18" };
    const game = commitPinchHitter(start, "PH1", "代打太", "7");
    const batter = getBatter(reduceGame(game));
    expect(batter.playerId).toBe("PH1");
    expect(batter.number).toBe("7");
  });

  it("打球方向付きのヒットを記録できる", () => {
    const game = commitPlay(makeGame(), "single", undefined, "LF");
    const play = game.events.find((e) => e.t === "play");
    expect(play && play.t === "play" && play.field).toBe("LF");
  });

  it("ヒットにゴロ・フライ・ライナーを付けて記録できる", () => {
    const game = commitPlay(makeGame(), "single", undefined, "LF", "ground");
    const play = game.events.find((e) => e.t === "play");
    expect(play && play.t === "play" && play.batted).toBe("ground");
    expect(play && play.t === "play" && play.field).toBe("LF");
  });

  it("投手交代で今の投手の投球数はリセットされる", () => {
    let game = makeGame();
    game = commitPitch(game, "strike");
    game = commitPitch(game, "ball");
    expect(reduceGame(game).pitchesThrown.second).toBe(2);
    game = commitSub(game, "second", 1, "PX", "新投手", "P");
    expect(reduceGame(game).pitchesThrown.second).toBe(0);
    game = commitPitch(game, "strike");
    expect(reduceGame(game).pitchesThrown.second).toBe(1);
  });

  it("投手が野手に回ってから再登板したら投球数は続きから数える", () => {
    let game = makeGame();
    for (let i = 0; i < 3; i++) game = commitPitch(game, "ball");
    game = commitPlay(game, "walk");
    expect(reduceGame(game).pitchesThrown.second).toBe(4);

    game = commitPositionSwap(game, "second", 1, 6);
    let state = reduceGame(game);
    expect(state.secondLineup.find((s) => s.position === "P")?.playerId).toBe("B6");
    expect(state.pitchesThrown.second).toBe(0);
    game = commitPitch(game, "strike");
    game = commitPitch(game, "foul");
    expect(reduceGame(game).pitchesThrown.second).toBe(2);

    game = commitPositionSwap(game, "second", 6, 1);
    state = reduceGame(game);
    expect(state.secondLineup.find((s) => s.position === "P")?.playerId).toBe("B1");
    expect(state.pitchesThrown.second).toBe(4);
    game = commitPitch(game, "ball");
    expect(reduceGame(game).pitchesThrown.second).toBe(5);

    game = commitPositionSwap(game, "second", 1, 6);
    expect(reduceGame(game).pitchesThrown.second).toBe(2);
  });

  it("野手からの再登板は守備位置の入れ替えをどちらから選んでも続きから数える", () => {
    let game = makeGame();
    game = commitPitch(game, "ball");
    game = commitPitch(game, "ball");
    game = commitPositionSwap(game, "second", 7, 1);
    game = commitPitch(game, "strike");
    game = commitPositionSwap(game, "second", 7, 1);
    expect(reduceGame(game).secondLineup.find((s) => s.position === "P")?.playerId).toBe("B1");
    expect(reduceGame(game).pitchesThrown.second).toBe(2);
  });

  it("DHありでも同じ投手が戻ったら投球数は続きから数える", () => {
    let game: Game = { ...makeGame(), useDh: true, secondPitcher: { playerId: "SP", playerName: "先発" } };
    game = commitPitch(game, "ball");
    game = commitPitch(game, "strike");
    game = commitPitch(game, "foul");
    game = commitSub(game, "second", PITCHER_ORDER, "RP", "救援", "P");
    expect(reduceGame(game).pitchesThrown.second).toBe(0);
    game = commitPitch(game, "ball");
    game = commitSub(game, "second", PITCHER_ORDER, "SP", "先発", "P");
    expect(reduceGame(game).pitchesThrown.second).toBe(3);
  });

  it("打球が走者に当たるとその走者はアウト、打者は1塁", () => {
    let game = commitPlay(makeGame(), "single");
    const before = reduceGame(game);
    const batter = getBatter(before);
    game = commitPlay(game, "runner_hit", proposeRunnerHit(before, batter, 1));
    const state = reduceGame(game);
    expect(state.outs).toBe(1);
    expect(state.bases[0]?.playerId).toBe(batter.playerId);
    expect(state.hits.first).toBe(2);
    expect(getBatter(state).playerId).toBe("A3");
  });

  it("2アウトでは併殺・犠飛・犠打にならない", () => {
    let game = makeGame();
    game = commitPlay(game, "groundout");
    game = commitPlay(game, "groundout");
    game = commitPlay(game, "single");
    game = commitPlay(game, "single");
    game = commitPlay(game, "single");
    const state = reduceGame(game);
    expect(state.outs).toBe(2);
    expect(playBlockedReason("gidp", state)).toBeTruthy();
    expect(playBlockedReason("sac_fly", state)).toBeTruthy();
    expect(playBlockedReason("sac_bunt", state)).toBeTruthy();
  });

  it("3塁走者がいて2アウト未満なら犠飛にできる", () => {
    let game = makeGame();
    game = commitPlay(game, "single");
    game = commitPlay(game, "single");
    game = commitPlay(game, "single");
    const state = reduceGame(game);
    expect(state.bases[2]).toBeTruthy();
    expect(playBlockedReason("sac_fly", state)).toBeNull();
  });

  it("次の塁に走者がいる盗塁はできない", () => {
    let game = commitPlay(makeGame(), "single");
    game = commitPlay(game, "single");
    const state = reduceGame(game);
    expect(nextStealBaseOpen(state, 1)).toBe(false);
    expect(nextStealBaseOpen(state, 2)).toBe(true);
  });

  it("規定回の裏で後攻が勝ち越したらサヨナラで終了する", () => {
    let game: Game = { ...makeGame(), scheduledInnings: 1 };
    game = commitPlay(game, "groundout");
    game = commitPlay(game, "groundout");
    game = commitPlay(game, "groundout");
    expect(reduceGame(game).half).toBe("bottom");
    game = commitPlay(game, "homerun");
    const state = reduceGame(game);
    expect(state.ended).toBe(true);
    expect(state.bottomUnplayed).toBe(false);
    expect(game.status).toBe("ended");
    expect(state.outs).toBe(0);
  });

  it("規定回表のあと後攻がリードしていれば裏は行わない", () => {
    let game: Game = { ...makeGame(), scheduledInnings: 2 };
    game = commitPlay(game, "groundout");
    game = commitPlay(game, "groundout");
    game = commitPlay(game, "groundout");
    game = commitPlay(game, "homerun");
    game = commitPlay(game, "groundout");
    game = commitPlay(game, "groundout");
    game = commitPlay(game, "groundout");
    expect(reduceGame(game).ended).toBe(false);
    expect(reduceGame(game).inning).toBe(2);
    game = commitPlay(game, "groundout");
    game = commitPlay(game, "groundout");
    game = commitPlay(game, "groundout");
    const state = reduceGame(game);
    expect(state.ended).toBe(true);
    expect(state.bottomUnplayed).toBe(true);
    expect(state.inning).toBe(2);
  });

  it("指定点に達すると3アウト前でも攻守交代し、点数の案内を残す", () => {
    let game: Game = { ...makeGame(), runChangeAt: 2 };
    game = commitPlay(game, "homerun");
    expect(reduceGame(game).half).toBe("top");
    expect(reduceGame(game).runChangeNotice).toBeUndefined();
    game = commitPlay(game, "homerun");
    const state = reduceGame(game);
    expect(state.half).toBe("bottom");
    expect(state.inning).toBe(1);
    expect(state.outs).toBe(0);
    expect(state.bases).toEqual([null, null, null]);
    expect(state.scores.first[0]).toBe(2);
    expect(state.runChangeNotice).toBe(2);
    expect(runChangeMessage(state.runChangeNotice ?? 0)).toBe("2点取ったから交代です");
    expect(getBatter(state).playerId).toBe("B1");
    game = commitPitch(game, "strike");
    expect(reduceGame(game).runChangeNotice).toBeUndefined();
    expect(reduceGame(game).half).toBe("bottom");
  });

  it("1プレーで指定点を超えても、入った点数で交代する", () => {
    let game: Game = { ...makeGame(), runChangeAt: 3 };
    game = commitPlay(game, "single");
    game = commitPlay(game, "single");
    game = commitPlay(game, "single");
    game = commitPlay(game, "homerun");
    const state = reduceGame(game);
    expect(state.scores.first[0]).toBe(4);
    expect(state.half).toBe("bottom");
    expect(state.runChangeNotice).toBe(4);
    expect(runChangeMessage(4)).toBe("4点取ったから交代です");
  });

  it("指定点に届かない3アウトでは案内を出さずに交代する", () => {
    let game: Game = { ...makeGame(), runChangeAt: 5 };
    game = commitPlay(game, "homerun");
    game = commitPlay(game, "groundout");
    game = commitPlay(game, "groundout");
    game = commitPlay(game, "groundout");
    const state = reduceGame(game);
    expect(state.half).toBe("bottom");
    expect(state.scores.first[0]).toBe(1);
    expect(state.runChangeNotice).toBeUndefined();
  });

  it("ルールが無い試合は得点だけでは交代しない", () => {
    let game = commitPlay(makeGame(), "homerun");
    game = commitPlay(game, "homerun");
    const state = reduceGame(game);
    expect(state.half).toBe("top");
    expect(state.scores.first[0]).toBe(2);
    expect(state.runChangeNotice).toBeUndefined();
  });

  it("暴投で指定点に達しても攻守交代する", () => {
    let game: Game = { ...makeGame(), runChangeAt: 1 };
    game = commitPlay(game, "single");
    game = commitPlay(game, "single");
    game = commitPlay(game, "single");
    game = commitWp(game);
    const state = reduceGame(game);
    expect(state.scores.first[0]).toBe(1);
    expect(state.half).toBe("bottom");
    expect(state.runChangeNotice).toBe(1);
    expect(runChangeMessage(1)).toBe("1点取ったから交代です");
  });

  it("最終回裏のサヨナラは得点交代より優先する", () => {
    let game: Game = { ...makeGame(), scheduledInnings: 1, runChangeAt: 1 };
    game = commitPlay(game, "groundout");
    game = commitPlay(game, "groundout");
    game = commitPlay(game, "groundout");
    game = commitPlay(game, "homerun");
    const state = reduceGame(game);
    expect(state.ended).toBe(true);
    expect(state.half).toBe("bottom");
    expect(state.runChangeNotice).toBeUndefined();
    expect(totalRuns(state.scores.second)).toBe(1);
  });

  it("最終回表で指定点に達し後攻がリードなら裏を行わず案内を残す", () => {
    let game: Game = { ...makeGame(), scheduledInnings: 3, runChangeAt: 1 };
    const retire = () => {
      game = commitPlay(game, "groundout");
      game = commitPlay(game, "groundout");
      game = commitPlay(game, "groundout");
    };
    retire();
    game = commitPlay(game, "homerun");
    retire();
    game = commitPlay(game, "homerun");
    game = commitPlay(game, "homerun");
    const state = reduceGame(game);
    expect(state.ended).toBe(true);
    expect(state.bottomUnplayed).toBe(true);
    expect(state.inning).toBe(3);
    expect(state.runChangeNotice).toBe(1);
    expect(runChangeMessage(state.runChangeNotice ?? 0)).toBe("1点取ったから交代です");
    expect(totalRuns(state.scores.second)).toBe(2);
    expect(totalRuns(state.scores.first)).toBe(1);
  });
});
