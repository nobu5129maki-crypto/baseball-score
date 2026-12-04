"use client";

import { useState } from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { AppHeader } from "@/components/AppHeader";
import { GlossarySheet } from "@/components/GlossarySheet";
import { PrintLegend } from "@/components/PrintLegend";
import { db, getSettings, loadAllGames, setActiveTeamId } from "@/lib/db";
import {
  comparePitchers,
  formatEra,
  formatInnings,
  formatRate,
  myTeamPitcherStats,
  type PitcherGameStats,
  type PitcherSortKey,
} from "@/lib/pitcher-stats";
import {
  compareSlashes,
  formatAvg,
  formatObp,
  formatOps,
  formatSlg,
  gameOutcomeLabel,
  myTeamGameLogs,
  myTeamSeason,
  myTeamSlashes,
  plateAppearances,
  sumSlashes,
  type GameLog,
  type PlayerSlash,
  type SlashSortKey,
  type SortDir,
} from "@/lib/stats";
import { legendForStatHeaders } from "@/lib/print-legend";
import { gameHref } from "@/lib/game-href";
import { resolveActiveTeam, sortOwnTeams, teamDisplayName } from "@/lib/teams";

const COLUMNS: Array<{
  key: SlashSortKey;
  label: string;
  help?: string;
  align?: "left";
}> = [
  { key: "name", label: "選手", align: "left" },
  { key: "pa", label: "打席" },
  { key: "ab", label: "打数", help: "ab" },
  { key: "h", label: "安打" },
  { key: "rbi", label: "打点", help: "rbi" },
  { key: "bb", label: "四球" },
  { key: "avg", label: "打率" },
  { key: "obp", label: "出塁率" },
  { key: "slg", label: "長打率", help: "slg" },
  { key: "sb", label: "盗塁" },
  { key: "ops", label: "OPS", help: "ops" },
];

type PitchCol = { key: PitcherSortKey; label: string; help?: string; align?: "left" };

const PITCH_COLS_A: PitchCol[] = [
  { key: "name", label: "名前", align: "left" },
  { key: "year", label: "西暦" },
  { key: "games", label: "登板" },
  { key: "wins", label: "勝利", help: "win" },
  { key: "losses", label: "敗戦", help: "loss" },
  { key: "saves", label: "セーブ", help: "sv" },
  { key: "ip", label: "回数", help: "ip" },
  { key: "bb", label: "四球" },
  { key: "so", label: "三振" },
  { key: "er", label: "自責", help: "er" },
  { key: "era", label: "防御率", help: "era" },
];

const PITCH_COLS_B: PitchCol[] = [
  { key: "name", label: "名前", align: "left" },
  { key: "year", label: "西暦" },
  { key: "pitches", label: "投球数" },
  { key: "strikeRate", label: "ストライク率" },
  { key: "whiffRate", label: "奪空振り率", help: "whiff" },
  { key: "hits", label: "被安打" },
  { key: "hr", label: "被本塁打" },
  { key: "gbRate", label: "ゴロ率" },
  { key: "fbRate", label: "フライ率" },
];

export default function StatsPage() {
  const teams = sortOwnTeams(useLiveQuery(() => db.teams.toArray()) ?? []);
  const settings = useLiveQuery(() => getSettings());
  const team = resolveActiveTeam(teams, settings?.activeTeamId);
  const games =
    useLiveQuery(async () => {
      const rows = await loadAllGames();
      return rows.filter((g) => g.status === "ended" || g.status === "in_progress");
    }) ?? [];
  const mine = team ? games.filter((g) => g.myTeamId === team.id) : games.filter((g) => g.myTeamId);
  const endedCount = mine.filter((g) => g.status === "ended").length;
  const rows = myTeamSlashes(mine);
  const season = myTeamSeason(mine);
  const total = sumSlashes(rows);
  const gameLogs = myTeamGameLogs(mine);
  const teamName = teamDisplayName(team);
  const pitchers = myTeamPitcherStats(mine);
  const [help, setHelp] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<SlashSortKey>("avg");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [pitchSortA, setPitchSortA] = useState<PitcherSortKey>("era");
  const [pitchDirA, setPitchDirA] = useState<SortDir>("asc");
  const [pitchSortB, setPitchSortB] = useState<PitcherSortKey>("strikeRate");
  const [pitchDirB, setPitchDirB] = useState<SortDir>("desc");

  const sorted = [...rows].sort((a, b) => compareSlashes(a, b, sortKey, sortDir));
  const sortedPitchA = [...pitchers].sort((a, b) => comparePitchers(a, b, pitchSortA, pitchDirA));
  const sortedPitchB = [...pitchers].sort((a, b) => comparePitchers(a, b, pitchSortB, pitchDirB));

  function tapSort(key: SlashSortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === "desc" ? "asc" : "desc"));
      return;
    }
    setSortKey(key);
    setSortDir(key === "name" ? "asc" : "desc");
  }

  function tapPitchSort(
    key: PitcherSortKey,
    current: PitcherSortKey,
    setKey: (k: PitcherSortKey) => void,
    setDir: (d: SortDir | ((x: SortDir) => SortDir)) => void,
  ) {
    if (current === key) {
      setDir((d) => (d === "desc" ? "asc" : "desc"));
      return;
    }
    setKey(key);
    setDir(key === "name" || key === "era" ? "asc" : "desc");
  }

  return (
    <main className="print-root max-w-lg mx-auto w-full min-h-dvh print:max-w-none">
      <div className="print:hidden">
        <AppHeader title="成績" backHref="/" />
      </div>
      <div className="p-4 flex flex-col gap-4 print:p-0">
        <header className="print-heading">
          <p className="text-sm text-[#9aa894] print:text-black">
            {teamName}　{endedCount}試合の累積（進行中の試合も含む）
          </p>
          <h2 className="text-2xl font-bold mt-1">{teamName} の成績</h2>
          {teams.length > 1 ? (
            <div className="flex flex-wrap gap-2 mt-3 print:hidden">
              {teams.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`tap min-h-11 px-3 text-sm ${team?.id === t.id ? "tap-accent" : ""}`}
                  onClick={() => void setActiveTeamId(t.id)}
                >
                  {t.name}
                </button>
              ))}
            </div>
          ) : null}
        </header>

        <section>
          <h3 className="font-bold mb-2">チーム成績</h3>
          <div className="rounded-2xl border border-[#2c3c30] overflow-hidden">
            <dl className="grid grid-cols-3 text-center text-sm">
              <Stat label="勝敗" value={`${season.wins}勝 ${season.losses}敗 ${season.draws}分`} />
              <Stat label="得点" value={String(season.runsFor)} />
              <Stat label="失点" value={String(season.runsAgainst)} />
              <Stat label="安打" value={String(season.batting.h)} />
              <Stat label="打点" value={String(season.batting.rbi)} onHelp={() => setHelp("rbi")} />
              <Stat label="盗塁" value={String(season.batting.sb)} />
              <Stat label="失策" value={String(season.errors)} />
              <Stat label="打率" value={formatAvg(season.batting.h, season.batting.ab)} />
              <Stat label="出塁率" value={formatObp(season.batting)} />
              <Stat
                label="長打率"
                value={formatSlg(season.batting.tb, season.batting.ab)}
                onHelp={() => setHelp("slg")}
              />
              <Stat label="OPS" value={formatOps(season.batting)} onHelp={() => setHelp("ops")} />
            </dl>
          </div>
          {rows.length === 0 ? (
            <PrintLegend items={legendForStatHeaders(["打点", "打率", "出塁率", "長打率", "OPS"])} />
          ) : null}
        </section>

        <section>
          <h3 className="font-bold mb-2">試合ごとの成績</h3>
          <p className="text-xs text-[#9aa894] leading-relaxed mb-2">
            日付・場所・大会名と、その対戦相手との点数です。上のチーム成績とは別に、1試合ずつ残します。
          </p>
          {gameLogs.length === 0 ? (
            <p className="text-sm text-[#9aa894]">試合を記録すると、対戦カードがここに並びます。</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {gameLogs.map((g) => (
                <GameLogCard key={g.id} log={g} />
              ))}
            </ul>
          )}
        </section>

        <section>
          <h3 className="font-bold mb-2">個人成績</h3>
          {rows.length === 0 ? (
            <p className="text-sm text-[#9aa894]">試合を記録すると、選手ごとの成績がここに集まります。</p>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-[#2c3c30]">
              <table className="w-full text-sm stats-table">
                <thead>
                  <tr className="text-[#9aa894] text-right bg-[#121a14]">
                    {COLUMNS.map((col) => (
                      <th
                        key={col.key}
                        className={`p-2 font-medium whitespace-nowrap ${
                          col.align === "left" ? "text-left sticky left-0 bg-[#121a14]" : ""
                        }`}
                        aria-sort={sortKey === col.key ? (sortDir === "asc" ? "ascending" : "descending") : "none"}
                      >
                        <span
                          className={`inline-flex items-center gap-1 ${
                            col.align === "left" ? "justify-start" : "justify-end w-full"
                          }`}
                        >
                          <button
                            type="button"
                            className="print:hidden inline-flex items-center gap-0.5 font-medium"
                            onClick={() => tapSort(col.key)}
                          >
                            {col.label}
                            {sortKey === col.key ? (sortDir === "desc" ? "▼" : "▲") : ""}
                          </button>
                          <span className="hidden print:inline">{col.label}</span>
                          {col.help ? (
                            <HelpMark label={`${col.label}の説明`} onClick={() => setHelp(col.help!)} />
                          ) : null}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((p) => (
                    <SlashRow key={p.playerId} p={p} />
                  ))}
                  <SlashRow p={total} total />
                </tbody>
              </table>
            </div>
          )}
          {rows.length > 0 ? (
            <PrintLegend items={legendForStatHeaders(COLUMNS.map((col) => col.label))} />
          ) : null}
          {rows.length > 0 ? (
            <p className="text-xs text-[#9aa894] mt-2 print:hidden">見出しをタップすると並べ替えます。</p>
          ) : null}
        </section>

        <section>
          <h3 className="font-bold mb-2">投手成績（基本）</h3>
          <p className="text-xs text-[#9aa894] leading-relaxed mb-2 print:hidden">
            勝利はリードを奪ったまま勝ったときの責任投手に付きます。先発は規定回（7回制は4回、9回制は5回）が必要で、足りないときは最長の救援へ（救援がいなければ先発のまま）。見出しの「？」で詳しく見られます。
          </p>
          {pitchers.length === 0 ? (
            <p className="text-sm text-[#9aa894]">投手が登板すると、勝利・防御率などがここに集まります。</p>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-[#2c3c30]">
              <table className="w-full text-sm stats-table">
                <thead>
                  <tr className="text-[#9aa894] text-right bg-[#121a14]">
                    {PITCH_COLS_A.map((col) => (
                      <PitchTh
                        key={col.key}
                        col={col}
                        sortKey={pitchSortA}
                        sortDir={pitchDirA}
                        onSort={() => tapPitchSort(col.key, pitchSortA, setPitchSortA, setPitchDirA)}
                        onHelp={col.help ? () => setHelp(col.help!) : undefined}
                      />
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sortedPitchA.map((p) => (
                    <PitchRowA key={`${p.year}-${p.playerId}`} p={p} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {pitchers.length > 0 ? (
            <PrintLegend items={legendForStatHeaders(PITCH_COLS_A.map((col) => col.label))} />
          ) : null}
        </section>

        <section>
          <h3 className="font-bold mb-2">投手成績（詳細）</h3>
          {pitchers.length === 0 ? (
            <p className="text-sm text-[#9aa894]">投球内容の割合や被安打は、登板記録から集計されます。</p>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-[#2c3c30]">
              <table className="w-full text-sm stats-table">
                <thead>
                  <tr className="text-[#9aa894] text-right bg-[#121a14]">
                    {PITCH_COLS_B.map((col) => (
                      <PitchTh
                        key={col.key}
                        col={col}
                        sortKey={pitchSortB}
                        sortDir={pitchDirB}
                        onSort={() => tapPitchSort(col.key, pitchSortB, setPitchSortB, setPitchDirB)}
                        onHelp={col.help ? () => setHelp(col.help!) : undefined}
                      />
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sortedPitchB.map((p) => (
                    <PitchRowB key={`${p.year}-${p.playerId}`} p={p} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {pitchers.length > 0 ? (
            <PrintLegend items={legendForStatHeaders(PITCH_COLS_B.map((col) => col.label))} />
          ) : null}
          {pitchers.length > 0 ? (
            <p className="text-xs text-[#9aa894] mt-2 print:hidden">
              見出しをタップすると並べ替えます。奪空振り率は「ストライク」で記録した球の割合で、ファウルや打球は含みません。
            </p>
          ) : null}
        </section>

        <div className="flex gap-2 print:hidden">
          <button type="button" className="tap tap-accent flex-1" onClick={() => window.print()}>
            印刷 / PDF
          </button>
          <Link href="/" className="tap flex-1 flex items-center justify-center">
            ホーム
          </Link>
        </div>
        <p className="text-xs text-[#9aa894] print:hidden">
          印刷すると成績表が用紙に出ます。ダイアログで「PDFに保存」も選べます。
        </p>
      </div>
      {help ? <GlossarySheet termId={help} onClose={() => setHelp(null)} /> : null}
    </main>
  );
}

function HelpMark({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      className="print:hidden inline-flex items-center justify-center w-7 h-7 rounded-full border border-[#2c3c30] bg-[#070a08] text-xs font-bold text-[#f5c518]"
      aria-label={label}
      onClick={onClick}
    >
      ?
    </button>
  );
}

function Stat({ label, value, onHelp }: { label: string; value: string; onHelp?: () => void }) {
  return (
    <div className="relative border-b border-r border-[#2c3c30] px-2 py-3 last:border-r-0">
      <dt className="text-xs text-[#9aa894] flex items-center justify-center gap-1">
        {label}
        {onHelp ? <HelpMark label={`${label}の説明`} onClick={onHelp} /> : null}
      </dt>
      <dd className="font-bold mt-1 break-words">{value}</dd>
    </div>
  );
}

function GameLogCard({ log }: { log: GameLog }) {
  const href = gameHref(log.id, log.outcome === "playing" ? "score" : "summary");
  const meta = [log.tournament, log.venue].filter(Boolean).join("　");
  const tone =
    log.outcome === "win"
      ? "text-[#3ddc84]"
      : log.outcome === "loss"
        ? "text-[#ff5a5a]"
        : log.outcome === "draw"
          ? "text-[#f5c518]"
          : "text-[#9aa894]";
  return (
    <li>
      <Link
        href={href}
        className="result-block block rounded-2xl border border-[#2c3c30] p-4 hover:border-[#f5c518]"
      >
        <p className="text-xs text-[#9aa894]">
          {log.date}
          {meta ? `　${meta}` : ""}
        </p>
        <p className="font-bold mt-1">
          vs {log.opponentName}{" "}
          <span className="tabular-nums">
            {log.runsFor} — {log.runsAgainst}
          </span>
        </p>
        <p className={`text-sm font-bold mt-1 ${tone}`}>
          {gameOutcomeLabel(log.outcome)}
          {log.hitsFor ? `　安打${log.hitsFor}` : ""}
        </p>
      </Link>
    </li>
  );
}

function GameLogCard({ log }: { log: GameLog }) {
  const href = log.outcome === "playing" ? `/games/${log.id}/score` : `/games/${log.id}/summary`;
  const meta = [log.tournament, log.venue].filter(Boolean).join("　");
  const tone =
    log.outcome === "win"
      ? "text-[#3ddc84]"
      : log.outcome === "loss"
        ? "text-[#ff5a5a]"
        : log.outcome === "draw"
          ? "text-[#f5c518]"
          : "text-[#9aa894]";
  return (
    <li>
      <Link
        href={href}
        className="result-block block rounded-2xl border border-[#2c3c30] p-4 hover:border-[#f5c518]"
      >
        <p className="text-xs text-[#9aa894]">
          {log.date}
          {meta ? `　${meta}` : ""}
        </p>
        <p className="font-bold mt-1">
          vs {log.opponentName}{" "}
          <span className="tabular-nums">
            {log.runsFor} — {log.runsAgainst}
          </span>
        </p>
        <p className={`text-sm font-bold mt-1 ${tone}`}>
          {gameOutcomeLabel(log.outcome)}
          {log.hitsFor ? `　安打${log.hitsFor}` : ""}
        </p>
      </Link>
    </li>
  );
}

function SlashRow({ p, total }: { p: PlayerSlash; total?: boolean }) {
  return (
    <tr className={`border-t border-[#2c3c30] text-right ${total ? "font-bold bg-[#121a14]" : ""}`}>
      <td
        className={`p-2 text-left sticky left-0 whitespace-nowrap ${
          total ? "bg-[#121a14]" : "bg-[#070a08] font-bold"
        }`}
      >
        {total ? "チーム計" : p.name}
      </td>
      <td className="p-2">{plateAppearances(p)}</td>
      <td className="p-2">{p.ab}</td>
      <td className="p-2">{p.h}</td>
      <td className="p-2">{p.rbi}</td>
      <td className="p-2">{p.bb}</td>
      <td className="p-2">{formatAvg(p.h, p.ab)}</td>
      <td className="p-2">{formatObp(p)}</td>
      <td className="p-2">{formatSlg(p.tb, p.ab)}</td>
      <td className="p-2">{p.sb}</td>
      <td className="p-2">{formatOps(p)}</td>
    </tr>
  );
}

function PitchTh({
  col,
  sortKey,
  sortDir,
  onSort,
  onHelp,
}: {
  col: PitchCol;
  sortKey: PitcherSortKey;
  sortDir: SortDir;
  onSort: () => void;
  onHelp?: () => void;
}) {
  return (
    <th
      className={`p-2 font-medium whitespace-nowrap ${
        col.align === "left" ? "text-left sticky left-0 bg-[#121a14]" : ""
      }`}
      aria-sort={sortKey === col.key ? (sortDir === "asc" ? "ascending" : "descending") : "none"}
    >
      <span
        className={`inline-flex items-center gap-1 ${
          col.align === "left" ? "justify-start" : "justify-end w-full"
        }`}
      >
        <button type="button" className="print:hidden inline-flex items-center gap-0.5 font-medium" onClick={onSort}>
          {col.label}
          {sortKey === col.key ? (sortDir === "desc" ? "▼" : "▲") : ""}
        </button>
        <span className="hidden print:inline">{col.label}</span>
        {onHelp ? <HelpMark label={`${col.label}の説明`} onClick={onHelp} /> : null}
      </span>
    </th>
  );
}

function PitchRowA({ p }: { p: PitcherGameStats }) {
  return (
    <tr className="border-t border-[#2c3c30] text-right">
      <td className="p-2 text-left sticky left-0 whitespace-nowrap bg-[#070a08] font-bold">{p.name}</td>
      <td className="p-2">{p.year}</td>
      <td className="p-2">{p.games}</td>
      <td className="p-2">{p.wins}</td>
      <td className="p-2">{p.losses}</td>
      <td className="p-2">{p.saves}</td>
      <td className="p-2">{formatInnings(p.outs)}</td>
      <td className="p-2">{p.bb}</td>
      <td className="p-2">{p.so}</td>
      <td className="p-2">{p.er}</td>
      <td className="p-2">{formatEra(p.er, p.outs)}</td>
    </tr>
  );
}

function PitchRowB({ p }: { p: PitcherGameStats }) {
  const bip = p.groundBalls + p.flyBalls + p.lineBalls;
  return (
    <tr className="border-t border-[#2c3c30] text-right">
      <td className="p-2 text-left sticky left-0 whitespace-nowrap bg-[#070a08] font-bold">{p.name}</td>
      <td className="p-2">{p.year}</td>
      <td className="p-2">{p.pitches}</td>
      <td className="p-2">{formatRate(p.strikes, p.pitches)}</td>
      <td className="p-2">{formatRate(p.whiffs, p.pitches)}</td>
      <td className="p-2">{p.hits}</td>
      <td className="p-2">{p.hr}</td>
      <td className="p-2">{formatRate(p.groundBalls, bip)}</td>
      <td className="p-2">{formatRate(p.flyBalls, bip)}</td>
    </tr>
  );
}
