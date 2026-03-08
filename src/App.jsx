import { useState, useRef } from "react";

// API keys are now stored securely in Vercel Environment Variables
// No keys in frontend code — all calls go through /api/ routes

const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];

// ── Geocode city name → lat/lng via OpenStreetMap (free, no key needed) ───────
async function geocodeCity(city) {
  const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(city)}&format=json&limit=1`;
  const res = await fetch(url, { headers: { "Accept-Language": "en" } });
  if (!res.ok) throw new Error("Geocoding failed");
  const data = await res.json();
  if (!data.length) throw new Error(`Could not find location: "${city}"`);
  return {
    lat: parseFloat(data[0].lat),
    lng: parseFloat(data[0].lon),
    displayName: data[0].display_name.split(",").slice(0, 2).join(", ")
  };
}

// ── Fetch star chart via our own Vercel API route (keys hidden server-side) ───
async function fetchStarChart(date, lat, lng) {
  const res = await fetch("/api/starchart", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ date, lat, lng })
  });
  if (!res.ok) throw new Error(`Star chart error ${res.status}`);
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  return data.imageUrl;
}

// ── Fallback poems by season ──────────────────────────────────────────────────
const FALLBACK_POEMS = {
  winter: "You arrived when the world held its breath beneath a canopy of ice-clear stars, each one burning fiercer against the frozen dark. The winter sky that night was a cathedral of light, ancient and still, as if the universe had paused to mark your entrance. You were born into the silence before the thaw — and with you, something began to stir.",
  spring: "You came into the world when the sky was drunk on new beginnings, stars trembling through the soft warm air like sparks shaken loose from a fire. The constellations that night leaned closer, curious about the soul arriving beneath them. You were born in the season of becoming — and the universe has been watching you bloom ever since.",
  summer: "You were born beneath a sky so alive it seemed to hum, the summer stars thick and reckless overhead. The night that greeted you was warm with possibility, planets burning low on the horizon like lanterns lit in your honour. The cosmos exhaled slowly that evening — it had been waiting a long time for exactly you.",
  autumn: "You arrived as the stars grew sharp and the sky deepened into its richest blue, autumn stripping everything down to what is true. The constellations that night were ancient storytellers, and your birth gave them a new chapter to tell. You were made from the same fire as those distant suns — patient, luminous, and built to last.",
};
function getFallbackPoem(date) {
  const month = parseInt(date.split("-")[1]);
  if (month === 12 || month <= 2) return FALLBACK_POEMS.winter;
  if (month <= 5) return FALLBACK_POEMS.spring;
  if (month <= 8) return FALLBACK_POEMS.summer;
  return FALLBACK_POEMS.autumn;
}

// ── Fetch poem via our own Vercel API route (keys hidden server-side) ────────
async function fetchPoem(date, time, locationName) {
  try {
    const res = await fetch("/api/poem", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date, time, locationName })
    });
    if (!res.ok) {
      console.error("Poem API error:", res.status);
      return getFallbackPoem(date);
    }
    const data = await res.json();
    if (data.error) { console.error("Poem error:", data.error); return getFallbackPoem(date); }
    return data.poem;
  } catch (e) {
    console.error("Poem fetch failed:", e.message);
    return getFallbackPoem(date);
  }
}

// ── Twinkling star field ──────────────────────────────────────────────────────
function StarField() {
  const stars = Array.from({ length: 240 }, (_, i) => {
    const seed = (i * 2654435761) >>> 0;
    const x = ((seed * 1234567) % 10000) / 100;
    const y = ((seed * 7654321) % 10000) / 100;
    const sz = ((seed % 15) + 3) / 10;
    const dur = 2 + (seed % 40) / 10;
    const del = (seed % 60) / 10;
    const op = 0.15 + (seed % 4) / 10;
    return { x, y, sz, dur, del, op };
  });
  return (
    <svg style={{ position:"fixed",inset:0,width:"100%",height:"100%",pointerEvents:"none",zIndex:0 }}>
      {stars.map((s, i) => (
        <circle key={i} cx={`${s.x}%`} cy={`${s.y}%`} r={s.sz} fill="white" opacity={s.op}>
          <animate attributeName="opacity" values={`${s.op * 0.3};${s.op};${s.op * 0.3}`}
            dur={`${s.dur}s`} begin={`${s.del}s`} repeatCount="indefinite"/>
        </circle>
      ))}
    </svg>
  );
}

// ── Main component ────────────────────────────────────────────────────────────
export default function CosmicBirthMap() {
  const [date, setDate]       = useState("");
  const [time, setTime]       = useState("");
  const [city, setCity]       = useState("");
  const [phase, setPhase]     = useState("idle");
  const [chartUrl, setChartUrl] = useState("");
  const [poem, setPoem]       = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [resolvedLoc, setResolvedLoc] = useState(null);
  const resultRef = useRef(null);

  const formattedDate = date
    ? new Date(date + "T12:00:00").toLocaleDateString("en-US", { year:"numeric", month:"long", day:"numeric" })
    : "";

  const handleReveal = async () => {
    if (!date) { setErrorMsg("Please enter your birth date."); return; }
    if (!city.trim()) { setErrorMsg("Please enter your birth city or location."); return; }
    setErrorMsg(""); setChartUrl(""); setPoem("");
    setPhase("locating");
    try {
      // Step 1: geocode the city
      const loc = await geocodeCity(city.trim());
      setResolvedLoc(loc);
      setPhase("loading");

      // Step 2: fetch star chart + poem in parallel
      const [img, poemText] = await Promise.all([
        fetchStarChart(date, loc.lat, loc.lng),
        fetchPoem(date, time, loc.displayName)
      ]);
      setChartUrl(img);
      setPoem(poemText);
      setPhase("done");
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior:"smooth", block:"start" }), 150);
    } catch (e) {
      console.error(e);
      setErrorMsg(e.message || "Something went wrong. Please try again.");
      setPhase("error");
    }
  };

  const isLoading = phase === "locating" || phase === "loading";
  const statusMsg = phase === "locating"
    ? `Finding ${city} on the map…`
    : "Reconstructing the sky from that night…";

  return (
    <div style={{
      width:"100vw", minHeight:"100vh",
      background:"radial-gradient(ellipse at 30% 10%, #0d0b30 0%, #03030f 80%)",
      color:"#dde4ff", fontFamily:"'EB Garamond', Georgia, serif",
      overflowX:"hidden", position:"relative",
      display:"flex", flexDirection:"column", alignItems:"center",
    }}>
      <link href="https://fonts.googleapis.com/css2?family=EB+Garamond:ital,wght@0,400;0,500;1,400;1,500&family=Cinzel:wght@400;500&display=swap" rel="stylesheet"/>
      <style>{`
        html,body,#root{width:100%;margin:0;padding:0;background:#03030f}
        *{box-sizing:border-box;margin:0;padding:0}
        input[type=date],input[type=time]{color-scheme:dark}
        input:focus{outline:none!important;border-color:rgba(200,180,255,0.55)!important;box-shadow:0 0 0 3px rgba(160,130,255,0.1)!important}
        @keyframes fadeUp{from{opacity:0;transform:translateY(22px)}to{opacity:1;transform:translateY(0)}}
        @keyframes pulse{0%,100%{opacity:0.25}50%{opacity:1}}
        @keyframes revealMap{from{opacity:0;transform:scale(0.95)}to{opacity:1;transform:scale(1)}}
        @keyframes mapGlow{0%,100%{box-shadow:0 0 50px rgba(100,80,220,0.18)}50%{box-shadow:0 0 90px rgba(120,100,255,0.35)}}
        @keyframes shoot{from{left:-10%;opacity:1}to{left:115%;opacity:0}}
        .ifield{
          width:100%;padding:13px 18px;border-radius:10px;
          background:rgba(255,255,255,0.05);
          border:1px solid rgba(160,150,255,0.22);
          color:#dde4ff;font-size:1rem;font-family:'EB Garamond',serif;
          transition:border-color 0.3s,box-shadow 0.3s;
        }
        .ifield::placeholder{color:rgba(180,170,255,0.3)}
        .rbtn{
          padding:15px 52px;border-radius:50px;cursor:pointer;
          background:linear-gradient(135deg,rgba(90,70,200,0.55),rgba(150,70,180,0.45));
          border:1px solid rgba(180,150,255,0.32);
          color:#e8e0ff;font-family:'Cinzel',serif;font-size:0.83rem;
          letter-spacing:0.25em;text-transform:uppercase;
          transition:all 0.35s ease;
        }
        .rbtn:hover:not(:disabled){
          background:linear-gradient(135deg,rgba(110,90,220,0.7),rgba(170,90,200,0.6));
          box-shadow:0 0 36px rgba(140,100,255,0.35);
          transform:translateY(-2px);
        }
        .rbtn:disabled{opacity:0.45;cursor:not-allowed}
      `}</style>

      {/* Background layers */}
      <StarField />
      <div style={{position:"fixed",top:"5%",right:"8%",width:450,height:450,borderRadius:"50%",background:"radial-gradient(circle,rgba(70,35,160,0.11) 0%,transparent 70%)",pointerEvents:"none",zIndex:0}}/>
      <div style={{position:"fixed",bottom:"10%",left:"5%",width:320,height:320,borderRadius:"50%",background:"radial-gradient(circle,rgba(30,70,180,0.09) 0%,transparent 70%)",pointerEvents:"none",zIndex:0}}/>
      <div style={{position:"fixed",top:"45%",left:"50%",transform:"translate(-50%,-50%)",width:700,height:700,borderRadius:"50%",background:"radial-gradient(circle,rgba(50,30,120,0.05) 0%,transparent 70%)",pointerEvents:"none",zIndex:0}}/>
      <div style={{position:"fixed",top:"18%",left:"-5%",width:180,height:"1.5px",background:"linear-gradient(90deg,transparent,rgba(255,255,255,0.8),transparent)",transform:"rotate(-18deg)",zIndex:1,pointerEvents:"none",animation:"shoot 1.4s ease-out 3.5s both"}}/>

      {/* Page content — centered column */}
      <div style={{
        position:"relative",zIndex:2,
        width:"100%",maxWidth:720,
        padding:"68px 28px 100px",
        display:"flex",flexDirection:"column",alignItems:"center",
      }}>

        {/* ── HEADER ── */}
        <div style={{textAlign:"center",marginBottom:56,animation:"fadeUp 1s ease both",width:"100%"}}>
          <div style={{fontSize:"0.65rem",letterSpacing:"0.55em",color:"rgba(180,160,255,0.42)",textTransform:"uppercase",marginBottom:18}}>
            ✦ &nbsp; Celestial Birth Archive &nbsp; ✦
          </div>
          <h1 style={{
            fontFamily:"'Cinzel',serif",fontWeight:400,
            fontSize:"clamp(2.2rem,6vw,3.8rem)",letterSpacing:"0.08em",lineHeight:1.15,
            background:"linear-gradient(155deg,#f2eeff 0%,#b0a0ff 45%,#e2d4ff 100%)",
            WebkitBackgroundClip:"text",WebkitTextFillColor:"transparent",
            marginBottom:20,
          }}>
            Date The Sky
          </h1>
          <p style={{color:"rgba(185,175,255,0.42)",fontSize:"1.05rem",lineHeight:1.85,letterSpacing:"0.03em"}}>
            Enter your birth details and the city where you were born.<br/>
            We reconstruct the exact sky that watched over you when you were born.
          </p>
        </div>

        {/* ── INPUT CARD ── */}
        <div style={{
          width:"100%",
          background:"rgba(255,255,255,0.028)",backdropFilter:"blur(22px)",
          border:"1px solid rgba(180,160,255,0.11)",borderRadius:26,
          padding:"38px 44px",marginBottom:16,
          animation:"fadeUp 1s ease 0.2s both",
          boxShadow:"0 10px 70px rgba(0,0,0,0.5)",
        }}>
          {/* Row 1: Date + Time */}
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:20,marginBottom:20}}>
            <div>
              <label style={{display:"block",fontSize:"0.65rem",letterSpacing:"0.3em",color:"rgba(180,160,255,0.52)",textTransform:"uppercase",marginBottom:10}}>
                Birth Date *
              </label>
              <input type="date" value={date} onChange={e=>setDate(e.target.value)} className="ifield"/>
            </div>
            <div>
              <label style={{display:"block",fontSize:"0.65rem",letterSpacing:"0.3em",color:"rgba(180,160,255,0.52)",textTransform:"uppercase",marginBottom:10}}>
                Birth Time <span style={{opacity:0.38,textTransform:"none",letterSpacing:0,fontSize:"0.76rem"}}>(optional)</span>
              </label>
              <input type="time" value={time} onChange={e=>setTime(e.target.value)} className="ifield"/>
            </div>
          </div>

          {/* Row 2: City */}
          <div style={{marginBottom:24}}>
            <label style={{display:"block",fontSize:"0.65rem",letterSpacing:"0.3em",color:"rgba(180,160,255,0.52)",textTransform:"uppercase",marginBottom:10}}>
              Birth City / Location *
            </label>
            <input
              type="text"
              placeholder="e.g. Mumbai, Tokyo, New York, Chennai…"
              value={city}
              onChange={e=>setCity(e.target.value)}
              onKeyDown={e=>e.key==="Enter" && handleReveal()}
              className="ifield"
            />
            <p style={{fontSize:"0.72rem",color:"rgba(180,160,255,0.3)",marginTop:7,letterSpacing:"0.02em"}}>
              📍 Used to accurately position the stars. Works with any city, town, or place name worldwide.
            </p>
          </div>

          {/* Error */}
          {errorMsg && (
            <div style={{background:"rgba(255,80,80,0.07)",border:"1px solid rgba(255,80,80,0.2)",borderRadius:10,padding:"12px 16px",marginBottom:20,color:"#ffaaaa",fontSize:"0.88rem"}}>
              ⚠ {errorMsg}
            </div>
          )}

          {/* CTA */}
          <div style={{display:"flex",justifyContent:"center"}}>
            <button className="rbtn" onClick={handleReveal} disabled={isLoading}>
              {phase==="locating" ? "Locating your city…"
                : phase==="loading" ? "Painting the sky…"
                : "✦  Reveal My Birth Sky  ✦"}
            </button>
          </div>
        </div>

        {/* ── LOADING ── */}
        {isLoading && (
          <div style={{textAlign:"center",padding:"28px 0",animation:"fadeUp 0.5s ease both"}}>
            <div style={{marginBottom:14}}>
              {[0,1,2,3,4].map(i=>(
                <span key={i} style={{display:"inline-block",width:6,height:6,borderRadius:"50%",background:"rgba(180,160,255,0.65)",margin:"0 5px",animation:`pulse 1.4s ease ${i*0.2}s infinite`}}/>
              ))}
            </div>
            <p style={{color:"rgba(180,160,255,0.42)",fontSize:"0.9rem",fontStyle:"italic",letterSpacing:"0.05em"}}>{statusMsg}</p>
          </div>
        )}

        {/* ── RESULT ── */}
        {phase === "done" && chartUrl && (
          <div ref={resultRef} style={{width:"100%",animation:"fadeUp 1s ease both"}}>

            {/* Meta info */}
            <div style={{textAlign:"center",margin:"48px 0 26px"}}>
              <div style={{fontSize:"0.65rem",letterSpacing:"0.45em",color:"rgba(180,160,255,0.32)",textTransform:"uppercase",marginBottom:12}}>
                The cosmos on
              </div>
              <div style={{fontFamily:"'Cinzel',serif",fontSize:"clamp(1.05rem,3vw,1.6rem)",color:"rgba(228,218,255,0.9)",letterSpacing:"0.1em"}}>
                {formattedDate}{time ? ` · ${time}` : ""}
              </div>
              {resolvedLoc && (
                <div style={{fontSize:"0.72rem",color:"rgba(160,150,255,0.35)",marginTop:10,letterSpacing:"0.12em"}}>
                  📍 {resolvedLoc.displayName} &nbsp;·&nbsp; {resolvedLoc.lat.toFixed(3)}°{resolvedLoc.lat>=0?"N":"S"} {Math.abs(resolvedLoc.lng).toFixed(3)}°{resolvedLoc.lng<0?"W":"E"}
                </div>
              )}
            </div>

            {/* Star chart */}
            <div style={{
              width:"100%",borderRadius:22,overflow:"hidden",
              border:"1px solid rgba(180,160,255,0.14)",
              animation:"revealMap 1.2s ease both, mapGlow 5s ease 1.5s infinite",
              marginBottom:12,
            }}>
              <img src={chartUrl} alt="Your birth sky" style={{display:"block",width:"100%",height:"auto"}}/>
            </div>

            <div style={{textAlign:"center",fontSize:"0.64rem",letterSpacing:"0.2em",color:"rgba(160,150,255,0.26)",marginBottom:48,textTransform:"uppercase"}}>
              Real star positions &nbsp;·&nbsp; Astronomy API &nbsp;·&nbsp; {resolvedLoc?.displayName}
            </div>

            {/* Poem */}
            {poem && (
              <div style={{
                width:"100%",position:"relative",textAlign:"center",
                padding:"46px 44px",borderRadius:22,
                background:"rgba(255,255,255,0.02)",
                border:"1px solid rgba(180,160,255,0.09)",
                backdropFilter:"blur(10px)",
              }}>
                {[["top","left"],["top","right"],["bottom","left"],["bottom","right"]].map(([v,h]) => (
                  <div key={v+h} style={{
                    position:"absolute",[v]:14,[h]:14,width:20,height:20,
                    borderTop:v==="top"?"1px solid rgba(180,160,255,0.24)":"none",
                    borderBottom:v==="bottom"?"1px solid rgba(180,160,255,0.24)":"none",
                    borderLeft:h==="left"?"1px solid rgba(180,160,255,0.24)":"none",
                    borderRight:h==="right"?"1px solid rgba(180,160,255,0.24)":"none",
                  }}/>
                ))}
                <div style={{fontSize:"1.4rem",marginBottom:22,opacity:0.3,letterSpacing:"0.3em"}}>✦</div>
                <p style={{
                  fontStyle:"italic",fontSize:"clamp(1.05rem,2.5vw,1.28rem)",fontWeight:400,
                  lineHeight:2.1,color:"rgba(224,214,255,0.86)",letterSpacing:"0.025em",
                  maxWidth:560,margin:"0 auto",
                }}>
                  {poem}
                </p>
                <div style={{fontSize:"1.4rem",marginTop:22,opacity:0.3,letterSpacing:"0.3em"}}>✦</div>
              </div>
            )}

            <div style={{textAlign:"center",marginTop:36}}>
              <p style={{fontSize:"0.7rem",color:"rgba(160,150,255,0.22)",letterSpacing:"0.12em"}}>
                Take a screenshot to save your cosmic portrait
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
