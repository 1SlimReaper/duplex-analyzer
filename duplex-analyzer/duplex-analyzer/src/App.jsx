import { useState, useMemo } from "react";

// ── County tax rates (effective, county-only, 2024–2025 levies) ───────────────
const COUNTIES = {
  Wake:     { rate: 0.0057, label: "Wake (Raleigh / Cary / Apex)" },
  Durham:   { rate: 0.0101, label: "Durham" },
  Orange:   { rate: 0.0084, label: "Orange (Chapel Hill / Carrboro)" },
  Chatham:  { rate: 0.0067, label: "Chatham (Pittsboro)" },
  Johnston: { rate: 0.0073, label: "Johnston (Clayton / Smithfield)" },
};

const RENT_BENCHMARKS = {
  Wake:     { "1BR": [875,  1150], "2BR": [1075, 1375] },
  Durham:   { "1BR": [925,  1200], "2BR": [1125, 1425] },
  Orange:   { "1BR": [975,  1225], "2BR": [1175, 1475] },
  Chatham:  { "1BR": [675,  875],  "2BR": [850,  1075] },
  Johnston: { "1BR": [775,  975],  "2BR": [925,  1175] },
};

const GROSS_ANNUAL  = 110000;
const GROSS_MONTHLY = GROSS_ANNUAL / 12;
const CASH_RESERVES = 120000;

function pmt(principal, annualRatePct, years = 30) {
  const r = annualRatePct / 100 / 12;
  const n = years * 12;
  if (!r) return principal / n;
  return (principal * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
}

function runAnalysis(price, county, u1Rent, u2Rent, u1Size, u2Size, downPct, hoaAmt, rate, pmiRate, insRate) {
  const down    = price * downPct / 100;
  const loan    = price - down;
  const closing = price * 0.025;
  const cashReq = down + closing;

  const pi    = pmt(loan, rate);
  const taxes = (price * (COUNTIES[county]?.rate ?? 0.0075)) / 12;
  const ins   = (price * insRate / 100) / 12;
  const mPMI  = downPct < 20 ? (loan * pmiRate / 100) / 12 : 0;
  const piti  = pi + taxes + ins + mPMI + hoaAmt;

  const grossRent = u1Rent + u2Rent;
  const egi       = grossRent * 0.93;
  const maint     = (price * 0.01) / 12;
  const capex     = (price * 0.02) / 12;
  const opex      = maint + capex;
  const noi       = egi - opex;
  const stabCF    = noi - piti;

  const u2egi  = u2Rent * 0.93;
  const u2opex = opex / 2;
  const ooNet  = piti - u2egi + u2opex;

  const bm    = RENT_BENCHMARKS[county] ?? {};
  const u1Fl  = bm[u1Size] && u1Rent > bm[u1Size][1];
  const u2Fl  = bm[u2Size] && u2Rent > bm[u2Size][1];
  const anyFl = u1Fl || u2Fl;

  let verdict, vColor;
  if      (stabCF >= -400 && !anyFl) { verdict = "PASS";       vColor = "#00c060"; }
  else if (stabCF >= -400 &&  anyFl) { verdict = "BORDERLINE"; vColor = "#e8a800"; }
  else if (stabCF >= -560)           { verdict = "BORDERLINE"; vColor = "#e8a800"; }
  else                                { verdict = "REJECTED";   vColor = "#e03050"; }

  const cfGap = stabCF - (-400);

  const rentalOffset = grossRent * 0.75;
  const netDTI       = Math.max(0, piti - rentalOffset);
  const dtiPctUsed   = (netDTI / GROSS_MONTHLY) * 100;

  const gry = (grossRent * 12) / price * 100;
  const ptr = price / (grossRent * 12);
  const coc = (stabCF * 12) / cashReq * 100;

  return {
    price, down, loan, closing, cashReq,
    pi, taxes, ins, mPMI, piti,
    grossRent, u1Rent, u2Rent,
    egi, maint, capex, opex, noi, stabCF,
    u2egi, u2opex, ooNet,
    u1Fl, u2Fl, anyFl,
    verdict, vColor, cfGap,
    rentalOffset, netDTI, dtiPctUsed,
    gry, ptr, coc,
  };
}

function f$(n, dec = 0) {
  if (n == null || isNaN(n)) return "—";
  const abs = Math.abs(n).toFixed(dec).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return (n < 0 ? "-$" : "$") + abs;
}
function fp(n, dec = 2) { return isNaN(n) ? "—" : n.toFixed(dec) + "%"; }

const T = {
  bg:     "#0b0d0b",
  surf:   "#111311",
  card:   "#0f110f",
  bdr:    "#1c211c",
  green:  "#00c060",
  yellow: "#e8a800",
  red:    "#e03050",
  muted:  "#536053",
  text:   "#bfcbbf",
  mono:   "'Courier New', 'Menlo', monospace",
  sans:   "'Segoe UI', 'Helvetica Neue', Arial, sans-serif",
};

function MRow({ label, value, vc, bold }) {
  return (
    <div style={{ display:"flex", justifyContent:"space-between", alignItems:"baseline", padding:"4px 0", borderBottom:`1px solid ${T.bdr}` }}>
      <span style={{ fontSize:11, color:T.muted }}>{label}</span>
      <span style={{ fontFamily:T.mono, fontSize:13, color: vc || T.text, fontWeight: bold ? 600 : 400 }}>{value}</span>
    </div>
  );
}

function Divider() {
  return <div style={{ borderTop:`1px solid ${T.bdr}`, margin:"7px 0" }} />;
}

function Card({ title, children, style, accentColor }) {
  return (
    <div style={{ background:T.card, border:`1px solid ${T.bdr}`, borderLeft: accentColor ? `3px solid ${accentColor}` : undefined, borderRadius:3, padding:"13px 15px", ...style }}>
      {title && <p style={{ fontFamily:T.mono, fontSize:9, letterSpacing:"0.15em", textTransform:"uppercase", color:T.muted, margin:"0 0 9px" }}>{title}</p>}
      {children}
    </div>
  );
}

function Field({ label, value, onChange, placeholder }) {
  return (
    <div style={{ marginBottom:9 }}>
      <label style={{ display:"block", fontSize:10, color:T.muted, marginBottom:3, letterSpacing:"0.03em" }}>{label}</label>
      <input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder}
        style={{ width:"100%", boxSizing:"border-box", background:"#090b09", border:`1px solid ${T.bdr}`, color:T.text, fontFamily:T.mono, fontSize:13, padding:"5px 7px", borderRadius:2, outline:"none" }} />
    </div>
  );
}

function Dropdown({ label, value, onChange, options }) {
  return (
    <div style={{ marginBottom:9 }}>
      <label style={{ display:"block", fontSize:10, color:T.muted, marginBottom:3, letterSpacing:"0.03em" }}>{label}</label>
      <select value={value} onChange={e => onChange(e.target.value)}
        style={{ width:"100%", boxSizing:"border-box", background:"#090b09", border:`1px solid ${T.bdr}`, color:T.text, fontFamily:T.mono, fontSize:12, padding:"5px 7px", borderRadius:2, outline:"none" }}>
        {options.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
    </div>
  );
}

function WarnBox({ children }) {
  return (
    <div style={{ background:"#1a1100", border:`1px solid #3a2800`, borderLeft:`2px solid ${T.yellow}`, borderRadius:2, padding:"7px 10px", fontSize:10, color:T.yellow, marginBottom:8, lineHeight:1.5 }}>
      {children}
    </div>
  );
}

function DtiBar({ pct, limit = 43 }) {
  const filled = Math.min(100, Math.max(0, pct));
  const c = pct > limit ? T.red : pct > 38 ? T.yellow : T.green;
  return (
    <div style={{ height:4, background:"#181e18", borderRadius:2, margin:"6px 0 10px", position:"relative" }}>
      <div style={{ position:"absolute", left:`${limit}%`, top:0, width:1, height:"100%", background:T.muted }} />
      <div style={{ height:"100%", width:`${filled}%`, background:c, borderRadius:2 }} />
    </div>
  );
}

export default function App() {
  const [tab, setTab]         = useState("analyze");
  const [savedP1, setSavedP1] = useState(null);

  const [rate,    setRate]    = useState("6.875");
  const [pmiRate, setPmi]     = useState("0.85");
  const [insRate, setIns]     = useState("0.55");

  const [county,  setCounty]  = useState("Wake");
  const [price,   setPrice]   = useState("380000");
  const [downPct, setDown]    = useState("5");
  const [u1Rent,  setU1Rent]  = useState("1200");
  const [u2Rent,  setU2Rent]  = useState("1200");
  const [u1Size,  setU1Size]  = useState("2BR");
  const [u2Size,  setU2Size]  = useState("2BR");
  const [hoa,     setHoa]     = useState("0");

  const g = {
    rate:    parseFloat(rate)    || 6.875,
    pmiRate: parseFloat(pmiRate) || 0.85,
    insRate: parseFloat(insRate) || 0.55,
  };

  const a = useMemo(() => {
    const pr = parseFloat(price);
    if (!pr || pr < 1000) return null;
    return runAnalysis(
      pr, county,
      parseFloat(u1Rent) || 0,
      parseFloat(u2Rent) || 0,
      u1Size, u2Size,
      parseFloat(downPct) || 5,
      parseFloat(hoa)     || 0,
      g.rate, g.pmiRate, g.insRate,
    );
  }, [price, county, u1Rent, u2Rent, u1Size, u2Size, downPct, hoa, rate, pmiRate, insRate]);

  const tabBtn = (key, label) => (
    <button key={key} onClick={() => setTab(key)}
      style={{ background: tab===key ? T.surf : "transparent", border:`1px solid ${tab===key ? T.bdr : "transparent"}`, borderBottom: tab===key ? `1px solid ${T.surf}` : `1px solid ${T.bdr}`, color: tab===key ? T.green : T.muted, fontFamily:T.mono, fontSize:9, letterSpacing:"0.13em", textTransform:"uppercase", padding:"7px 16px", cursor:"pointer", borderRadius:"3px 3px 0 0" }}>
      {label}
    </button>
  );

  const countyTaxRate = COUNTIES[county]?.rate ?? 0.0075;

  return (
    <div style={{ background:T.bg, minHeight:"100vh", color:T.text, fontFamily:T.sans, fontSize:14 }}>

      <div style={{ background:"#090b09", borderBottom:`1px solid ${T.bdr}`, padding:"16px 24px 12px" }}>
        <div style={{ fontFamily:T.mono, fontSize:11, letterSpacing:"0.16em", textTransform:"uppercase", color:T.green }}>
          △ NC Triangle · Duplex Investment Analyzer
        </div>
        <div style={{ fontSize:11, color:T.muted, marginTop:4 }}>
          Sequential primary-residence strategy · Conservative cash-flow model · P1 max loss –$400/mo · Duplex-first
        </div>
      </div>

      <div style={{ background:"#0a0c0a", borderBottom:`1px solid ${T.bdr}`, padding:"6px 24px", display:"flex", gap:18, alignItems:"center", flexWrap:"wrap" }}>
        <span style={{ fontFamily:T.mono, fontSize:9, color:T.muted, letterSpacing:"0.13em" }}>GLOBAL ASSUMPTIONS</span>
        {[["30yr Fixed Rate %", rate, setRate], ["PMI Rate %", pmiRate, setPmi], ["Insurance Rate %", insRate, setIns]].map(([lbl, val, setter]) => (
          <label key={lbl} style={{ display:"flex", alignItems:"center", gap:5, fontSize:10, color:T.muted }}>
            {lbl}
            <input value={val} onChange={e => setter(e.target.value)}
              style={{ width:52, background:"#090b09", border:`1px solid ${T.bdr}`, color:T.text, fontFamily:T.mono, fontSize:12, padding:"2px 5px", borderRadius:2, outline:"none" }} />
          </label>
        ))}
        <span style={{ fontSize:9, color:T.bdr }}>│</span>
        <span style={{ fontSize:9, color:T.muted }}>Vacancy 7% · Maint 1% · CapEx 2% · Mgmt 0% · Closing 2.5%</span>
      </div>

      <div style={{ maxWidth:1120, margin:"0 auto", padding:"14px 22px 0" }}>
        <div style={{ display:"flex", gap:3, borderBottom:`1px solid ${T.bdr}` }}>
          {tabBtn("analyze", "Property Analyzer")}
          {tabBtn("sequence", "Sequence Planner")}
        </div>
      </div>

      {tab === "analyze" && (
        <div style={{ maxWidth:1120, margin:"0 auto", display:"grid", gridTemplateColumns:"310px 1fr" }}>

          <div style={{ background:T.surf, borderRight:`1px solid ${T.bdr}`, borderTop:`1px solid ${T.bdr}`, padding:"16px 16px" }}>
            <p style={{ fontFamily:T.mono, fontSize:9, letterSpacing:"0.15em", textTransform:"uppercase", color:T.muted, margin:"0 0 10px" }}>Property Inputs</p>

            <Dropdown label="County" value={county} onChange={setCounty}
              options={Object.entries(COUNTIES).map(([k, v]) => [k, v.label])} />
            <Field label="Purchase Price ($)" value={price} onChange={setPrice} />
            <Field label="Down Payment (%)" value={downPct} onChange={setDown} placeholder="5" />
            <Field label="HOA / Month ($)" value={hoa} onChange={setHoa} placeholder="0" />

            <Divider />
            <p style={{ fontFamily:T.mono, fontSize:9, letterSpacing:"0.15em", textTransform:"uppercase", color:T.muted, margin:"0 0 10px" }}>Unit Mix & Rents</p>
            <p style={{ fontSize:10, color:T.muted, margin:"0 0 8px", lineHeight:1.5 }}>
              Enter actual in-place rents first. If not available, underwrite at apartment-comparable rates for the area — not SFH rents.
            </p>

            <Dropdown label="Unit 1 size (you live here)" value={u1Size} onChange={setU1Size} options={[["1BR","1 Bedroom"],["2BR","2 Bedrooms"]]} />
            <Field label="Unit 1 market rent ($/mo)" value={u1Rent} onChange={setU1Rent} />
            {a?.u1Fl && <WarnBox>⚠ Exceeds conservative {county} {u1Size} ceiling ({f$(RENT_BENCHMARKS[county]?.[u1Size]?.[1])}/mo). Rents adjusted above apartment-comparable may overstate income.</WarnBox>}

            <Dropdown label="Unit 2 size (rent immediately)" value={u2Size} onChange={setU2Size} options={[["1BR","1 Bedroom"],["2BR","2 Bedrooms"]]} />
            <Field label="Unit 2 market rent ($/mo)" value={u2Rent} onChange={setU2Rent} />
            {a?.u2Fl && <WarnBox>⚠ Exceeds conservative {county} {u2Size} ceiling ({f$(RENT_BENCHMARKS[county]?.[u2Size]?.[1])}/mo).</WarnBox>}

            <Divider />
            <p style={{ fontSize:9, fontFamily:T.mono, color:T.muted, margin:"0 0 5px", letterSpacing:"0.1em" }}>CONSERVATIVE {county.toUpperCase()} BENCHMARKS</p>
            {Object.entries(RENT_BENCHMARKS[county] ?? {}).map(([sz, [lo, hi]]) => (
              <div key={sz} style={{ fontFamily:T.mono, fontSize:11, color:"#2d6644", marginBottom:2 }}>
                {sz}: {f$(lo)} – {f$(hi)} / mo
              </div>
            ))}
            <p style={{ fontSize:10, color:T.muted, marginTop:6, lineHeight:1.5 }}>
              Conservative ceiling shown. Underwrite below, not at ceiling. Apply only a modest premium over apartment rents if clearly justified by neighborhood or condition.
            </p>
          </div>

          <div style={{ padding:"18px 22px", borderTop:`1px solid ${T.bdr}` }}>
            {!a ? (
              <div style={{ textAlign:"center", color:T.muted, fontFamily:T.mono, fontSize:12, marginTop:80 }}>
                Enter a purchase price to run the analysis.
              </div>
            ) : (
              <>
                <div style={{ border:`1px solid ${a.vColor}`, background:`${a.vColor}0d`, borderRadius:3, padding:"14px 18px", marginBottom:14, display:"flex", justifyContent:"space-between", alignItems:"center" }}>
                  <div>
                    <div style={{ fontFamily:T.mono, fontSize:9, letterSpacing:"0.15em", color:T.muted, marginBottom:4 }}>P1 STABILIZED VERDICT</div>
                    <div style={{ fontFamily:T.mono, fontSize:30, fontWeight:700, color:a.vColor, letterSpacing:"0.06em" }}>{a.verdict}</div>
                    {a.verdict === "BORDERLINE" && (
                      <div style={{ fontSize:11, color:T.yellow, marginTop:4 }}>
                        {a.stabCF >= -400
                          ? "Passes numerically — but uses rents above conservative benchmarks. Verify with actual in-place data."
                          : `${f$(Math.abs(a.cfGap))}/mo over P1 limit — needs price or rent negotiation to qualify.`}
                      </div>
                    )}
                    {a.verdict === "REJECTED" && (
                      <div style={{ fontSize:11, color:T.red, marginTop:4 }}>
                        {f$(Math.abs(a.cfGap))}/mo beyond the –$400/mo limit. Correctly rejected — do not proceed.
                      </div>
                    )}
                    {a.verdict === "PASS" && (
                      <div style={{ fontSize:11, color:T.green, marginTop:4 }}>
                        {f$(a.cfGap)} headroom under conservative assumptions. Verify rents are realistic, not aspirational.
                      </div>
                    )}
                  </div>
                  <div style={{ textAlign:"right" }}>
                    <div style={{ fontFamily:T.mono, fontSize:9, color:T.muted, marginBottom:2 }}>STABILIZED CASH FLOW</div>
                    <div style={{ fontFamily:T.mono, fontSize:28, fontWeight:700, color:a.vColor }}>{f$(a.stabCF)}/mo</div>
                    <div style={{ fontSize:9, color:T.muted }}>limit: –$400/mo · headroom: {f$(a.cfGap)}</div>
                  </div>
                </div>

                {a.anyFl && (
                  <WarnBox>
                    ⚠ RENT WARNING — One or more rent inputs exceed conservative apartment-comparable benchmarks for {county} County. Per your underwriting rules, do not use SFH rents for duplexes. This analysis may overstate income. Obtain actual in-place rents or recent rental comps before relying on this result.
                  </WarnBox>
                )}

                <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}>

                  <Card title="Cash to Close">
                    <MRow label="Purchase Price"        value={f$(a.price)} />
                    <MRow label={`Down (${downPct}%)`}  value={f$(a.down)} />
                    <MRow label="Loan Amount"           value={f$(a.loan)} />
                    <MRow label="Est. Closing (2.5%)"   value={f$(a.closing)} />
                    <Divider />
                    <MRow label="Total Cash Required"   value={f$(a.cashReq)} bold />
                    <MRow label="Your Cash Reserves"    value={f$(CASH_RESERVES)} />
                    <MRow label="Post-Close Remaining"  value={f$(CASH_RESERVES - a.cashReq)}
                      vc={(CASH_RESERVES - a.cashReq) < 15000 ? T.red : (CASH_RESERVES - a.cashReq) < 30000 ? T.yellow : T.green} bold />
                  </Card>

                  <Card title="Monthly PITI + PMI">
                    <MRow label="Principal & Interest"                                        value={f$(a.pi)} />
                    <MRow label={`Property Tax (${fp(countyTaxRate * 100)} — ${county} Co.)`} value={f$(a.taxes)} />
                    <MRow label={`Insurance (${insRate}%)`}                                   value={f$(a.ins)} />
                    <MRow label={`PMI (${parseFloat(downPct) < 20 ? pmiRate + "%" : "n/a"})`} value={parseFloat(downPct) < 20 ? f$(a.mPMI) : "—"} />
                    <MRow label="HOA / Fees"                                                  value={parseFloat(hoa) > 0 ? f$(parseFloat(hoa)) : "—"} />
                    <Divider />
                    <MRow label="Total PITI + PMI"  value={f$(a.piti)} bold />
                  </Card>

                  <Card title="Phase 1 · Owner-Occupied (You Live in Unit 1)">
                    <div style={{ fontSize:10, color:T.muted, marginBottom:8, lineHeight:1.5 }}>
                      You're the owner-occupant. Unit 2 is rented immediately. Net effective monthly housing cost vs. paying rent elsewhere.
                    </div>
                    <MRow label="Unit 2 rent (gross)"       value={f$(a.u2Rent)} />
                    <MRow label="  – Vacancy (7%)"          value={f$(-(a.u2Rent * 0.07))} />
                    <MRow label="  – Unit 2 OpEx (½ share)" value={f$(-a.u2opex)} />
                    <MRow label="Net Unit 2 Income"         value={f$(a.u2egi - a.u2opex)} />
                    <MRow label="  – PITI + PMI"            value={f$(-a.piti)} />
                    <Divider />
                    <MRow label="Net Monthly Housing Cost"  value={f$(a.ooNet)} bold
                      vc={a.ooNet < 1800 ? T.green : a.ooNet < 2800 ? T.text : T.yellow} />
                  </Card>

                  <Card title="Phase 2 · Stabilized Rental (Both Units)">
                    <div style={{ fontSize:10, color:T.muted, marginBottom:8, lineHeight:1.5 }}>
                      After you move to P2. Conservative duplex underwriting. No management fee (self-managed).
                    </div>
                    <MRow label="Gross Scheduled Rent"  value={f$(a.grossRent)} />
                    <MRow label="  – Vacancy (7%)"      value={f$(-(a.grossRent * 0.07))} />
                    <MRow label="Effective Gross Income" value={f$(a.egi)} />
                    <MRow label="  – Maintenance (1%)"  value={f$(-a.maint)} />
                    <MRow label="  – CapEx (2%)"        value={f$(-a.capex)} />
                    <MRow label="NOI"                   value={f$(a.noi)} bold />
                    <MRow label="  – PITI + PMI"        value={f$(-a.piti)} />
                    <Divider />
                    <MRow label="Stabilized Cash Flow"  value={f$(a.stabCF)} vc={a.vColor} bold />
                    <MRow label="P1 Max Loss Allowed"   value="–$400 / mo" />
                    <MRow label="Headroom / (Gap)"      value={f$(a.cfGap)}
                      vc={a.cfGap >= 0 ? T.green : a.cfGap >= -160 ? T.yellow : T.red} />
                  </Card>

                  <Card title="DTI Impact on Future Buying Power">
                    <div style={{ fontSize:10, color:T.muted, marginBottom:8, lineHeight:1.5 }}>
                      When P1 converts to rental, most conventional lenders credit 75% of documented gross rents against P1's PITI. The net remainder is your DTI burden going into P2 qualification.
                    </div>
                    <MRow label="Monthly PITI + PMI"      value={f$(a.piti)} />
                    <MRow label="Gross Rent × 75%"        value={f$(a.rentalOffset)} />
                    <MRow label="Net DTI Burden from P1"  value={f$(a.netDTI)} bold />
                    <Divider />
                    <MRow label="Gross Monthly Income"    value={f$(GROSS_MONTHLY)} />
                    <MRow label="Max DTI Target (43%)"    value={f$(GROSS_MONTHLY * 0.43)} />
                    <MRow label="DTI % Used by P1"        value={fp(a.dtiPctUsed)}
                      vc={a.dtiPctUsed < 9 ? T.green : a.dtiPctUsed < 17 ? T.yellow : T.red} bold />
                    <MRow label="Remaining DTI @ 43%"     value={f$(GROSS_MONTHLY * 0.43 - a.netDTI)}
                      vc={(GROSS_MONTHLY * 0.43 - a.netDTI) > 2200 ? T.green : T.yellow} />
                  </Card>

                  <Card title="Quick Metrics">
                    <MRow label="Gross Rent Yield"          value={fp(a.gry)}
                      vc={a.gry > 7 ? T.green : a.gry > 5.5 ? T.yellow : T.red} />
                    <MRow label="Price-to-Rent Ratio"       value={a.ptr.toFixed(1) + "×"}
                      vc={a.ptr < 14 ? T.green : a.ptr < 18 ? T.yellow : T.red} />
                    <MRow label="Annual Gross Rent"         value={f$(a.grossRent * 12)} />
                    <MRow label="Annual NOI (est.)"         value={f$(a.noi * 12)} />
                    <MRow label="Cash-on-Cash (stabilized)" value={fp(a.coc)}
                      vc={a.coc > 0 ? T.green : a.coc > -4 ? T.yellow : T.red} />
                    <MRow label="Closing + Down (total)"    value={f$(a.cashReq)} />
                  </Card>

                </div>

                {a.verdict !== "REJECTED" && (
                  <div style={{ marginTop:14, textAlign:"right" }}>
                    <button onClick={() => { setSavedP1({ ...a, county, downPct, pmiRate, insRate }); setTab("sequence"); }}
                      style={{ background:`${T.green}18`, border:`1px solid ${T.green}`, color:T.green, fontFamily:T.mono, fontSize:9, letterSpacing:"0.13em", textTransform:"uppercase", padding:"8px 20px", cursor:"pointer", borderRadius:2 }}>
                      Save as P1 → Open Sequence Planner
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {tab === "sequence" && (
        <SequencePlanner savedP1={savedP1} gRate={g.rate} gPmi={g.pmiRate} gIns={g.insRate} />
      )}
    </div>
  );
}

function SequencePlanner({ savedP1, gRate, gPmi, gIns }) {
  const [p2Price,  setP2Price]  = useState("420000");
  const [p2Rent,   setP2Rent]   = useState("2500");
  const [p2County, setP2County] = useState("Wake");
  const [p3Price,  setP3Price]  = useState("465000");
  const [p3Rent,   setP3Rent]   = useState("2700");
  const [p3County, setP3County] = useState("Wake");
  const [fPrice,   setFPrice]   = useState("700000");
  const [fDown,    setFDown]    = useState("10");
  const [fCounty,  setFCounty]  = useState("Wake");

  function estPiti(price, downPct, county) {
    const down = price * downPct / 100;
    const loan = price - down;
    const pi   = pmt(loan, gRate);
    const tax  = (price * (COUNTIES[county]?.rate ?? 0.0075)) / 12;
    const ins  = (price * gIns / 100) / 12;
    const mPMI = downPct < 20 ? (loan * gPmi / 100) / 12 : 0;
    return pi + tax + ins + mPMI;
  }

  const p1 = savedP1;

  const p2Piti   = estPiti(parseFloat(p2Price) || 0, 5, p2County);
  const p2Offset = (parseFloat(p2Rent) || 0) * 0.75;
  const p2Net    = Math.max(0, p2Piti - p2Offset);

  const p3Piti   = estPiti(parseFloat(p3Price) || 0, 5, p3County);
  const p3Offset = (parseFloat(p3Rent) || 0) * 0.75;
  const p3Net    = Math.max(0, p3Piti - p3Offset);

  const fPiti    = estPiti(parseFloat(fPrice) || 0, parseFloat(fDown) || 10, fCounty);

  const p1Net    = p1?.netDTI ?? 0;

  const dtiP2 = (p1Net + p2Piti) / GROSS_MONTHLY * 100;
  const dtiP3 = (p1Net + p2Net + p3Piti) / GROSS_MONTHLY * 100;
  const dtiFH = (p1Net + p2Net + p3Net + fPiti) / GROSS_MONTHLY * 100;

  const dtiC  = (pct) => pct > 43 ? T.red : pct > 38 ? T.yellow : T.green;
  const dtiSt = (pct) => pct > 43 ? "OVER LIMIT" : pct > 38 ? "CAUTION" : "CLEAR";

  function Phase({ title, desc, children, dti, accent }) {
    return (
      <Card style={{ marginBottom:10 }} accentColor={accent}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:10 }}>
          <div>
            <div style={{ fontFamily:T.mono, fontSize:9, letterSpacing:"0.14em", textTransform:"uppercase", color: accent || T.green }}>{title}</div>
            <div style={{ fontSize:10, color:T.muted, marginTop:2 }}>{desc}</div>
          </div>
          {dti != null && (
            <div style={{ textAlign:"right" }}>
              <div style={{ fontFamily:T.mono, fontSize:20, fontWeight:700, color:dtiC(dti) }}>{fp(dti, 1)}</div>
              <div style={{ fontFamily:T.mono, fontSize:8, color:dtiC(dti) }}>{dtiSt(dti)}</div>
              <div style={{ fontSize:9, color:T.muted }}>vs 43% limit</div>
            </div>
          )}
        </div>
        {dti != null && <DtiBar pct={dti} />}
        {children}
      </Card>
    );
  }

  return (
    <div style={{ maxWidth:1120, margin:"0 auto", padding:"20px 22px" }}>
      <p style={{ fontFamily:T.mono, fontSize:9, letterSpacing:"0.15em", textTransform:"uppercase", color:T.muted, margin:"0 0 14px" }}>
        Sequence DTI Planner — P1 → P2 → P3 → $650k+ Personal Home
      </p>

      {!savedP1 && (
        <WarnBox>
          No P1 data saved yet. Run a property on the Property Analyzer tab and click "Save as P1" to populate this planner with actual P1 numbers. Estimates below exclude P1 DTI contribution until then.
        </WarnBox>
      )}

      <div style={{ display:"grid", gridTemplateColumns:"repeat(4, 1fr)", gap:8, marginBottom:14 }}>
        {[
          { l:"Gross Monthly Income",  v:f$(GROSS_MONTHLY),       c: undefined },
          { l:"Max DTI @ 43%",         v:f$(GROSS_MONTHLY * 0.43), c: undefined },
          { l:"P1 Net DTI Burden",      v: p1 ? f$(p1.netDTI) : "No P1 saved", c: p1 ? (p1.netDTI < 400 ? T.green : T.yellow) : T.muted },
          { l:"P1 Stabilized CF",       v: p1 ? f$(p1.stabCF) : "No P1 saved",  c: p1 ? p1.vColor : T.muted },
        ].map(({ l, v, c }) => (
          <Card key={l}>
            <div style={{ fontSize:10, color:T.muted, marginBottom:3 }}>{l}</div>
            <div style={{ fontFamily:T.mono, fontSize:16, fontWeight:700, color: c || T.text }}>{v}</div>
          </Card>
        ))}
      </div>

      <Phase title="Buying P2 — Next Primary Duplex"
             desc="P1 is now a rental. P2 is your primary residence."
             dti={dtiP2}>
        <div style={{ display:"grid", gridTemplateColumns:"175px 175px 1fr 160px", gap:14, alignItems:"start" }}>
          <div>
            <Field label="P2 Purchase Price ($)" value={p2Price} onChange={setP2Price} />
            <Dropdown label="County" value={p2County} onChange={setP2County} options={Object.entries(COUNTIES).map(([k,v])=>[k,v.label])} />
            <Field label="P2 Gross Rent ($/mo)" value={p2Rent} onChange={setP2Rent} />
          </div>
          <div>
            <div style={{ fontSize:9, fontFamily:T.mono, color:T.muted, letterSpacing:"0.12em", marginBottom:7 }}>P2 PITI ESTIMATES</div>
            <MRow label="PITI + PMI"              value={f$(p2Piti)} />
            <MRow label="Gross Rent × 75%"        value={f$(p2Offset)} />
            <MRow label="Net DTI (when rental)"   value={f$(p2Net)} bold />
          </div>
          <div>
            <div style={{ fontSize:9, fontFamily:T.mono, color:T.muted, letterSpacing:"0.12em", marginBottom:7 }}>DTI STACK AT P2 PURCHASE</div>
            {p1 && <MRow label="P1 net burden" value={f$(p1.netDTI)} />}
            <MRow label="P2 full PITI (primary)" value={f$(p2Piti)} />
            <Divider />
            <MRow label="Total DTI" value={fp(dtiP2, 1)} vc={dtiC(dtiP2)} bold />
            <div style={{ fontSize:9, color:T.muted, marginTop:6 }}>P2 gross rents entered above are used to project P2's future DTI burden when qualifying for P3.</div>
          </div>
          <div style={{ background:`${dtiC(dtiP2)}0e`, border:`1px solid ${dtiC(dtiP2)}33`, borderRadius:3, padding:"12px", textAlign:"center" }}>
            <div style={{ fontFamily:T.mono, fontSize:20, fontWeight:700, color:dtiC(dtiP2) }}>{fp(dtiP2, 1)}</div>
            <div style={{ fontFamily:T.mono, fontSize:8, color:dtiC(dtiP2), marginTop:2 }}>{dtiSt(dtiP2)}</div>
            <div style={{ fontSize:9, color:T.muted, marginTop:5 }}>Headroom: {f$(GROSS_MONTHLY * 0.43 - p1Net - p2Piti)}</div>
          </div>
        </div>
      </Phase>

      <Phase title="Buying P3 — Final Primary Duplex in Sequence"
             desc="P1 & P2 are both rentals. P3 is your residence."
             dti={dtiP3}>
        <div style={{ display:"grid", gridTemplateColumns:"175px 175px 1fr 160px", gap:14, alignItems:"start" }}>
          <div>
            <Field label="P3 Purchase Price ($)" value={p3Price} onChange={setP3Price} />
            <Dropdown label="County" value={p3County} onChange={setP3County} options={Object.entries(COUNTIES).map(([k,v])=>[k,v.label])} />
            <Field label="P3 Gross Rent ($/mo)" value={p3Rent} onChange={setP3Rent} />
          </div>
          <div>
            <div style={{ fontSize:9, fontFamily:T.mono, color:T.muted, letterSpacing:"0.12em", marginBottom:7 }}>P3 PITI ESTIMATES</div>
            <MRow label="PITI + PMI"             value={f$(p3Piti)} />
            <MRow label="Gross Rent × 75%"       value={f$(p3Offset)} />
            <MRow label="Net DTI (when rental)"  value={f$(p3Net)} bold />
          </div>
          <div>
            <div style={{ fontSize:9, fontFamily:T.mono, color:T.muted, letterSpacing:"0.12em", marginBottom:7 }}>DTI STACK AT P3 PURCHASE</div>
            {p1 && <MRow label="P1 net burden" value={f$(p1.netDTI)} />}
            <MRow label="P2 net burden"           value={f$(p2Net)} />
            <MRow label="P3 full PITI (primary)"  value={f$(p3Piti)} />
            <Divider />
            <MRow label="Total DTI" value={fp(dtiP3, 1)} vc={dtiC(dtiP3)} bold />
            <div style={{ fontSize:9, color:T.muted, marginTop:6 }}>P3 gross rents are used to project P3's future net burden when qualifying for the final home.</div>
          </div>
          <div style={{ background:`${dtiC(dtiP3)}0e`, border:`1px solid ${dtiC(dtiP3)}33`, borderRadius:3, padding:"12px", textAlign:"center" }}>
            <div style={{ fontFamily:T.mono, fontSize:20, fontWeight:700, color:dtiC(dtiP3) }}>{fp(dtiP3, 1)}</div>
            <div style={{ fontFamily:T.mono, fontSize:8, color:dtiC(dtiP3), marginTop:2 }}>{dtiSt(dtiP3)}</div>
            <div style={{ fontSize:9, color:T.muted, marginTop:5 }}>Headroom: {f$(GROSS_MONTHLY * 0.43 - p1Net - p2Net - p3Piti)}</div>
          </div>
        </div>
      </Phase>

      <Phase title="Buying Final Home — $650k+ Personal Residence"
             desc="P1, P2, P3 are all rentals. This is the critical gate."
             dti={dtiFH}
             accent={T.yellow}>
        <WarnBox>
          ⚠ This is the gate all three duplexes must pass through. Each duplex's rent coverage directly determines how much DTI headroom remains for this purchase. A duplex with weak rent-to-PITI coverage leaves a larger burden on your DTI and may block this purchase. Do not count your partner's $100k here — the duplex strategy must stand alone.
        </WarnBox>
        <div style={{ display:"grid", gridTemplateColumns:"175px 175px 1fr 160px", gap:14, alignItems:"start" }}>
          <div>
            <Field label="Final Home Price ($)"  value={fPrice} onChange={setFPrice} />
            <Dropdown label="County" value={fCounty} onChange={setFCounty} options={Object.entries(COUNTIES).map(([k,v])=>[k,v.label])} />
            <Field label="Down Payment (%)" value={fDown} onChange={setFDown} />
          </div>
          <div>
            <div style={{ fontSize:9, fontFamily:T.mono, color:T.muted, letterSpacing:"0.12em", marginBottom:7 }}>FINAL HOME ESTIMATES</div>
            <MRow label="PITI (primary, no offset)" value={f$(fPiti)} />
            <MRow label="PMI (if <20% down)"        value={parseFloat(fDown) < 20 ? "Included above" : "None"} />
          </div>
          <div>
            <div style={{ fontSize:9, fontFamily:T.mono, color:T.muted, letterSpacing:"0.12em", marginBottom:7 }}>FULL DTI STACK AT FINAL PURCHASE</div>
            {p1 && <MRow label="P1 net burden"         value={f$(p1.netDTI)} />}
            <MRow label="P2 net burden"                value={f$(p2Net)} />
            <MRow label="P3 net burden"                value={f$(p3Net)} />
            <MRow label="Final home PITI (primary)"    value={f$(fPiti)} />
            <Divider />
            <MRow label="Total DTI"                    value={fp(dtiFH, 1)} vc={dtiC(dtiFH)} bold />
            <MRow label="Remaining capacity"           value={f$(GROSS_MONTHLY * 0.43 - p1Net - p2Net - p3Net - fPiti)}
              vc={(GROSS_MONTHLY * 0.43 - p1Net - p2Net - p3Net - fPiti) > 400 ? T.green : T.red} />
          </div>
          <div style={{ background:`${dtiC(dtiFH)}0e`, border:`1px solid ${dtiC(dtiFH)}33`, borderRadius:3, padding:"12px", textAlign:"center" }}>
            <div style={{ fontFamily:T.mono, fontSize:20, fontWeight:700, color:dtiC(dtiFH) }}>{fp(dtiFH, 1)}</div>
            <div style={{ fontFamily:T.mono, fontSize:8, color:dtiC(dtiFH), marginTop:2 }}>{dtiSt(dtiFH)}</div>
            <div style={{ fontSize:9, color:T.muted, marginTop:5 }}>This must clear 43%.</div>
          </div>
        </div>
      </Phase>

      <Card style={{ borderLeft:`3px solid ${T.bdr}`, marginTop:4 }}>
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:18, fontSize:10, color:T.muted, lineHeight:1.65 }}>
          {[
            ["RENT UNDERWRITING METHOD",
             "Use actual in-place rents first. If unavailable, underwrite at apartment-comparable rates for the specific county and neighborhood — not citywide averages, not SFH rents. Apply only a modest duplex premium over comparable apartments if clearly justified by unit quality or location. The benchmarks in this tool are conservative ceilings, not targets. A property only qualifies if it passes under these conservative rents."],
            ["DTI — 75% RENTAL OFFSET RULE",
             "When P1 (or P2, P3) converts to a rental, conventional lenders typically offset the mortgage with 75% of documented gross rents. The remaining 25%, plus any PITI that rents don't cover, flows to your DTI. Properties with stronger rent coverage leave more DTI room for the next purchase and for the final home. Every dollar of DTI burden from a poorly performing duplex reduces what you can borrow later."],
            ["MARKET CONTEXT & CONSERVATIVE POSTURE",
             "Triangle duplex inventory is thin and rent-to-price ratios are structurally weak. Most listings at today's rates will correctly fail the –$400 threshold — that is not a bug. The model is calibrated to reject bad properties, not rationalize them. The bottom 90% of buyers are more rate-sensitive and affordability-constrained than headline data suggests. Underwrite for softening conditions, longer days on market, and conservative rent assumptions."],
          ].map(([h, body]) => (
            <div key={h}>
              <div style={{ fontFamily:T.mono, fontSize:8, letterSpacing:"0.14em", textTransform:"uppercase", color:T.text, marginBottom:5 }}>{h}</div>
              {body}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
