"use client";

import { useEffect, useState } from "react";
import { LANGUAGES, stringsFor, type UiLang } from "../lib/i18n";
import { ReportFlow } from "./ReportFlow";

/** The whole page follows one language, chosen in the top bar. */
export function Landing({ aiReady }: { aiReady: boolean }) {
  const [ui, setUi] = useState<UiLang>("en");
  const s = stringsFor(ui);
  const L = s.landing;

  useEffect(() => {
    document.documentElement.lang = ui;
  }, [ui]);

  return (
    <div className="frame">
      <header className="topbar">
        <div className="topbar-inner">
          <a className="brand" href="#top" aria-label={L.brandAria}>
            <span className="brand-mark" aria-hidden="true"><i style={{ height: 10 }} /><i style={{ height: 16 }} /><i style={{ height: 12 }} /></span>
            {s.appName}
          </a>
          <nav className="nav" aria-label="Sections">
            <a href="#how">{L.navHow}</a>
            <a href="#report">{L.navReport}</a>
          </nav>
          <select className="select lang-select" aria-label={s.languageLabel} value={ui} onChange={(event) => setUi(event.target.value as UiLang)}>
            {LANGUAGES.map((language) => (
              <option key={language.ui} value={language.ui}>{language.label}</option>
            ))}
          </select>
        </div>
      </header>

      <main id="top">
        <section className="hero">
          <div>
            <span className="pill">{L.pill}</span>
            <h1>{L.heroTitle}</h1>
            <p className="lede">{L.heroLede}</p>
            <div className="cta-row">
              <a className="btn btn-ink" href="#report">{L.ctaStart}</a>
              <a className="btn" href="#how">{L.ctaHow}</a>
            </div>
            <p className="hero-note">{L.heroNote.replace("{ai}", aiReady ? L.aiKeySet : L.aiKeyNotSet)}</p>
          </div>
          <div className="preview" aria-hidden="true">
            <div className="bubble"><small>{s.appName}</small>{s.questions.crop}</div>
            <div className="bubble"><small>{s.landing.stats[0].title}</small>{s.landing.stats[0].text}</div>
          </div>
        </section>

        <div className="stats">
          {L.stats.map((stat) => (
            <div className="stat" key={stat.title}>
              <strong>{stat.title}</strong>
              <span>{stat.text}</span>
            </div>
          ))}
        </div>

        <section className="section" id="how">
          <p className="section-label">{L.howLabel}</p>
          <h2>{L.howTitle}</h2>
          <p className="sub">{L.howSub}</p>
          <ol className="steps">
            {L.steps.map((step) => (
              <li key={step.title}>
                <b>{step.title}</b>
                <span>{step.text}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="section" id="report">
          <p className="section-label">{L.reportLabel}</p>
          <h2>{L.reportTitle}</h2>
          <p className="sub">{L.reportSub}</p>
          <div className="panel">
            <ReportFlow ui={ui} />
          </div>
        </section>

        <footer className="footer">{L.footer}</footer>
      </main>
    </div>
  );
}
