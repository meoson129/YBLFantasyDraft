import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  CircleHelp,
  Copy,
  Download,
  Eye,
  FileText,
  Flame,
  Info,
  LockKeyhole,
  Minus,
  Play,
  Plus,
  RotateCcw,
  Shuffle,
  Sparkles,
  Trophy,
  Upload,
  Users,
  X,
  Zap,
} from 'lucide-react';
import './styles.css';

const DEFAULT_TEAM_NAMES = [
  'North Stars', 'Lakeside', 'Downtown', 'West End', 'Harbour', 'Midtown',
  'Rockets', 'Wolves', 'Comets', 'Legends', 'Royals', 'Titans',
  'Voyagers', 'Outlaws', 'Phoenix', 'Empire',
];

function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

function defaultOddsForRank(rank, count) {
  const weights = Array.from({ length: count }, (_, i) => (i + 1) ** 2);
  const total = weights.reduce((a, b) => a + b, 0);
  return ((Math.max(1, Math.min(count, Number(rank) || 1)) ** 2) / total) * 100;
}

function defaultOddsByRank(count) {
  return Array.from({ length: count }, (_, i) => defaultOddsForRank(i + 1, count));
}

function makeTeams(count) {
  const defaults = defaultOddsByRank(count);
  return Array.from({ length: count }, (_, i) => ({
    id: crypto.randomUUID(),
    rank: i + 1,
    name: DEFAULT_TEAM_NAMES[i] || `Team ${i + 1}`,
    odds: Number(defaults[i].toFixed(3)),
    customOdds: false,
  }));
}

function formatPct(value) {
  if (value >= 10) return `${value.toFixed(1)}%`;
  if (value >= 1) return `${value.toFixed(2)}%`;
  return `${value.toFixed(3)}%`;
}

function cryptoRandom() {
  const array = new Uint32Array(1);
  crypto.getRandomValues(array);
  return array[0] / 4294967296;
}

function weightedPick(teams) {
  const total = teams.reduce((sum, t) => sum + Math.max(0, Number(t.odds) || 0), 0);
  if (total <= 0) return teams[Math.floor(cryptoRandom() * teams.length)];
  const roll = cryptoRandom() * total;
  let cursor = 0;
  for (const team of teams) {
    cursor += Math.max(0, Number(team.odds) || 0);
    if (roll < cursor) return team;
  }
  return teams[teams.length - 1];
}

function normalizeOdds(teams) {
  const currentTotal = teams.reduce((sum, t) => sum + Math.max(0, Number(t.odds) || 0), 0);
  if (!currentTotal) return teams;
  return teams.map((t) => ({ ...t, odds: Number(((Math.max(0, Number(t.odds) || 0) / currentTotal) * 100).toFixed(3)) }));
}

function encodedConfig(config) {
  try {
    return btoa(unescape(encodeURIComponent(JSON.stringify(config))));
  } catch {
    return '';
  }
}

function decodeConfig(value) {
  try {
    return JSON.parse(decodeURIComponent(escape(atob(value))));
  } catch {
    return null;
  }
}

function App() {
  const [teamCount, setTeamCount] = useState(8);
  const [teams, setTeams] = useState(() => makeTeams(8));
  const [mode, setMode] = useState('standard');
  const [view, setView] = useState('setup');
  const [draws, setDraws] = useState([]);
  const [remaining, setRemaining] = useState([]);
  const [draftResults, setDraftResults] = useState([]);
  const [plannedOrder, setPlannedOrder] = useState([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [lastRoll, setLastRoll] = useState(null);
  const [notice, setNotice] = useState('');
  const [showHelp, setShowHelp] = useState(false);
  const [autoReveal, setAutoReveal] = useState(true);

  const oddsTotal = useMemo(() => teams.reduce((sum, t) => sum + (Number(t.odds) || 0), 0), [teams]);
  const rankedTeams = useMemo(() => [...teams].sort((a, b) => a.rank - b.rank), [teams]);
  const hasDuplicateRanks = useMemo(() => new Set(teams.map((t) => Number(t.rank))).size !== teams.length, [teams]);
  const validNames = useMemo(() => teams.every((t) => String(t.name).trim().length > 0), [teams]);
  const ready = teams.length > 0 && validNames && !hasDuplicateRanks && Math.abs(oddsTotal - 100) < 0.06;

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const shared = params.get('config');
    if (!shared) return;
    const decoded = decodeConfig(shared);
    if (!decoded?.teams?.length) return;
    setTeamCount(decoded.teams.length);
    setTeams(decoded.teams);
    setMode(decoded.mode === 'reverse' ? 'reverse' : 'standard');
  }, []);

  useEffect(() => {
    localStorage.setItem('draft-lottery-config', JSON.stringify({ teams, mode }));
  }, [teams, mode]);

  function updateTeam(id, patch) {
    setTeams((current) => {
      const next = current.map((t) => (t.id === id ? { ...t, ...patch } : t));
      if (Object.prototype.hasOwnProperty.call(patch, 'rank')) {
        return next.map((t) => t.customOdds
          ? t
          : { ...t, odds: Number(defaultOddsForRank(t.rank, next.length).toFixed(3)) });
      }
      return next;
    });
  }

  function changeTeamCount(next) {
    next = clamp(Number(next), 2, 32);
    setTeamCount(next);
    setTeams((current) => {
      const kept = current
        .filter((t) => Number(t.rank) >= 1 && Number(t.rank) <= next)
        .sort((a, b) => Number(a.rank) - Number(b.rank));

      const usedRanks = new Set(kept.map((t) => Number(t.rank)));
      let newTeamIndex = 0;
      const result = kept.map((t) => t.customOdds
        ? { ...t }
        : { ...t, odds: Number(defaultOddsForRank(t.rank, next).toFixed(3)) });

      for (let rank = 1; rank <= next; rank += 1) {
        if (!usedRanks.has(rank)) {
          const nameIndex = result.length + newTeamIndex;
          result.push({
            id: crypto.randomUUID(),
            rank,
            name: DEFAULT_TEAM_NAMES[nameIndex] || `Team ${rank}`,
            odds: Number(defaultOddsForRank(rank, next).toFixed(3)),
            customOdds: false,
          });
          newTeamIndex += 1;
        }
      }
      return result.sort((a, b) => Number(a.rank) - Number(b.rank));
    });
  }

  function resetOdds() {
    const defaults = defaultOddsByRank(teams.length);
    setTeams((current) => current.map((t) => ({
      ...t,
      odds: Number(defaults[Number(t.rank) - 1].toFixed(3)),
      customOdds: false,
    })));
    setNotice('Default odds restored.');
    setTimeout(() => setNotice(''), 1800);
  }

  function normalizeEnteredOdds() {
    setTeams((current) => normalizeOdds(current));
    setNotice('Odds normalized to 100%.');
    setTimeout(() => setNotice(''), 1800);
  }

  function randomizeTeamNames() {
    setTeams((current) => current.map((t, i) => ({ ...t, name: `Team ${i + 1}` })));
  }

  function buildWeightedOrder(sourceTeams) {
    let pool = sourceTeams.map((t) => ({ ...t }));
    const order = [];
    while (pool.length) {
      const pick = weightedPick(pool);
      order.push(pick);
      pool = pool.filter((t) => t.id !== pick.id);
    }
    return order;
  }

  function startLottery() {
    if (!ready) {
      setNotice('Fix the configuration before starting the lottery.');
      return;
    }
    const fresh = rankedTeams.map((t) => ({ ...t }));
    const order = buildWeightedOrder(fresh);
    setPlannedOrder(order);
    setRemaining(fresh);
    setDraftResults([]);
    setDraws([]);
    setLastRoll(null);
    setView('lottery');
  }

  function drawNext() {
    if (isDrawing || remaining.length === 0) return;
    setIsDrawing(true);
    const current = [...remaining];
    const orderIndex = mode === 'reverse'
      ? plannedOrder.length - 1 - draftResults.length
      : draftResults.length;
    const pick = plannedOrder[orderIndex];
    if (!pick) {
      setIsDrawing(false);
      return;
    }
    const totalWeight = current.reduce((s, t) => s + (Number(t.odds) || 0), 0);
    const sample = cryptoRandom();
    const revealDelay = autoReveal ? 900 : 250;
    setLastRoll({ team: pick, totalWeight, sample, mode, denominator: current.length });
    setTimeout(() => {
      const selectionIndex = current.findIndex((t) => t.id === pick.id);
      const remainingAfter = current.filter((t) => t.id !== pick.id);
      const pickNumber = orderIndex + 1;
      const result = { ...pick, pickNumber, announcementNumber: draftResults.length + 1 };
      setDraws((d) => [...d, { ...result, remainingCount: current.length }]);
      setDraftResults((d) => [...d, result]);
      setRemaining(remainingAfter);
      setIsDrawing(false);
      if (selectionIndex < 0) return;
    }, revealDelay);
  }

  function revealAll() {
    if (isDrawing || remaining.length === 0) return;
    const batch = [];
    for (let announcementIndex = 0; announcementIndex < remaining.length; announcementIndex += 1) {
      const orderIndex = mode === 'reverse'
        ? plannedOrder.length - 1 - (draftResults.length + announcementIndex)
        : draftResults.length + announcementIndex;
      const pick = plannedOrder[orderIndex];
      if (!pick) continue;
      batch.push({
        ...pick,
        pickNumber: orderIndex + 1,
        announcementNumber: draftResults.length + announcementIndex + 1,
        remainingCount: remaining.length - announcementIndex,
      });
    }
    setDraws((d) => [...d, ...batch]);
    setDraftResults((d) => [...d, ...batch]);
    setRemaining([]);
    setLastRoll(null);
  }

  function resetLottery() {
    setRemaining([]);
    setDraftResults([]);
    setDraws([]);
    setLastRoll(null);
    setPlannedOrder([]);
    setView('setup');
  }

  async function shareConfig() {
    const config = { teams, mode };
    const url = `${location.origin}${location.pathname}?config=${encodedConfig(config)}`;
    try {
      await navigator.clipboard.writeText(url);
      setNotice('Share link copied to clipboard.');
    } catch {
      setNotice('Share link ready — copy it from the address bar.');
      history.replaceState({}, '', `?config=${encodedConfig(config)}`);
    }
    setTimeout(() => setNotice(''), 2200);
  }

  function exportAudit() {
    const payload = {
      generatedAt: new Date().toISOString(),
      mode,
      defaultOddsModel: 'Quadratic inverse standings weighting: rank 1 = 1²x, rank 2 = 2²x, ..., last place = N²x, normalized to 100%.',
      configuredTeams: rankedTeams,
      lotteryDraws: draws,
      finalDraftOrder: [...draftResults].sort((a, b) => a.pickNumber - b.pickNumber),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `draft-lottery-audit-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const orderedResults = useMemo(() => [...draftResults].sort((a, b) => a.pickNumber - b.pickNumber), [draftResults]);
  const nextPickLabel = mode === 'standard' ? `Pick ${draftResults.length + 1}` : `Reveal #${teams.length - draftResults.length} pick`;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand" onClick={() => setView('setup')} role="button" tabIndex={0}>
          <div className="brand-mark"><Sparkles size={17} /></div>
          <div>
            <div className="brand-title">Draft Lottery Studio</div>
            <div className="brand-subtitle">Custom • transparent • local-first</div>
          </div>
        </div>
        <div className="top-actions">
          {view !== 'setup' && <button className="ghost-button" onClick={resetLottery}><ArrowLeft size={16}/> Setup</button>}
          <button className="ghost-button" onClick={() => setShowHelp(true)}><CircleHelp size={16}/> How it works</button>
        </div>
      </header>

      <main className="content">
        {view === 'setup' ? (
          <SetupView
            teamCount={teamCount}
            teams={teams}
            mode={mode}
            setMode={setMode}
            changeTeamCount={changeTeamCount}
            updateTeam={updateTeam}
            rankedTeams={rankedTeams}
            oddsTotal={oddsTotal}
            ready={ready}
            hasDuplicateRanks={hasDuplicateRanks}
            resetOdds={resetOdds}
            normalizeEnteredOdds={normalizeEnteredOdds}
            shareConfig={shareConfig}
            startLottery={startLottery}
          />
        ) : (
          <LotteryView
            mode={mode}
            teams={teams}
            draws={draws}
            orderedResults={orderedResults}
            remaining={remaining}
            isDrawing={isDrawing}
            lastRoll={lastRoll}
            nextPickLabel={nextPickLabel}
            drawNext={drawNext}
            revealAll={revealAll}
            resetLottery={resetLottery}
            autoReveal={autoReveal}
            setAutoReveal={setAutoReveal}
            exportAudit={exportAudit}
          />
        )}
      </main>

      {notice && <div className="toast"><Check size={15}/>{notice}</div>}
      {showHelp && <HelpModal onClose={() => setShowHelp(false)} />}
    </div>
  );
}

function SetupView({ teamCount, teams, mode, setMode, changeTeamCount, updateTeam, rankedTeams, oddsTotal, ready, hasDuplicateRanks, resetOdds, normalizeEnteredOdds, shareConfig, startLottery }) {
  return (
    <div className="page-stack">
      <section className="hero-card">
        <div className="eyebrow"><Zap size={13}/> Lottery control room</div>
        <h1>Build your draft lottery.</h1>
        <p>Configure the league, make the odds explicit, then run a weighted draw where every result can be audited.</p>
        <div className="hero-actions">
          <button className="primary-button" onClick={startLottery} disabled={!ready}><Play size={17} fill="currentColor"/> Start lottery</button>
          <button className="secondary-button" onClick={shareConfig}><Copy size={16}/> Share setup</button>
        </div>
      </section>

      <section className="setup-grid">
        <div className="panel main-panel">
          <div className="panel-header">
            <div>
              <div className="panel-kicker">01 · League setup</div>
              <h2>Teams & standings</h2>
            </div>
            <div className="count-control">
              <button onClick={() => changeTeamCount(teamCount - 1)} disabled={teamCount <= 2}><Minus size={15}/></button>
              <span>{teamCount} teams</span>
              <button onClick={() => changeTeamCount(teamCount + 1)} disabled={teamCount >= 32}><Plus size={15}/></button>
            </div>
          </div>

          <div className="table-wrap">
            <table className="team-table">
              <thead><tr><th>Last year's finish</th><th>Team name</th><th>1st pick odds</th><th></th></tr></thead>
              <tbody>
                {rankedTeams.map((team) => (
                  <tr key={team.id}>
                    <td><input className="rank-input" type="number" min="1" max={teamCount} value={team.rank} onChange={(e) => updateTeam(team.id, { rank: Number(e.target.value) })}/></td>
                    <td><input className="name-input" value={team.name} onChange={(e) => updateTeam(team.id, { name: e.target.value })}/></td>
                    <td>
                      <div className="odds-input"><input type="number" min="0" max="100" step="0.001" value={team.odds} onChange={(e) => updateTeam(team.id, { odds: e.target.value === '' ? '' : Number(e.target.value), customOdds: true })}/><span>%</span></div>
                    </td>
                    <td><div className="odds-bar"><span style={{ width: `${Math.min(100, Math.max(2, Number(team.odds) || 0))}%` }} /></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="table-footer">
            <div className={`validation ${Math.abs(oddsTotal - 100) < 0.06 ? 'valid' : 'warn'}`}>
              {Math.abs(oddsTotal - 100) < 0.06 ? <Check size={15}/> : <Info size={15}/>} Total: <strong>{oddsTotal.toFixed(3)}%</strong>
            </div>
            <div className="inline-actions">
              <button className="mini-button" onClick={normalizeEnteredOdds}>Normalize to 100%</button>
              <button className="mini-button" onClick={resetOdds}>Restore defaults</button>
            </div>
          </div>
          {hasDuplicateRanks && <div className="error-note"><Info size={15}/> Standings ranks must be unique.</div>}
        </div>

        <aside className="panel side-panel">
          <div className="panel-kicker">02 · Lottery style</div>
          <h2>Choose your draw</h2>
          <div className="mode-cards">
            <ModeCard active={mode === 'standard'} title="Standard" icon={<Trophy size={18}/>} copy="The first team drawn gets the #1 pick, then #2, #3, and so on." onClick={() => setMode('standard')}/>
            <ModeCard active={mode === 'reverse'} title="Reverse" icon={<Shuffle size={18}/>} copy="The first team drawn gets the final pick. The last team left gets #1." onClick={() => setMode('reverse')}/>
          </div>
          <div className="info-card">
            <div className="info-icon"><Flame size={16}/></div>
            <div><strong>Default odds</strong><p>Inverse standings, quadratic weighting. A team finishing 8th has 64× the base weight of a team finishing 1st.</p></div>
          </div>
          <div className="side-checks">
            <div><LockKeyhole size={15}/> All randomness happens in the browser.</div>
            <div><Eye size={15}/> Every draw is recorded in an audit trail.</div>
            <div><FileText size={15}/> Export the full draw history as JSON.</div>
          </div>
        </aside>
      </section>
    </div>
  );
}

function ModeCard({ active, title, icon, copy, onClick }) {
  return <button className={`mode-card ${active ? 'active' : ''}`} onClick={onClick}><div className="mode-icon">{icon}</div><div className="mode-content"><div className="mode-title">{title}{active && <Check size={14}/>}</div><div className="mode-copy">{copy}</div></div></button>;
}

function LotteryView({ mode, teams, draws, orderedResults, remaining, isDrawing, lastRoll, nextPickLabel, drawNext, revealAll, resetLottery, autoReveal, setAutoReveal, exportAudit }) {
  const complete = remaining.length === 0 && orderedResults.length === teams.length;
  return (
    <div className="page-stack">
      <section className="lottery-head">
        <div>
          <div className="eyebrow"><span className="live-dot"/> Live lottery · {mode === 'reverse' ? 'Reverse mode' : 'Standard mode'}</div>
          <h1>{complete ? 'Lottery complete.' : isDrawing ? 'Drawing…' : nextPickLabel}</h1>
          <p>{complete ? 'The final draft order is locked below.' : mode === 'reverse' ? 'Teams are announced from the back of the draft toward #1.' : 'Each draw assigns the next available pick.'}</p>
        </div>
        <div className="lottery-actions"><button className="secondary-button" onClick={resetLottery}><RotateCcw size={16}/> Restart</button><button className="secondary-button" onClick={exportAudit} disabled={!draws.length}><Download size={16}/> Audit JSON</button></div>
      </section>

      <section className="lottery-grid">
        <div className="panel draw-panel">
          <div className="draw-topline"><div className="panel-kicker">Draw chamber</div><div className="draw-count">{orderedResults.length} / {teams.length} revealed</div></div>
          <div className={`draw-display ${isDrawing ? 'drawing' : ''}`}>
            {isDrawing ? <div className="shuffle-orb"><Shuffle size={36}/></div> : lastRoll ? <><div className="winner-badge">DRAWN</div><div className="draw-name">{lastRoll.team.name}</div><div className="draw-sub">{mode === 'reverse' ? 'Assigned to the latest available pick' : 'Assigned to the next available pick'}</div></> : complete ? <><div className="winner-badge">FINAL ORDER READY</div><div className="draw-name">{orderedResults.find((r) => r.pickNumber === 1)?.name}</div><div className="draw-sub">#1 pick</div></> : <><div className="draw-placeholder-icon"><Sparkles size={28}/></div><div className="draw-name">Ready to draw</div><div className="draw-sub">The browser's secure random source selects the weighted outcome.</div></>}
          </div>
          <div className="draw-controls">
            <button className="primary-button big" onClick={drawNext} disabled={isDrawing || !remaining.length}><Play size={18} fill="currentColor"/> {complete ? 'Complete' : `Draw ${mode === 'reverse' ? 'next' : ''}`}</button>
            <button className="secondary-button" onClick={revealAll} disabled={isDrawing || !remaining.length}><Zap size={16}/> Reveal all</button>
            <label className="switch-label"><input type="checkbox" checked={autoReveal} onChange={(e) => setAutoReveal(e.target.checked)}/><span className="switch"/> Animate</label>
          </div>
          {lastRoll && <div className="roll-proof"><span>Random sample</span><code>{lastRoll.sample.toFixed(9)}</code><span>· remaining teams {lastRoll.denominator}</span></div>}
        </div>

        <div className="panel order-panel">
          <div className="panel-header compact"><div><div className="panel-kicker">Draft order</div><h2>Locked picks</h2></div><div className="order-mode"><span>{mode === 'reverse' ? 'Back → front' : 'Front → back'}</span></div></div>
          <div className="draft-list">
            {orderedResults.length === 0 ? <div className="empty-order"><Users size={22}/><p>Your revealed picks will appear here.</p></div> : orderedResults.map((team) => <div className="draft-row" key={team.id}><div className="pick-number">{team.pickNumber}</div><div className="pick-team"><strong>{team.name}</strong><span>Last year: #{team.rank} · {formatPct(team.odds)} starting odds</span></div><div className="check-mark"><Check size={15}/></div></div>)}
            {!complete && remaining.length > 0 && <div className="remaining-line"><span>{remaining.length}</span> teams remain in the hat</div>}
          </div>
        </div>
      </section>

      <section className="panel transparency-panel">
        <div className="panel-header compact"><div><div className="panel-kicker">Transparency</div><h2>How the odds work</h2></div><div className="legend"><span><i className="dot starting"/> Starting odds</span><span><i className="dot remaining-dot"/> Still eligible</span></div></div>
        <div className="odds-grid">
          {teams.slice().sort((a,b)=>b.odds-a.odds).map((team) => {
            const still = remaining.some(r => r.id === team.id);
            return <div className={`odds-row ${still ? '' : 'removed'}`} key={team.id}><div className="odds-team"><span className="standing">#{team.rank}</span><strong>{team.name}</strong></div><div className="odds-track"><span style={{ width: `${Math.max(2, Number(team.odds) || 0)}%` }}/></div><div className="odds-value">{formatPct(Number(team.odds) || 0)}</div><div className="status-chip">{still ? 'Eligible' : 'Drawn'}</div></div>;
          })}
        </div>
      </section>

      {draws.length > 0 && <section className="panel audit-panel"><div className="panel-header compact"><div><div className="panel-kicker">Audit trail</div><h2>Draw-by-draw record</h2></div><div className="audit-note"><LockKeyhole size={14}/> Client-side randomness</div></div><div className="audit-table-wrap"><table className="audit-table"><thead><tr><th>#</th><th>Result</th><th>Draft pick</th><th>Eligible teams</th><th>Original odds</th></tr></thead><tbody>{draws.map((d, i) => <tr key={`${d.id}-${i}`}><td>{i+1}</td><td><strong>{d.name}</strong></td><td>#{d.pickNumber}</td><td>{d.remainingCount}</td><td>{formatPct(Number(d.odds)||0)}</td></tr>)}</tbody></table></div></section>}
    </div>
  );
}

function HelpModal({ onClose }) {
  return <div className="modal-backdrop" onClick={onClose}><div className="modal" onClick={e=>e.stopPropagation()}><div className="modal-title"><div><div className="panel-kicker">About the model</div><h2>Simple enough to explain.</h2></div><button className="icon-button" onClick={onClose}><X size={17}/></button></div><div className="help-copy"><p><strong>Default odds:</strong> teams are assigned weights based on the square of their previous rank. With 8 teams, last year's 1st-place team has 1 unit, 2nd has 4 units, … 8th has 64 units. Those weights are normalized to 100%.</p><p><strong>Each draw:</strong> the app samples a random value from the remaining weighted pool, removes the winner, and repeats. The drawn team's displayed starting odds never change; the eligible pool gets smaller.</p><p><strong>Reverse mode:</strong> the exact same weighted draw is used, but the first team drawn receives the final pick, the next receives the penultimate pick, and the last team left receives #1.</p><p><strong>Privacy:</strong> there is no server-side lottery state in this version. Configuration is stored locally and can also be encoded into a shareable URL.</p></div><button className="primary-button full" onClick={onClose}>Got it</button></div></div>;
}

createRoot(document.getElementById('root')).render(<App />);
