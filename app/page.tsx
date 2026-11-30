import { ReportFlow } from "../components/ReportFlow";
import { EN } from "../lib/i18n/en";

export const dynamic = "force-dynamic";

const STATS = [
  { title: "5 crop damage details", text: "Crop, cause, date, area, village" },
  { title: "Hindi, Gujarati, English", text: "Speak or type, one question at a time" },
  { title: "Nothing filed for you", text: "Creates a report to check and submit" },
];

const STEPS = [
  { title: "Tell us", text: "Say or type what happened to your crop and when." },
  { title: "Answer", text: "We ask only for what is missing, one question at a time." },
  { title: "Check and create", text: "Hear the readback. Confirm, and the report is ready." },
];

export default function Home() {
  const aiReady = Boolean(process.env.GEMINI_API_KEY);
  return (
    <div className="frame">
      <header className="topbar">
        <div className="topbar-inner">
          <a className="brand" href="#top" aria-label={`${EN.appName} home`}>
            <span className="brand-mark" aria-hidden="true"><i style={{ height: 10 }} /><i style={{ height: 16 }} /><i style={{ height: 12 }} /></span>
            {EN.appName}
          </a>
          <nav className="nav" aria-label="Sections">
            <a href="#how">How it works</a>
            <a href="#report">Report</a>
          </nav>
        </div>
      </header>

      <main id="top">
        <section className="hero">
          <div>
            <span className="pill">Voice-first crop damage reporting</span>
            <h1>Tell us about crop damage. Get a report to submit.</h1>
            <p className="lede">
              Speak in Hindi, Gujarati or English, or type. Kisan Haq asks for what is missing, reads it back, and
              prepares a report with the 72 hour window for insurance.
            </p>
            <div className="cta-row">
              <a className="btn btn-ink" href="#report">Start a report</a>
              <a className="btn" href="#how">How it works</a>
            </div>
            <p className="hero-note">
              No sign-in. Reports stay on this device. AI extraction: {aiReady ? "key set" : "key not set"}. The built-in rules always run.
            </p>
          </div>
          <div className="preview" aria-hidden="true">
            <div className="bubble"><small>Farmer</small>Kal baarish se do bigha kapas kharab ho gaya.</div>
            <div className="bubble"><small>Kisan Haq</small>Crop: Cotton. Cause: Rain. Date: 29 Nov 2026. Area: 2 bigha. Which village?</div>
          </div>
        </section>

        <div className="stats">
          {STATS.map((stat) => (
            <div className="stat" key={stat.title}>
              <strong>{stat.title}</strong>
              <span>{stat.text}</span>
            </div>
          ))}
        </div>

        <section className="section" id="how">
          <p className="section-label">01 / How it works</p>
          <h2>From a spoken sentence to a checked report</h2>
          <p className="sub">The app never decides a claim. It collects facts, reads them back, and waits for your yes.</p>
          <ol className="steps">
            {STEPS.map((step) => (
              <li key={step.title}>
                <b>{step.title}</b>
                <span>{step.text}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="section" id="report">
          <p className="section-label">02 / Report</p>
          <h2>Start your report</h2>
          <p className="sub">Speak your answers or type them. Nothing is filed for you.</p>
          <div className="panel">
            <ReportFlow />
          </div>
        </section>

        <footer className="footer">
          Kisan Haq prepares a report. It does not file or approve claims, and does not decide eligibility.
        </footer>
      </main>
    </div>
  );
}
