import { game } from './game/engine';
import { ENDINGS } from './game/flavor';
import { createPlay, type Achievement, type FinishResult } from './vendor/play';

const play = createPlay({ game: 'swarm', endpoint: import.meta.env.VITE_PLAY_ENDPOINT as string | undefined });

/** Playtest speed-ups (?speed=) report nothing, and neither does any save they touched. */
const enabled = !(Number(new URLSearchParams(location.search).get('speed')) > 0);
const ENDING_KEYS = Object.keys(ENDINGS).map((e) => `ending-${e}`);

const reporting = () => {
  if (!enabled) game.s.flags.debug = true;
  return !game.s.flags.debug;
};

const listeners = new Set<(a: Achievement) => void>();

/** Called with each achievement the first time this player unlocks it. */
export function onAward(f: (a: Achievement) => void) {
  listeners.add(f);
  return () => void listeners.delete(f);
}

function unlock(key: string) {
  return play.unlock(key, { runId: game.s.runId ?? undefined }).then((a) => {
    if (a) listeners.forEach((f) => f(a));
    return a;
  });
}

/** Starts a run for the current save unless it already has one. The run survives reloads through the save. */
export function beginRun() {
  const s = game.s;
  if (!reporting() || s.runId || s.won) return;
  s.runId = play.start({ quitOnExit: false, meta: s.totalLoc > 0 ? { era: s.era, fromSave: true } : undefined }).id;
  game.save();
}

/** Wipes the save and starts a new run, recording the old one as quit if it never shipped its billion lines. */
export function restart() {
  const s = game.s;
  if (reporting() && s.runId && !s.won) finish({ outcome: 'quit', progress: s.era });
  game.reset();
  beginRun();
}

function finish(result: FinishResult) {
  const s = game.s;
  if (!s.runId) return;
  const time = s.won ? s.wonTime : s.time;
  play.resume(s.runId).finish({
    score: Math.round(s.totalLoc / Math.max(1, time)),
    durationMs: Math.round(time * 1000),
    ...result,
    meta: {
      era: s.era,
      youLevel: game.g.youLevel,
      debt: Math.round(game.debt * 100),
      incidents: s.incidents,
      skills: s.skills.length,
      handWritten: Number((s.humanLoc / Math.max(1, s.totalLoc)).toPrecision(3)),
      ...result.meta,
    },
  });
}

function onWin() {
  const f = game.s.final;
  if (!reporting() || !f) return;
  finish({ outcome: 'win', progress: 7, meta: { ending: f.ending } });
}

let endingsChecked = false;

function check() {
  const s = game.s;
  if (game.paused || !reporting()) return;
  if (s.totalLoc > 0) void unlock('first-line');
  if (Object.values(s.nodes).some((n) => game.def(n).category === 'reviewer')) void unlock('first-reviewer');
  if (s.incidents > 0) void unlock('first-incident');
  if (game.g.youLevel > 0) void unlock('promoted');
  if (s.era >= 6) void unlock('swarm-era');
  if (s.skills.includes('v9')) void unlock('rsi');
  if (s.final) {
    void unlock(`ending-${s.final.ending}`).then(() => {
      if (endingsChecked) return;
      endingsChecked = true;
      void play
        .settled()
        .then(() => play.achievements())
        .then((list) => {
          const have = new Set(list?.filter((a) => a.unlockedAt !== null).map((a) => a.key));
          if (ENDING_KEYS.every((k) => have.has(k))) void unlock('all-endings');
        });
    });
    if (s.final.youLevel === 0) void unlock('never-promoted');
  } else endingsChecked = false;
}

export function initPlay() {
  game.onEvent((e) => {
    if (e.kind === 'win') {
      onWin();
      check();
    }
  });
  setInterval(check, 1000);
}

/** The title screen's account link. Null when the API can't be reached or this save doesn't report. */
export async function loadAccount(): Promise<{ text: string; href: string } | null> {
  if (!reporting()) return null;
  const me = await play.me();
  if (!me) return null;
  if (me.user) return { text: `Signed in as ${me.user.name || me.user.email || 'you'}`, href: 'https://prestidge.dev/me' };
  return { text: 'Sign in to keep your achievements across devices', href: play.signInUrl() };
}
