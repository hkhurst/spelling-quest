import { useState, useEffect, useRef } from "react";

// ─── STORAGE ──────────────────────────────────────────────────────────────────
const STORAGE_KEY = "spellingQuest_v4";
const ADMIN_PASSWORD = "parent123";

function loadState() {
  try { const r = window.localStorage?.getItem(STORAGE_KEY); if (r) return JSON.parse(r); } catch {}
  return null;
}
function saveState(s) {
  try { window.localStorage?.setItem(STORAGE_KEY, JSON.stringify(s)); } catch {}
}
const DEFAULT_STATE = {
  profiles: {
    child1: { name: "Child 1", coins: 0, wordBanks: [], coinHistory: [] },
    child2: { name: "Child 2", coins: 0, wordBanks: [], coinHistory: [] },
  },
};

// ─── TTS ──────────────────────────────────────────────────────────────────────
function speakWord(word) {
  if (!window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(word);
  u.rate = 0.85; u.pitch = 1.1;
  window.speechSynthesis.speak(u);
}

// ─── LIVES ────────────────────────────────────────────────────────────────────
function calcLives(coins, isFullScore) {
  const base = Math.max(1, Math.floor(coins / 3));
  return isFullScore ? base + 1 : base;
}

// ─── PALETTE / STYLES ─────────────────────────────────────────────────────────
const J = {
  darkGreen: "#0a1628", midGreen: "#0d2d5e", leafGreen: "#1565c0",
  limeGreen: "#42a5f5", gold: "#ffd600", amber: "#ff8f00",
  red: "#e53935", cream: "#e8f4fd", bark: "#1a3a6b",
  lightBark: "#5b8ab8", coin: "#ffc107",
};
const FONT = "'Courier New', Courier, 'Lucida Console', monospace";
const S = {
  app: { minHeight: "100vh", background: "linear-gradient(180deg,#040e1c 0%,#0a1628 40%,#0d2d5e 100%)", fontFamily: FONT, color: J.cream, position: "relative", overflow: "hidden" },
  bg: { position: "fixed", top: 0, left: 0, right: 0, bottom: 0, pointerEvents: "none", zIndex: 0, background: `radial-gradient(ellipse at 10% 20%,rgba(21,101,192,.10) 0%,transparent 50%),radial-gradient(ellipse at 90% 80%,rgba(66,165,245,.07) 0%,transparent 50%)` },
  wrap: { position: "relative", zIndex: 1, maxWidth: 780, margin: "0 auto", padding: "20px 16px" },
  card: { background: "rgba(10,22,40,.88)", border: `2px solid ${J.leafGreen}`, borderRadius: 20, padding: 24, backdropFilter: "blur(8px)", boxShadow: "0 8px 32px rgba(0,0,0,.5),inset 0 1px 0 rgba(66,165,245,.15)" },
  btn: (color = J.leafGreen, text = "#fff") => ({ background: `linear-gradient(135deg,${color},${color}cc)`, color: text, border: `2px solid ${color}`, borderRadius: 12, padding: "10px 22px", fontSize: 16, fontFamily: FONT, cursor: "pointer", boxShadow: `0 4px 12px ${color}44`, transition: "all .15s", letterSpacing: .5 }),
  input: { background: "rgba(0,0,0,.5)", border: `2px solid ${J.leafGreen}`, borderRadius: 12, color: J.cream, fontSize: 22, padding: "10px 16px", fontFamily: FONT, textAlign: "center", outline: "none", width: "100%", boxSizing: "border-box", letterSpacing: 3 },
  title: { fontSize: 38, color: J.gold, textShadow: `0 0 20px ${J.amber}88,2px 2px 0 #0a1628`, margin: 0, letterSpacing: 2, fontFamily: FONT },
  h2: { fontSize: 26, color: J.limeGreen, margin: "0 0 16px", fontFamily: FONT },
  coinBadge: { display: "inline-flex", alignItems: "center", gap: 6, background: "rgba(255,193,7,.15)", border: `2px solid ${J.coin}`, borderRadius: 20, padding: "4px 14px", fontSize: 18, color: J.coin, fontWeight: "bold" },
};

// ─── FRESH TEST STATE ─────────────────────────────────────────────────────────
// Kept in main App so it survives navigating to the game and back
function freshTest() {
  return { round: 1, wordIdx: 0, phase: "show", scores: {}, doOvers: 3, coinsAlreadyAwarded: 0 };
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN APP
// ═══════════════════════════════════════════════════════════════════════════════
export default function SpellingQuest() {
  const [appState, setAppState]     = useState(() => loadState() || DEFAULT_STATE);
  const [screen, setScreen]         = useState("home");
  const [activeProfile, setActiveProfile] = useState(null);
  const [testWords, setTestWords]   = useState(null);   // word list for current test
  const [adminAuthed, setAdminAuthed] = useState(false);
  const [gameLives, setGameLives]   = useState(3);
  const [fromTest, setFromTest]     = useState(false);  // did we leave for a game mid-test?

  // ── ALL TEST STATE LIVES HERE so game navigation doesn't reset it ──────────
  const [ts, setTs] = useState(freshTest());  // ts = testState
  function patchTs(patch) { setTs(s => ({ ...s, ...patch })); }

  useEffect(() => { saveState(appState); }, [appState]);

  function updateProfile(pid, fn) {
    setAppState(s => ({ ...s, profiles: { ...s.profiles, [pid]: fn(s.profiles[pid]) } }));
  }
  function awardCoins(pid, amount, reason) {
    updateProfile(pid, p => ({
      ...p, coins: p.coins + amount,
      coinHistory: [{ amount, reason, date: new Date().toLocaleDateString() }, ...(p.coinHistory || [])].slice(0, 50),
    }));
  }
  function spendCoins(pid, amount, reason) {
    updateProfile(pid, p => ({
      ...p, coins: Math.max(0, p.coins - amount),
      coinHistory: [{ amount: -amount, reason, date: new Date().toLocaleDateString() }, ...(p.coinHistory || [])].slice(0, 50),
    }));
  }

  const profile = activeProfile ? appState.profiles[activeProfile] : null;

  // Called from round-break screen when child taps Play
  function handleRoundBreakPlay(roundCoins) {
    if (roundCoins > 0) awardCoins(activeProfile, roundCoins, `Round ${ts.round} coins`);
    patchTs({ coinsAlreadyAwarded: ts.coinsAlreadyAwarded + roundCoins });
    const newCoins = profile.coins + roundCoins;
    setGameLives(calcLives(newCoins, false));
    setFromTest(true);
    setScreen("game");
  }

  // Called when the full test finishes
  function handleTestComplete(totalEarned, isFullScore) {
    const remaining = Math.max(0, totalEarned - ts.coinsAlreadyAwarded);
    awardCoins(activeProfile, remaining, "Spelling test complete");
    setTestWords(null);
    setTs(freshTest());
    setFromTest(false);
    setScreen("profile");
  }

  return (
    <div style={S.app}>
      <div style={S.bg} />
      <div style={S.wrap}>

        {screen === "home" && (
          <HomeScreen profiles={appState.profiles}
            onSelectProfile={pid => { setActiveProfile(pid); setScreen("profile"); }}
            onAdmin={() => setScreen(adminAuthed ? "admin" : "adminlogin")}
          />
        )}

        {screen === "adminlogin" && (
          <AdminLogin onSuccess={() => { setAdminAuthed(true); setScreen("admin"); }} onBack={() => setScreen("home")} />
        )}

        {screen === "admin" && (
          <AdminScreen appState={appState} setAppState={setAppState}
            onBack={() => setScreen("home")}
            onStartTest={(pid, words) => {
              setActiveProfile(pid); setTestWords(words); setTs(freshTest()); setScreen("test");
            }}
          />
        )}

        {screen === "profile" && profile && (
          <ProfileScreen pid={activeProfile} profile={profile}
            onBack={() => setScreen("home")}
            onStartTest={words => { setTestWords(words); setTs(freshTest()); setScreen("test"); }}
            onArcade={() => setScreen("arcade")}
          />
        )}

        {screen === "test" && profile && testWords && (
          <TestScreen
            pid={activeProfile} profile={profile} words={testWords}
            ts={ts} patchTs={patchTs}
            onRoundBreakPlay={handleRoundBreakPlay}
            onComplete={handleTestComplete}
            onBack={() => { setTestWords(null); setTs(freshTest()); setScreen("profile"); }}
          />
        )}

        {screen === "arcade" && profile && (
          <ArcadeScreen pid={activeProfile} profile={profile}
            onBack={() => setScreen("profile")}
            onPlayGame={() => { setGameLives(calcLives(profile.coins, false)); setScreen("game"); }}
            onBuyDoover={() => { if (profile.coins >= 10) spendCoins(activeProfile, 10, "Bought do-over"); }}
          />
        )}

        {screen === "game" && (
          <PlatformerGame lives={gameLives}
            onBack={() => {
              if (fromTest) { setFromTest(false); setScreen("test"); }
              else { setScreen("arcade"); }
            }}
          />
        )}

      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// HOME
// ═══════════════════════════════════════════════════════════════════════════════
function HomeScreen({ profiles, onSelectProfile, onAdmin }) {
  return (
    <div style={{ textAlign: "center" }}>
      <div style={{ marginBottom: 8, fontSize: 40 }}>🌊</div>
      <h1 style={S.title}>Spelling Quest</h1>
      <p style={{ color: J.limeGreen, fontSize: 18, marginTop: 4, marginBottom: 40 }}>Word Adventure</p>
      <div style={{ display: "flex", gap: 20, justifyContent: "center", flexWrap: "wrap", marginBottom: 40 }}>
        {["child1", "child2"].map(pid => (
          <button key={pid} onClick={() => onSelectProfile(pid)} style={{ ...S.card, cursor: "pointer", border: `3px solid ${J.leafGreen}`, minWidth: 180, background: "rgba(10,22,40,.92)" }}>
            <div style={{ fontSize: 56 }}>{pid === "child1" ? "🦁" : "🐒"}</div>
            <div style={{ fontSize: 22, color: J.gold, marginTop: 8 }}>{profiles[pid].name}</div>
            <div style={S.coinBadge}>🪙 {profiles[pid].coins}</div>
          </button>
        ))}
      </div>
      <button onClick={onAdmin} style={S.btn(J.bark, J.cream)}>⚙️ Parent / Admin</button>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// ADMIN LOGIN
// ═══════════════════════════════════════════════════════════════════════════════
function AdminLogin({ onSuccess, onBack }) {
  const [pw, setPw] = useState(""); const [err, setErr] = useState(false);
  function attempt() {
    if (pw === ADMIN_PASSWORD) onSuccess();
    else { setErr(true); setPw(""); setTimeout(() => setErr(false), 1800); }
  }
  return (
    <div style={{ maxWidth: 380, margin: "60px auto", textAlign: "center" }}>
      <div style={S.card}>
        <div style={{ fontSize: 48, marginBottom: 12 }}>🔒</div>
        <h2 style={{ ...S.h2, textAlign: "center" }}>Parent Login</h2>
        <input style={{ ...S.input, fontSize: 20, marginBottom: 14, letterSpacing: 6, borderColor: err ? J.red : J.leafGreen }}
          type="password" placeholder="password" value={pw}
          onChange={e => setPw(e.target.value)} onKeyDown={e => e.key === "Enter" && attempt()} autoComplete="off" />
        {err && <div style={{ color: J.red, marginBottom: 10, fontSize: 14 }}>Incorrect password.</div>}
        <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
          <button onClick={onBack} style={S.btn(J.bark)}>← Back</button>
          <button onClick={attempt} style={S.btn(J.leafGreen)}>Enter</button>
        </div>
        <p style={{ color: J.lightBark, fontSize: 12, marginTop: 16 }}>Default: parent123</p>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// ADMIN
// ═══════════════════════════════════════════════════════════════════════════════
function AdminScreen({ appState, setAppState, onBack, onStartTest }) {
  const [tab, setTab] = useState("words");
  const [pid, setPid] = useState("child1");
  const [newWord, setNewWord] = useState("");
  const [bulkText, setBulkText] = useState("");
  const [showBulk, setShowBulk] = useState(false);
  const [newWeek, setNewWeek] = useState(() => `Week of ${new Date().toLocaleDateString("en-GB",{day:"2-digit",month:"short"})}`);
  const [selWords, setSelWords] = useState([]);
  const [editName, setEditName] = useState("");
  const [coinAmt, setCoinAmt] = useState("");
  const [coinPid, setCoinPid] = useState("child1");
  const [coinMsg, setCoinMsg] = useState("");

  const prof = appState.profiles[pid];

  function pushWords(list) {
    const valid = list.map(w => w.trim().toLowerCase()).filter(w => w);
    if (!valid.length) return;
    setAppState(s => {
      const banks = s.profiles[pid].wordBanks || [];
      const wi = banks.findIndex(b => b.week === newWeek);
      let nb;
      if (wi >= 0) { const wk = { ...banks[wi] }; valid.forEach(w => { if (!wk.words.includes(w)) wk.words = [...wk.words, w]; }); nb = banks.map((b,i) => i===wi?wk:b); }
      else nb = [...banks, { week: newWeek, words: [...new Set(valid)] }];
      return { ...s, profiles: { ...s.profiles, [pid]: { ...s.profiles[pid], wordBanks: nb } } };
    });
  }

  function removeWord(week, word) {
    setAppState(s => {
      const banks = s.profiles[pid].wordBanks.map(b => b.week===week ? {...b,words:b.words.filter(w=>w!==word)} : b).filter(b=>b.words.length>0);
      return { ...s, profiles: { ...s.profiles, [pid]: { ...s.profiles[pid], wordBanks: banks } } };
    });
  }

  function saveName() {
    const n = editName.trim(); if (!n) return;
    setAppState(s => ({ ...s, profiles: { ...s.profiles, [pid]: { ...s.profiles[pid], name: n } } }));
    setEditName("");
  }

  function addCoins(p) {
    const amt = parseInt(coinAmt); if (isNaN(amt)||amt<=0) return;
    setAppState(s => { const pr=s.profiles[p]; return {...s,profiles:{...s.profiles,[p]:{...pr,coins:pr.coins+amt,coinHistory:[{amount:amt,reason:"Added by parent",date:new Date().toLocaleDateString()},...(pr.coinHistory||[])].slice(0,50)}}}; });
    setCoinMsg(`+${amt} coins → ${appState.profiles[p].name}!`); setCoinAmt(""); setTimeout(()=>setCoinMsg(""),2500);
  }

  const allWords = (prof.wordBanks||[]).flatMap(b=>b.words.map(w=>({word:w,week:b.week})));
  const TABS = [["words","📚 Words"],["testbuilder","🧪 Test Builder"],["names","✏️ Names"],["coins","🪙 Coins"]];

  return (
    <div>
      <div style={{display:"flex",alignItems:"center",gap:16,marginBottom:24}}>
        <button onClick={onBack} style={S.btn(J.bark)}>← Back</button>
        <h2 style={{...S.h2,margin:0}}>⚙️ Admin Area</h2>
      </div>
      <div style={{display:"flex",gap:10,marginBottom:20}}>
        {["child1","child2"].map(p=>(
          <button key={p} onClick={()=>setPid(p)} style={S.btn(pid===p?J.leafGreen:J.bark)}>{appState.profiles[p].name}</button>
        ))}
      </div>
      <div style={{display:"flex",gap:8,marginBottom:20,flexWrap:"wrap"}}>
        {TABS.map(([t,l])=>(
          <button key={t} onClick={()=>setTab(t)} style={{...S.btn(tab===t?J.gold:J.bark,tab===t?J.darkGreen:J.cream),fontSize:14}}>{l}</button>
        ))}
      </div>

      {tab==="words" && (
        <div style={S.card}>
          <div style={{display:"flex",gap:10,flexWrap:"wrap",marginBottom:10,alignItems:"flex-end"}}>
            <div style={{display:"flex",flexDirection:"column",gap:4}}>
              <label style={{color:J.lightBark,fontSize:12}}>Single word</label>
              <input style={{...S.input,width:160,fontSize:15}} placeholder="e.g. umbrella" value={newWord} onChange={e=>setNewWord(e.target.value)} onKeyDown={e=>e.key==="Enter"&&(pushWords([newWord]),setNewWord(""))} />
            </div>
            <div style={{display:"flex",flexDirection:"column",gap:4}}>
              <label style={{color:J.lightBark,fontSize:12}}>Week label</label>
              <input style={{...S.input,width:190,fontSize:13}} placeholder="Week of..." value={newWeek} onChange={e=>setNewWeek(e.target.value)} />
            </div>
            <button onClick={()=>{pushWords([newWord]);setNewWord("");}} style={{...S.btn(J.limeGreen,J.darkGreen),alignSelf:"flex-end"}}>+ Add</button>
            <button onClick={()=>setShowBulk(b=>!b)} style={{...S.btn(showBulk?J.amber:J.bark),alignSelf:"flex-end"}}>{showBulk?"✕ Close bulk":"📋 Bulk add"}</button>
          </div>
          {showBulk && (
            <div style={{marginTop:10,padding:14,background:"rgba(21,101,192,.1)",borderRadius:12,border:`1px solid ${J.bark}`}}>
              <p style={{color:J.limeGreen,fontSize:13,margin:"0 0 8px"}}>One word per line:</p>
              <textarea style={{...S.input,textAlign:"left",letterSpacing:1,height:160,resize:"vertical",fontSize:15,lineHeight:1.8,padding:"10px 14px"}}
                placeholder={"umbrella\nelephant\nbecause\nthought"} value={bulkText} onChange={e=>setBulkText(e.target.value)} />
              <div style={{display:"flex",gap:10,marginTop:10,alignItems:"center"}}>
                <button onClick={()=>{pushWords(bulkText.split("\n"));setBulkText("");setShowBulk(false);}} style={S.btn(J.leafGreen)}>
                  ✓ Add {bulkText.split("\n").filter(w=>w.trim()).length} words
                </button>
                <span style={{color:J.lightBark,fontSize:13}}>→ {newWeek}</span>
              </div>
            </div>
          )}
          {(prof.wordBanks||[]).length===0 && <p style={{color:J.lightBark,marginTop:12}}>No words yet.</p>}
          {(prof.wordBanks||[]).map(bank=>(
            <div key={bank.week} style={{marginTop:16}}>
              <div style={{color:J.gold,fontSize:13,marginBottom:6}}>📅 {bank.week} — {bank.words.length} word{bank.words.length!==1?"s":""}</div>
              <div style={{display:"flex",flexWrap:"wrap",gap:8}}>
                {bank.words.map(w=>(
                  <span key={w} style={{background:"rgba(21,101,192,.2)",border:`1px solid ${J.leafGreen}`,borderRadius:8,padding:"4px 10px",fontSize:14,display:"flex",alignItems:"center",gap:6}}>
                    {w}<span onClick={()=>removeWord(bank.week,w)} style={{cursor:"pointer",color:J.red,fontWeight:"bold"}}>✕</span>
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab==="testbuilder" && (
        <div style={S.card}>
          <p style={{color:J.limeGreen,marginTop:0}}>Select words for a custom test:</p>
          {allWords.length===0 && <p style={{color:J.lightBark}}>No words yet.</p>}
          <div style={{display:"flex",flexWrap:"wrap",gap:8,marginBottom:20}}>
            {allWords.map(({word,week})=>{
              const sel=selWords.includes(word);
              return (
                <button key={word} onClick={()=>setSelWords(sw=>sel?sw.filter(w=>w!==word):[...sw,word])}
                  style={{...S.btn(sel?J.gold:J.bark,sel?J.darkGreen:J.cream),fontSize:13,padding:"5px 12px"}}>
                  {sel?"✓ ":""}{word}<span style={{fontSize:10,opacity:.7,marginLeft:4}}>({week})</span>
                </button>
              );
            })}
          </div>
          {selWords.length>0 && (
            <div style={{display:"flex",gap:10,alignItems:"center",flexWrap:"wrap"}}>
              <span style={{color:J.gold}}>{selWords.length} selected</span>
              <button onClick={()=>onStartTest(pid,selWords)} style={S.btn(J.leafGreen)}>🚀 Start Test</button>
              <button onClick={()=>setSelWords([])} style={S.btn(J.bark)}>Clear</button>
            </div>
          )}
        </div>
      )}

      {tab==="names" && (
        <div style={S.card}>
          <p style={{color:J.limeGreen,marginTop:0}}>Edit child names:</p>
          {["child1","child2"].map(p=>(
            <div key={p} style={{marginBottom:16,display:"flex",gap:10,alignItems:"center"}}>
              <span style={{fontSize:24}}>{p==="child1"?"🦁":"🐒"}</span>
              <input style={{...S.input,width:180,fontSize:15}} placeholder={appState.profiles[p].name}
                value={p===pid?editName:""} onFocus={()=>{setPid(p);setEditName(appState.profiles[p].name);}} onChange={e=>setEditName(e.target.value)} />
              <button onClick={saveName} style={S.btn(J.limeGreen,J.darkGreen)}>Save</button>
            </div>
          ))}
        </div>
      )}

      {tab==="coins" && (
        <div style={S.card}>
          <p style={{color:J.limeGreen,marginTop:0}}>Manage coin balances:</p>
          {["child1","child2"].map(p=>(
            <div key={p} style={{marginBottom:20,padding:16,background:"rgba(21,101,192,.1)",borderRadius:12,border:`1px solid ${J.bark}`}}>
              <div style={{display:"flex",alignItems:"center",gap:12,marginBottom:12,flexWrap:"wrap"}}>
                <span style={{fontSize:24}}>{p==="child1"?"🦁":"🐒"}</span>
                <span style={{color:J.cream,fontWeight:"bold",fontSize:18}}>{appState.profiles[p].name}</span>
                <span style={S.coinBadge}>🪙 {appState.profiles[p].coins}</span>
                <span style={{color:J.lightBark,fontSize:13}}>= {Math.max(1,Math.floor(appState.profiles[p].coins/3))} lives</span>
              </div>
              <div style={{display:"flex",gap:8,flexWrap:"wrap",alignItems:"center"}}>
                <input style={{...S.input,width:110,fontSize:16}} type="number" placeholder="amount" min="1"
                  value={coinPid===p?coinAmt:""} onFocus={()=>setCoinPid(p)} onChange={e=>{setCoinPid(p);setCoinAmt(e.target.value);}} />
                <button onClick={()=>addCoins(p)} style={S.btn(J.limeGreen,J.darkGreen)}>+ Add coins</button>
                <button onClick={()=>setAppState(s=>({...s,profiles:{...s.profiles,[p]:{...s.profiles[p],coins:0,coinHistory:[]}}}))} style={{...S.btn(J.red),fontSize:13,padding:"8px 14px"}}>Reset</button>
              </div>
            </div>
          ))}
          {coinMsg && <div style={{color:J.gold,fontSize:16,padding:"8px 14px",background:"rgba(255,193,7,.1)",borderRadius:8}}>✓ {coinMsg}</div>}
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// PROFILE
// ═══════════════════════════════════════════════════════════════════════════════
function ProfileScreen({ pid, profile, onBack, onStartTest, onArcade }) {
  const [selWeek, setSelWeek] = useState(null);
  const weeks = profile.wordBanks || [];
  const words = selWeek ? (weeks.find(b=>b.week===selWeek)?.words||[]) : weeks[weeks.length-1]?.words||[];
  const lives = Math.max(1, Math.floor(profile.coins/3));
  return (
    <div>
      <div style={{display:"flex",alignItems:"center",gap:16,marginBottom:20,flexWrap:"wrap"}}>
        <button onClick={onBack} style={S.btn(J.bark)}>← Back</button>
        <h2 style={{...S.h2,margin:0}}>{pid==="child1"?"🦁":"🐒"} {profile.name}</h2>
        <span style={S.coinBadge}>🪙 {profile.coins}</span>
        <span style={{color:J.red,fontSize:14}}>❤️ {lives} lives</span>
      </div>
      <div style={{display:"flex",gap:12,flexWrap:"wrap",marginBottom:24}}>
        <button onClick={onArcade} style={S.btn(J.amber)}>🕹️ Arcade</button>
      </div>
      <div style={S.card}>
        <h3 style={{color:J.gold,marginTop:0}}>📚 This Week's Test</h3>
        {weeks.length===0 && <p style={{color:J.lightBark}}>No words yet — ask a parent to add some in Admin.</p>}
        {weeks.length>1 && (
          <div style={{display:"flex",flexWrap:"wrap",gap:8,marginBottom:14}}>
            {weeks.map(b=>(
              <button key={b.week} onClick={()=>setSelWeek(b.week)}
                style={{...S.btn((selWeek||weeks[weeks.length-1].week)===b.week?J.leafGreen:J.bark),fontSize:13,padding:"5px 12px"}}>{b.week}</button>
            ))}
          </div>
        )}
        {words.length>0 && (
          <>
            <div style={{display:"flex",flexWrap:"wrap",gap:8,marginBottom:16}}>
              {words.map(w=>(
                <span key={w} style={{background:"rgba(21,101,192,.15)",border:`1px solid ${J.leafGreen}`,borderRadius:8,padding:"4px 12px",fontSize:15}}>{w}</span>
              ))}
            </div>
            <button onClick={()=>onStartTest(words)} style={S.btn(J.leafGreen)}>🚀 Start Test ({words.length} words)</button>
          </>
        )}
      </div>
      {(profile.coinHistory||[]).length>0 && (
        <div style={{...S.card,marginTop:20}}>
          <h3 style={{color:J.gold,marginTop:0}}>🏆 Recent History</h3>
          {profile.coinHistory.slice(0,8).map((h,i)=>(
            <div key={i} style={{display:"flex",justifyContent:"space-between",padding:"4px 0",borderBottom:"1px solid rgba(21,101,192,.15)",fontSize:14}}>
              <span style={{color:J.cream}}>{h.reason}</span>
              <span style={{color:h.amount>=0?J.coin:J.red}}>{h.amount>=0?"+":""}{h.amount} 🪙</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// TEST SCREEN  — receives ts/patchTs from App so state survives game navigation
// ═══════════════════════════════════════════════════════════════════════════════
function TestScreen({ pid, profile, words, ts, patchTs, onRoundBreakPlay, onComplete, onBack }) {
  const { round, wordIdx, phase, scores, doOvers, coinsAlreadyAwarded } = ts;
  const inputRef = useRef();
  const currentWord = words[wordIdx];

  // Trigger word presentation whenever we enter phase==="show"
  useEffect(() => {
    if (phase !== "show") return;
    patchTs({ feedback: null }); // clear any stale feedback
    const word = words[wordIdx];
    if (round === 1) {
      patchTs({ showWord: true });
      speakWord(word);
      const t = setTimeout(() => {
        patchTs({ showWord: false, phase: "input" });
        setTimeout(() => inputRef.current?.focus(), 60);
      }, 2500);
      return () => clearTimeout(t);
    } else {
      patchTs({ showWord: false });
      speakWord(word);
      const t = setTimeout(() => {
        patchTs({ phase: "input" });
        setTimeout(() => inputRef.current?.focus(), 60);
      }, 1200);
      return () => clearTimeout(t);
    }
  }, [wordIdx, round, phase]);

  // ── Coin tallying helpers ────────────────────────────────────────────────────
  function coinsForEntry(entry) {
    if (!entry?.correct) return 0;
    const a = entry.attempts || 0;
    return a === 0 ? 3 : a === 1 ? 2 : 1;
  }

  function roundCoins(r, sc) {
    return words.reduce((sum, w) => sum + coinsForEntry(sc[`${r}-${w}`]), 0);
  }

  // ── Submission ───────────────────────────────────────────────────────────────
  function submitAnswer() {
    const answer = ts.inputVal?.trim().toLowerCase() || "";
    const correct = answer === currentWord.toLowerCase();
    const key = `${round}-${currentWord}`;
    const prev = scores[key]?.attempts || 0;
    if (correct) {
      const newScores = { ...scores, [key]: { attempts: prev, correct: true } };
      patchTs({ scores: newScores, feedback: "correct" });
      setTimeout(() => advanceWord(newScores), 1000);
    } else {
      patchTs({ feedback: "wrong" });
    }
  }

  function useDoOver() {
    if (doOvers <= 0) return;
    const key = `${round}-${currentWord}`;
    patchTs({ doOvers: doOvers - 1, scores: { ...scores, [key]: { attempts: (scores[key]?.attempts || 0) + 1, correct: false } }, inputVal: "", feedback: null });
    setTimeout(() => inputRef.current?.focus(), 60);
  }

  function skipWord() {
    const key = `${round}-${currentWord}`;
    const newScores = { ...scores, [key]: { ...(scores[key] || {}), skipped: true } };
    patchTs({ scores: newScores, feedback: null });
    advanceWord(newScores);
  }

  function advanceWord(latestScores) {
    patchTs({ inputVal: "", feedback: null });
    if (wordIdx + 1 < words.length) {
      patchTs({ wordIdx: wordIdx + 1, phase: "show" });
    } else if (round < 3) {
      // End of round — show break screen
      patchTs({ phase: "break" });
    } else {
      // All done — compute final totals
      let total = 0; let allFirst = true;
      words.forEach(w => {
        const e = latestScores[`3-${w}`];
        if (e?.correct) { const a = e.attempts||0; total += a===0?3:a===1?2:1; if (a!==0) allFirst=false; }
        else allFirst = false;
      });
      const full = allFirst && total === words.length * 3;
      patchTs({ phase: "done", totalCoins: total, isFullScore: full });
    }
  }

  // ── BREAK SCREEN (between rounds) ────────────────────────────────────────────
  if (phase === "break") {
    const earned = roundCoins(round, scores);
    const nextLabel = round + 1 === 2 ? "Round 2 — Hear & Write" : "Round 3 — Final Challenge";
    const projectedCoins = profile.coins + earned;
    const projectedLives = Math.max(1, Math.floor(projectedCoins / 3));

    function continueRound() {
      patchTs({ round: round + 1, wordIdx: 0, phase: "show" });
    }

    return (
      <div style={{ textAlign: "center" }}>
        <div style={{ ...S.card, maxWidth: 480, margin: "0 auto" }}>
          <div style={{ fontSize: 52 }}>🎊</div>
          <h2 style={{ color: J.gold }}>Round {round} Complete!</h2>
          <div style={{ background: "rgba(255,193,7,.12)", border: `1px solid ${J.coin}`, borderRadius: 12, padding: "12px 16px", margin: "12px 0" }}>
            <div style={{ color: J.limeGreen, fontSize: 14, marginBottom: 4 }}>Coins earned this round:</div>
            <div style={{ fontSize: 36, color: J.coin }}>🪙 {earned}</div>
          </div>
          <div style={{ background: "rgba(229,57,53,.1)", border: "1px solid #e53935", borderRadius: 12, padding: "10px 16px", margin: "12px 0 20px" }}>
            <div style={{ color: J.cream, fontSize: 13, marginBottom: 4 }}>
              Play now with {projectedCoins} coins ÷ 3 =
            </div>
            <div style={{ fontSize: 22, color: J.red }}>
              {"❤️".repeat(Math.min(projectedLives, 10))}{projectedLives > 10 ? ` ×${projectedLives}` : ""}
              <span style={{ color: J.cream, fontSize: 16, marginLeft: 8 }}>{projectedLives} lives</span>
            </div>
          </div>
          <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
            <button onClick={() => onRoundBreakPlay(earned)} style={{ ...S.btn("#2e7d32"), minWidth: 160 }}>
              🕹️ Play a Game!
            </button>
            <button onClick={continueRound} style={{ ...S.btn(J.leafGreen), minWidth: 160 }}>
              ➡️ {nextLabel}
            </button>
          </div>
          <p style={{ color: J.lightBark, fontSize: 12, marginTop: 14 }}>
            Playing now awards your coins first.
          </p>
        </div>
      </div>
    );
  }

  // ── DONE SCREEN ───────────────────────────────────────────────────────────────
  if (phase === "done") {
    const { totalCoins = 0, isFullScore = false } = ts;
    const remaining = Math.max(0, totalCoins - coinsAlreadyAwarded);
    const newCoins = profile.coins + remaining;
    const lives = calcLives(newCoins, isFullScore);
    return (
      <div style={{ textAlign: "center" }}>
        <div style={{ ...S.card, maxWidth: 500, margin: "0 auto" }}>
          <div style={{ fontSize: 60 }}>{isFullScore ? "🌟" : "🎉"}</div>
          <h2 style={{ color: J.gold }}>{isFullScore ? "PERFECT SCORE!" : "Test Complete!"}</h2>
          {isFullScore && <p style={{ color: J.amber, fontSize: 16 }}>Every word correct first time — bonus life!</p>}
          <p style={{ color: J.limeGreen, fontSize: 18 }}>{profile.name} earned:</p>
          <div style={{ fontSize: 44, color: J.coin, margin: "12px 0" }}>🪙 {remaining}</div>
          {coinsAlreadyAwarded > 0 && (
            <p style={{ color: J.lightBark, fontSize: 13, marginTop: -8, marginBottom: 8 }}>
              (+{coinsAlreadyAwarded} already collected between rounds · total {totalCoins} 🪙)
            </p>
          )}
          <div style={{ background: "rgba(229,57,53,.12)", border: "1px solid #e53935", borderRadius: 12, padding: "12px 16px", margin: "12px 0 18px" }}>
            <div style={{ color: J.cream, fontSize: 14, marginBottom: 6 }}>
              Next game: {newCoins} coins ÷ 3{isFullScore ? " + 1 bonus" : ""} =
            </div>
            <div style={{ fontSize: 28, color: J.red }}>{"❤️".repeat(Math.min(lives,10))} <span style={{ color: J.cream, fontSize: 18 }}>× {lives}</span></div>
          </div>
          <div style={{ marginBottom: 20, textAlign: "left" }}>
            {words.map(w => {
              const e = scores[`3-${w}`];
              const c = coinsForEntry(e);
              return (
                <div key={w} style={{ display: "flex", justifyContent: "space-between", padding: "4px 8px", borderBottom: "1px solid rgba(21,101,192,.2)" }}>
                  <span>{w}</span>
                  <span style={{ color: c > 0 ? J.coin : J.red }}>{"🪙".repeat(c) || "✕"}</span>
                </div>
              );
            })}
          </div>
          <button onClick={() => onComplete(totalCoins, isFullScore)} style={S.btn(J.leafGreen)}>Collect & Continue</button>
        </div>
      </div>
    );
  }

  // ── ACTIVE TEST ───────────────────────────────────────────────────────────────
  const inputVal = ts.inputVal || "";
  const feedback = ts.feedback || null;
  const showWord = ts.showWord || false;
  const roundLabel = ["","👀 Round 1 — See, Hear & Write","👂 Round 2 — Hear & Write","⭐ Round 3 — Final Challenge"][round];
  const progressPct = (wordIdx / words.length) * 100;

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
        <button onClick={onBack} style={{ ...S.btn(J.bark), fontSize: 13, padding: "6px 14px" }}>✕ Quit</button>
        <span style={{ color: J.limeGreen, fontSize: 15, flex: 1 }}>{roundLabel}</span>
        <span style={{ color: J.gold, fontSize: 14 }}>🔄 {doOvers} do-overs</span>
      </div>
      <div style={{ background: "rgba(0,0,0,.3)", borderRadius: 8, height: 10, marginBottom: 20, overflow: "hidden" }}>
        <div style={{ width: `${progressPct}%`, height: "100%", background: `linear-gradient(90deg,${J.leafGreen},${J.limeGreen})`, transition: "width .3s", borderRadius: 8 }} />
      </div>
      <div style={{ textAlign: "right", fontSize: 13, color: J.lightBark, marginTop: -16, marginBottom: 12 }}>
        Word {wordIdx + 1} / {words.length}
      </div>
      <div style={{ ...S.card, textAlign: "center", maxWidth: 480, margin: "0 auto" }}>
        <div style={{ minHeight: 72, display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 16 }}>
          {round === 1 && showWord && phase === "show" && (
            <div style={{ fontSize: 42, color: J.gold, letterSpacing: 4, textShadow: `0 0 20px ${J.amber}` }}>{currentWord}</div>
          )}
          {round === 1 && !showWord && phase === "show" && <div style={{ fontSize: 20, color: J.lightBark }}>Memorise it...</div>}
          {round !== 1 && phase === "show" && <div style={{ fontSize: 20, color: J.lightBark }}>Listen carefully...</div>}
          {phase === "input" && <button onClick={() => speakWord(currentWord)} style={S.btn(J.bark)}>🔊 Hear again</button>}
        </div>
        {phase === "input" && (
          <div>
            <input ref={inputRef}
              style={{ ...S.input, fontSize: 28, marginBottom: 16,
                borderColor: feedback === "correct" ? J.limeGreen : feedback === "wrong" ? J.red : J.leafGreen,
                background: feedback === "correct" ? "rgba(21,101,192,.15)" : feedback === "wrong" ? "rgba(229,57,53,.1)" : "rgba(0,0,0,.5)" }}
              value={inputVal}
              onChange={e => patchTs({ inputVal: e.target.value, feedback: null })}
              onKeyDown={e => e.key === "Enter" && !feedback && submitAnswer()}
              placeholder="type the word..."
              autoComplete="off" autoCorrect="off" autoCapitalize="none"
              spellCheck={false} data-form-type="other" inputMode="text"
            />
            {!feedback && <button onClick={submitAnswer} style={S.btn(J.leafGreen)}>✓ Submit</button>}
            {feedback === "correct" && <div style={{ color: J.limeGreen, fontSize: 22 }}>✅ Correct!</div>}
            {feedback === "wrong" && (
              <div>
                <div style={{ color: J.red, fontSize: 20, marginBottom: 12 }}>❌ Not quite!</div>
                <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
                  {doOvers > 0 && <button onClick={useDoOver} style={S.btn(J.amber)}>🔄 Do-Over ({doOvers} left)</button>}
                  <button onClick={skipWord} style={S.btn(J.bark)}>Skip →</button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      <div style={{ display: "flex", justifyContent: "center", gap: 10, marginTop: 24 }}>
        {[1,2,3].map(r => (
          <div key={r} style={{ width: 14, height: 14, borderRadius: "50%",
            background: r < round ? J.leafGreen : r === round ? J.gold : J.bark,
            border: `2px solid ${r === round ? J.gold : "transparent"}` }} />
        ))}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// ARCADE
// ═══════════════════════════════════════════════════════════════════════════════
function ArcadeScreen({ pid, profile, onBack, onPlayGame, onBuyDoover }) {
  const canBuy = profile.coins >= 10;
  const lives = Math.max(1, Math.floor(profile.coins / 3));
  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 24 }}>
        <button onClick={onBack} style={S.btn(J.bark)}>← Back</button>
        <h2 style={{ ...S.h2, margin: 0 }}>🕹️ Arcade</h2>
        <span style={S.coinBadge}>🪙 {profile.coins}</span>
      </div>
      <div style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
        <div style={{ ...S.card, flex: 1, minWidth: 260, textAlign: "center" }}>
          <div style={{ fontSize: 52 }}>🎮</div>
          <h3 style={{ color: J.gold }}>Quest Run!</h3>
          <p style={{ color: J.limeGreen, fontSize: 14 }}>Run, jump & defeat enemies!</p>
          <div style={{ margin: "10px 0 16px" }}>
            <div style={{ color: J.coin, fontSize: 14, marginBottom: 4 }}>FREE to play</div>
            <div style={{ color: J.red, fontSize: 15 }}>{"❤️".repeat(Math.min(lives,8))}{lives>8?` ×${lives}`:""}</div>
            <div style={{ color: J.lightBark, fontSize: 12, marginTop: 4 }}>({profile.coins} coins ÷ 3 = {lives} life{lives!==1?"s":""})</div>
          </div>
          <button onClick={onPlayGame} style={S.btn(J.leafGreen)}>▶ Play</button>
        </div>
        <div style={{ ...S.card, flex: 1, minWidth: 260, textAlign: "center" }}>
          <div style={{ fontSize: 52 }}>🔄</div>
          <h3 style={{ color: J.gold }}>Buy Do-Overs</h3>
          <p style={{ color: J.limeGreen, fontSize: 14 }}>Extra chance to correct a spelling.</p>
          <div style={{ color: J.coin, marginBottom: 14 }}>Cost: 🪙 10 coins each</div>
          <button onClick={onBuyDoover} disabled={!canBuy} style={{ ...S.btn(canBuy?J.amber:J.bark), opacity: canBuy?1:0.5 }}>
            {canBuy ? "Buy +1 Do-Over" : "Need 10 🪙"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// PLATFORMER
// ═══════════════════════════════════════════════════════════════════════════════
function PlatformerGame({ lives: startLives, onBack }) {
  const [gamePhase, setGamePhase] = useState("instructions");
  const canvasRef = useRef(); const gameRef = useRef({});
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(90);
  const [livesDisplay, setLivesDisplay] = useState(startLives);
  const animRef = useRef();

  if (gamePhase === "instructions") {
    return (
      <div>
        <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 20 }}>
          <button onClick={onBack} style={S.btn(J.bark)}>← Exit</button>
          <h2 style={{ ...S.h2, margin: 0 }}>🕹️ Quest Run!</h2>
        </div>
        <div style={{ ...S.card, maxWidth: 520, margin: "0 auto", textAlign: "center" }}>
          <div style={{ fontSize: 52, marginBottom: 4 }}>🎮</div>
          <h3 style={{ color: J.gold, marginBottom: 6 }}>How to Play</h3>
          <div style={{ color: J.red, fontSize: 18, marginBottom: 18 }}>
            You have {startLives} {"❤️".repeat(Math.min(startLives,10))}
          </div>
          <div style={{ textAlign: "left", marginBottom: 22 }}>
            {[
              ["⬆️  Jump","SPACE or UP arrow — or Jump button"],
              ["👊  Attack","Z, X or RIGHT arrow — or Attack button"],
              ["👟  Stomp","Land on top of an enemy to squash it"],
              ["🪙  Coins","Collect coins for bonus points"],
              ["🏁  Finish","Reach the flag at the end"],
              ["❤️  Lives","Lose a life if an enemy touches you"],
              ["⏱️  Timer","90 seconds — world auto-scrolls!"],
            ].map(([a,d]) => (
              <div key={a} style={{ display:"flex",gap:12,padding:"8px 0",borderBottom:"1px solid rgba(21,101,192,.2)",alignItems:"flex-start" }}>
                <span style={{ color:J.gold,minWidth:130,fontSize:14,fontWeight:"bold",flexShrink:0 }}>{a}</span>
                <span style={{ color:J.cream,fontSize:14 }}>{d}</span>
              </div>
            ))}
          </div>
          <div style={{ background:"rgba(21,101,192,.15)",borderRadius:10,padding:"10px 16px",marginBottom:22 }}>
            <span style={{ color:J.limeGreen,fontSize:13 }}>💡 More coins = more lives! Perfect score = bonus life!</span>
          </div>
          <button onClick={() => setGamePhase("playing")} style={{ ...S.btn(J.leafGreen),fontSize:20,padding:"14px 40px" }}>▶ Start Game</button>
        </div>
      </div>
    );
  }

  return <GameCanvas onBack={onBack} startLives={startLives}
    score={score} setScore={setScore} timeLeft={timeLeft} setTimeLeft={setTimeLeft}
    livesDisplay={livesDisplay} setLivesDisplay={setLivesDisplay}
    gamePhase={gamePhase} setGamePhase={setGamePhase}
    canvasRef={canvasRef} gameRef={gameRef} animRef={animRef} />;
}

// ═══════════════════════════════════════════════════════════════════════════════
// GAME CANVAS
// ═══════════════════════════════════════════════════════════════════════════════
function GameCanvas({ onBack,startLives,score,setScore,timeLeft,setTimeLeft,livesDisplay,setLivesDisplay,gamePhase,setGamePhase,canvasRef,gameRef,animRef }) {
  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const W = canvas.width = 700, H = canvas.height = 320;
    const GRAVITY=.55, JUMP=-12, AUTO_SPEED=2.2, GROUND=H-60, WORLD_WIDTH=3200;
    const GRASS_COL="#2e7d32", GROUND_COL="#4e342e";
    const PLAYER_BODY="#ffd600", PLAYER_SHIRT="#1565c0";
    const ENEMY_COL="#e53935", ENEMY_BELLY="#ff8f00";
    const COIN_COL="#ffd600", COIN_SHINE="#fff176";
    const PLAT_COLS=[{top:"#f9a825",side:"#e65100"},{top:"#2e7d32",side:"#1b5e20"},{top:"#c62828",side:"#7f0000"},{top:"#1565c0",side:"#0d47a1"},{top:"#6a1b9a",side:"#38006b"}];

    let livesLeft=startLives, localScore=0, startTime=Date.now(), running=true, cameraX=0, invincible=0;
    const mkPlayer=()=>({x:120,y:GROUND-44,w:28,h:44,vy:0,onGround:false,attacking:false,attackTimer:0});
    let player=mkPlayer();

    const platforms=[
      {x:350,y:GROUND-80,w:110,h:16,ci:0},{x:550,y:GROUND-120,w:100,h:16,ci:1},{x:750,y:GROUND-70,w:90,h:16,ci:2},
      {x:980,y:GROUND-110,w:110,h:16,ci:0},{x:1180,y:GROUND-80,w:90,h:16,ci:1},{x:1400,y:GROUND-130,w:110,h:16,ci:3},
      {x:1620,y:GROUND-80,w:100,h:16,ci:2},{x:1850,y:GROUND-110,w:90,h:16,ci:4},{x:2080,y:GROUND-70,w:110,h:16,ci:0},
      {x:2320,y:GROUND-120,w:110,h:16,ci:1},{x:2580,y:GROUND-90,w:90,h:16,ci:2},{x:2800,y:GROUND-130,w:100,h:16,ci:3},
    ];
    const enemies=[
      {x:460,y:GROUND-34,w:28,h:34,vx:-1.2,alive:true},{x:680,y:GROUND-34,w:28,h:34,vx:1.1,alive:true},
      {x:880,y:GROUND-34,w:28,h:34,vx:-1.5,alive:true},{x:1100,y:GROUND-34,w:28,h:34,vx:1.2,alive:true},
      {x:1300,y:GROUND-34,w:28,h:34,vx:-1.0,alive:true},{x:1530,y:GROUND-34,w:28,h:34,vx:1.5,alive:true},
      {x:1750,y:GROUND-34,w:28,h:34,vx:-1.3,alive:true},{x:1970,y:GROUND-34,w:28,h:34,vx:1.0,alive:true},
      {x:2200,y:GROUND-34,w:28,h:34,vx:-1.8,alive:true},{x:2450,y:GROUND-34,w:28,h:34,vx:1.3,alive:true},
      {x:2680,y:GROUND-34,w:28,h:34,vx:-1.2,alive:true},{x:2900,y:GROUND-34,w:28,h:34,vx:1.1,alive:true},
    ];
    const coins=[
      {x:420,y:GROUND-52,collected:false},{x:590,y:GROUND-160,collected:false},{x:790,y:GROUND-110,collected:false},
      {x:1020,y:GROUND-150,collected:false},{x:1220,y:GROUND-122,collected:false},{x:1450,y:GROUND-170,collected:false},
      {x:1660,y:GROUND-120,collected:false},{x:1890,y:GROUND-150,collected:false},{x:2120,y:GROUND-110,collected:false},
      {x:2360,y:GROUND-160,collected:false},{x:2620,y:GROUND-130,collected:false},{x:2840,y:GROUND-170,collected:false},
    ];
    const flag={x:WORLD_WIDTH-100,y:GROUND-90};
    const stars=Array.from({length:50},(_,i)=>({x:(i*139)%W,y:(i*47)%(H*.6),r:i%3===0?1.5:1}));

    const keys={}; const onKey=e=>{keys[e.key]=e.type==="keydown";};
    window.addEventListener("keydown",onKey); window.addEventListener("keyup",onKey);
    gameRef.current.jump=()=>{if(player.onGround){player.vy=JUMP;player.onGround=false;}};
    gameRef.current.attack=()=>{player.attacking=true;player.attackTimer=14;};

    function collides(a,b){return a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;}

    function respawn(){
      livesLeft--; setLivesDisplay(livesLeft);
      if(livesLeft<=0){running=false;setGamePhase("dead");return false;}
      player=mkPlayer(); player.x=cameraX+80; invincible=120; return true;
    }

    function drawRR(x,y,w,h,r){
      ctx.beginPath();ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);ctx.quadraticCurveTo(x+w,y,x+w,y+r);
      ctx.lineTo(x+w,y+h-r);ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);ctx.lineTo(x+r,y+h);
      ctx.quadraticCurveTo(x,y+h,x,y+h-r);ctx.lineTo(x,y+r);ctx.quadraticCurveTo(x,y,x+r,y);ctx.closePath();
    }

    function loop(){
      if(!running)return;
      const elapsed=(Date.now()-startTime)/1000;
      const tl=Math.max(0,90-Math.floor(elapsed)); setTimeLeft(tl);
      if(tl<=0){running=false;setGamePhase("dead");return;}

      cameraX+=AUTO_SPEED;
      if(player.x<cameraX+50)player.x=cameraX+50;

      if((keys[" "]||keys["ArrowUp"]||keys["w"])&&player.onGround){player.vy=JUMP;player.onGround=false;}
      if(keys["z"]||keys["x"]||keys["ArrowRight"]){player.attacking=true;player.attackTimer=14;}

      player.vy+=GRAVITY; player.y+=player.vy; player.onGround=false;
      if(player.y+player.h>=GROUND){player.y=GROUND-player.h;player.vy=0;player.onGround=true;}
      platforms.forEach(p=>{
        if(player.vy>=0&&player.x+player.w>p.x&&player.x<p.x+p.w&&player.y+player.h>=p.y&&player.y+player.h<=p.y+p.h+12)
          {player.y=p.y-player.h;player.vy=0;player.onGround=true;}
      });
      if(player.y>H+60||player.x+player.w<cameraX){if(!respawn())return;}

      if(player.attackTimer>0)player.attackTimer--; else player.attacking=false;
      if(invincible>0)invincible--;

      for(let i=0;i<enemies.length;i++){
        const e=enemies[i]; if(!e.alive)continue;
        e.x+=e.vx; if(e.x<0||e.x>WORLD_WIDTH)e.vx*=-1;
        if(player.vy>0&&player.x+player.w>e.x&&player.x<e.x+e.w&&player.y+player.h>=e.y&&player.y+player.h<=e.y+e.h+12)
          {e.alive=false;player.vy=-9;localScore+=10;setScore(localScore);continue;}
        if(player.attacking&&collides({...player,w:player.w+34},e)){e.alive=false;localScore+=10;setScore(localScore);continue;}
        if(invincible===0&&!player.attacking&&collides(player,e)){if(!respawn())return;break;}
      }
      coins.forEach(c=>{if(!c.collected&&collides(player,{x:c.x,y:c.y,w:18,h:18})){c.collected=true;localScore+=5;setScore(localScore);}});
      if(player.x+player.w>=flag.x){running=false;setGamePhase("win");setScore(localScore+50);}

      // ── DRAW ────────────────────────────────────────────────────────────────
      const skyG=ctx.createLinearGradient(0,0,0,H);
      skyG.addColorStop(0,"#0a0020");skyG.addColorStop(.5,"#0d1a4a");skyG.addColorStop(1,"#1a3a6b");
      ctx.fillStyle=skyG;ctx.fillRect(0,0,W,H);

      stars.forEach(s=>{const sx=((s.x-cameraX*.03+W*4)%W+W)%W;ctx.fillStyle=`rgba(255,255,255,${.3+(s.r-1)*.4})`;ctx.beginPath();ctx.arc(sx,s.y,s.r,0,Math.PI*2);ctx.fill();});

      const mx=((W*.75-cameraX*.01+W*2)%W);ctx.fillStyle="#fff9c4";ctx.beginPath();ctx.arc(mx,38,22,0,Math.PI*2);ctx.fill();ctx.fillStyle="#1a3a6b";ctx.beginPath();ctx.arc(mx+8,34,17,0,Math.PI*2);ctx.fill();

      const hillCols=["#1b5e20","#4a148c","#b71c1c","#0d47a1","#e65100"];
      for(let i=0;i<6;i++){const hx=((i*300-cameraX*.12+2400)%(W+300)+W+300)%(W+300)-150;ctx.fillStyle=hillCols[i%5];ctx.globalAlpha=.55;ctx.beginPath();ctx.moveTo(hx,GROUND);ctx.lineTo(hx+150,GROUND-100);ctx.lineTo(hx+300,GROUND);ctx.fill();ctx.globalAlpha=1;}

      const treeCols=["#2e7d32","#1b5e20","#388e3c","#00695c"];
      for(let i=0;i<9;i++){const tx=((i*220-cameraX*.25+2200)%(W+220)+W+220)%(W+220)-110;ctx.fillStyle="#5d4037";ctx.fillRect(tx+28,GROUND-90,12,90);ctx.fillStyle=treeCols[i%4];ctx.beginPath();ctx.arc(tx+34,GROUND-115,30,0,Math.PI*2);ctx.fill();ctx.fillStyle=treeCols[(i+1)%4];ctx.beginPath();ctx.arc(tx+22,GROUND-100,22,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(tx+46,GROUND-100,22,0,Math.PI*2);ctx.fill();}

      const gG=ctx.createLinearGradient(0,GROUND,0,H);gG.addColorStop(0,GROUND_COL);gG.addColorStop(1,"#2c1810");ctx.fillStyle=gG;ctx.fillRect(0,GROUND,W,H-GROUND);ctx.fillStyle=GRASS_COL;ctx.fillRect(0,GROUND,W,10);
      for(let i=0;i<20;i++){const gx=((i*180-cameraX+9000)%W);ctx.fillStyle=i%2===0?"#43a047":"#2e7d32";ctx.fillRect(gx,GROUND-4,3,6);ctx.fillRect(gx+6,GROUND-6,3,8);}

      platforms.forEach(p=>{const px=p.x-cameraX;if(px<-130||px>W+20)return;const pc=PLAT_COLS[p.ci%5];ctx.fillStyle=pc.side;ctx.fillRect(px,p.y+6,p.w,p.h-6);ctx.fillStyle=pc.top;ctx.fillRect(px,p.y,p.w,8);ctx.fillStyle="rgba(255,255,255,.25)";ctx.fillRect(px+4,p.y+1,p.w-8,3);});

      const fx=flag.x-cameraX;
      if(fx>-60&&fx<W+60){ctx.fillStyle="#bdbdbd";ctx.fillRect(fx,GROUND-100,5,100);ctx.fillStyle="#e53935";ctx.fillRect(fx+5,GROUND-100,44,28);ctx.fillStyle="#ffd600";ctx.font="bold 18px monospace";ctx.fillText("★",fx+16,GROUND-80);ctx.fillStyle="#fff";ctx.font="bold 11px monospace";ctx.fillText("FINISH",fx-6,GROUND-108);}

      const t2=Date.now()/400;
      coins.forEach(c=>{if(c.collected)return;const cx=c.x-cameraX;if(cx<-20||cx>W+20)return;const sc=Math.abs(Math.cos(t2))*.7+.3;ctx.save();ctx.translate(cx+9,c.y+9);ctx.scale(sc,1);ctx.fillStyle=COIN_COL;ctx.beginPath();ctx.arc(0,0,9,0,Math.PI*2);ctx.fill();ctx.fillStyle=COIN_SHINE;ctx.beginPath();ctx.arc(-2,-2,4,0,Math.PI*2);ctx.fill();ctx.restore();});

      enemies.forEach(e=>{if(!e.alive)return;const ex=e.x-cameraX;if(ex<-50||ex>W+50)return;const bn=Math.abs(Math.sin(Date.now()/280+e.x*.01))*3,ey=e.y-bn;ctx.fillStyle=ENEMY_COL;ctx.beginPath();ctx.arc(ex+14,ey+14,14,0,Math.PI*2);ctx.fill();ctx.fillStyle=ENEMY_BELLY;ctx.beginPath();ctx.ellipse(ex+14,ey+18,8,6,0,0,Math.PI*2);ctx.fill();ctx.fillStyle="#fff";ctx.beginPath();ctx.arc(ex+9,ey+10,5,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(ex+19,ey+10,5,0,Math.PI*2);ctx.fill();ctx.fillStyle="#212121";ctx.beginPath();ctx.arc(ex+10,ey+11,2.5,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(ex+20,ey+11,2.5,0,Math.PI*2);ctx.fill();ctx.strokeStyle="#7f0000";ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(ex+4,ey+4);ctx.lineTo(ex+12,ey+8);ctx.stroke();ctx.beginPath();ctx.moveTo(ex+24,ey+4);ctx.lineTo(ex+16,ey+8);ctx.stroke();ctx.fillStyle="#7f0000";ctx.beginPath();ctx.ellipse(ex+8,ey+27,5,3,-.3,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.ellipse(ex+20,ey+27,5,3,.3,0,Math.PI*2);ctx.fill();});

      const sd=invincible===0||Math.floor(invincible/5)%2===0;
      if(sd){
        const px2=player.x-cameraX,ls=player.onGround?Math.sin(Date.now()/120)*4:0;
        ctx.fillStyle="#1565c0";ctx.fillRect(px2+4,player.y+30,8,14+ls);ctx.fillRect(px2+16,player.y+30,8,14-ls);
        ctx.fillStyle="#212121";ctx.fillRect(px2+2,player.y+40+ls,12,5);ctx.fillRect(px2+14,player.y+40-ls,12,5);
        ctx.fillStyle=PLAYER_BODY;ctx.fillRect(px2+2,player.y+12,24,20);
        ctx.fillStyle=PLAYER_SHIRT;ctx.fillRect(px2+8,player.y+14,12,18);
        ctx.fillStyle="#ffe0b2";drawRR(ctx,px2+4,player.y,20,16,5);ctx.fill();
        ctx.fillStyle="#5d4037";ctx.fillRect(px2+4,player.y,20,6);
        ctx.fillStyle="#212121";ctx.fillRect(px2+8,player.y+7,3,4);ctx.fillRect(px2+17,player.y+7,3,4);
        ctx.strokeStyle="#212121";ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(px2+14,player.y+13,4,.2,Math.PI-.2);ctx.stroke();
        ctx.fillStyle=PLAYER_BODY;ctx.fillRect(px2-4,player.y+14,8,12);ctx.fillRect(px2+24,player.y+14,8,12);
        if(player.attacking){ctx.fillStyle="rgba(255,214,0,.65)";ctx.beginPath();ctx.arc(px2+player.w+18,player.y+22,20,0,Math.PI*2);ctx.fill();ctx.fillStyle="#ff8f00";ctx.font="bold 16px monospace";ctx.fillText("POW!",px2+player.w+2,player.y+18);}
      }

      for(let i=0;i<Math.min(livesLeft,12);i++){ctx.font="16px monospace";ctx.fillText("❤️",8+i*22,22);}
      if(livesLeft>12){ctx.fillStyle="#fff";ctx.font="12px monospace";ctx.fillText(`×${livesLeft}`,8+12*22,20);}

      animRef.current=requestAnimationFrame(loop);
    }
    animRef.current=requestAnimationFrame(loop);
    return()=>{running=false;cancelAnimationFrame(animRef.current);window.removeEventListener("keydown",onKey);window.removeEventListener("keyup",onKey);};
  },[]);

  return (
    <div>
      <div style={{display:"flex",alignItems:"center",gap:14,marginBottom:12,flexWrap:"wrap"}}>
        <button onClick={onBack} style={S.btn(J.bark)}>← Exit</button>
        <span style={{color:J.gold,fontWeight:"bold"}}>Score: {score}</span>
        <span style={{color:timeLeft<20?J.red:J.limeGreen}}>⏱ {timeLeft}s</span>
        <span style={{color:J.red,fontSize:16}}>{"❤️".repeat(Math.min(livesDisplay,8))}{livesDisplay>8?` ×${livesDisplay}`:""}</span>
      </div>
      <div style={{position:"relative"}}>
        <canvas ref={canvasRef} style={{borderRadius:16,border:`3px solid ${J.leafGreen}`,display:"block",maxWidth:"100%",width:"100%"}} />
        {(gamePhase==="dead"||gamePhase==="win") && (
          <div style={{position:"absolute",top:0,left:0,right:0,bottom:0,background:"rgba(0,0,0,.78)",borderRadius:16,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center"}}>
            <div style={{fontSize:48}}>{gamePhase==="win"?"🏆":"💀"}</div>
            <h2 style={{color:J.gold}}>{gamePhase==="win"?"You made it!":"Game Over!"}</h2>
            <p style={{color:J.limeGreen}}>Score: {score}</p>
            <button onClick={onBack} style={S.btn(J.leafGreen)}>Back</button>
          </div>
        )}
      </div>
      <div style={{marginTop:12,display:"flex",gap:10,flexWrap:"wrap",justifyContent:"flex-end"}}>
        <div style={{color:J.lightBark,fontSize:12,flex:1,alignSelf:"center"}}>⌨️ SPACE/UP = jump | Z/X = attack</div>
        <button onPointerDown={()=>gameRef.current.jump?.()} style={{...S.btn(J.bark),fontSize:20,minWidth:90}}>⬆️ Jump</button>
        <button onPointerDown={()=>gameRef.current.attack?.()} style={{...S.btn(J.amber),fontSize:20,minWidth:100}}>👊 Attack</button>
      </div>
    </div>
  );
}
