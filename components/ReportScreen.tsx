import { useEffect, useState } from "react";
import { formatIstDateTime, reportRows } from "../lib/format";
import type { Strings } from "../lib/i18n/types";
import { reportText, type Report } from "../lib/report/build";
import { damageWindow, timeLeft, type DamageWindow } from "../lib/report/window";
import { deleteAllReports } from "../lib/report/store";
import type { Fields } from "../lib/types";

const CLOCK_TICK_MS = 30_000;

function useNow(intervalMs: number): Date {
  const [now, setNow] = useState<Date>(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

function windowFor(fields: Fields): DamageWindow | null {
  return fields.damageDate === null ? null : damageWindow(fields.damageDate, fields.damageTime);
}

function countdownText(s: Strings, window: DamageWindow, now: Date): string {
  const left = timeLeft(window.deadline, now);
  if (left.expired) {
    return s.windowExpired;
  }
  return s.windowLeft.replace("{h}", String(left.hours)).replace("{m}", String(left.minutes));
}

function WindowBox({ s, countdown, now }: { s: Strings; countdown: DamageWindow; now: Date }) {
  return (
    <section className="window-box" aria-labelledby="window-title">
      <h3 id="window-title" className="window-title">{s.windowTitle}</h3>
      <p className="window-count">{countdownText(s, countdown, now)}</p>
      {!countdown.timeKnown && <p className="window-note">{s.windowNoTime}</p>}
      <p>{s.pmfbyAdvice}</p>
      <p className="window-note">{s.verifyNote}</p>
    </section>
  );
}

export function ReportScreen({ s, report, saved, onRestart }: {
  s: Strings;
  report: Report;
  saved: boolean;
  onRestart: () => void;
}) {
  const now = useNow(CLOCK_TICK_MS);
  const [notice, setNotice] = useState<string | null>(null);
  const [armedDelete, setArmedDelete] = useState(false);
  const countdown = windowFor(report.fields);
  const insuredMayClaim = report.fields.insured === "yes" || report.fields.insured === "unsure";

  async function share(): Promise<void> {
    const text = reportText(report, s);
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: s.reportHeader, text });
        return;
      } catch (error: unknown) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      setNotice(s.copied);
    } catch {
      setNotice(s.shareFailed);
    }
  }

  function deleteData(): void {
    if (!armedDelete) {
      setArmedDelete(true);
      setNotice(s.deleteConfirm);
      return;
    }
    const ok = deleteAllReports();
    setNotice(ok ? s.deleted : s.deleteFailed);
    setArmedDelete(false);
  }

  return (
    <div className="panel-body print-area">
      <p className="step-label">{s.summaryTitle}</p>
      <h2 className="question">{s.summaryText}</h2>
      <p className="meta">{s.createdAt}: {formatIstDateTime(report.createdAt, s.dateLocale)}</p>
      <dl className="report-table">
        {reportRows(report.fields, s).map((row) => (
          <div className="report-row" key={row.field}>
            <dt>{row.label}</dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>

      <section className="photos">
        <h3 className="window-title">{s.photosTitle}</h3>
        <ol>
          {s.photos.map((photo) => <li key={photo}>{photo}</li>)}
        </ol>
      </section>

      {insuredMayClaim && countdown !== null && <WindowBox s={s} countdown={countdown} now={now} />}

      {!saved && <p className="notice" role="alert">{s.saveFailed}</p>}
      {notice !== null && <p className="notice" role="status">{notice}</p>}

      <div className="actions no-print">
        <button type="button" className="btn btn-ink" onClick={() => globalThis.print()}>{s.printReport}</button>
        <button type="button" className="btn" onClick={() => void share()}>{s.shareReport}</button>
      </div>
      <p className="privacy no-print">{s.reportNote}</p>
      <div className="actions no-print">
        <button type="button" className="btn btn-ghost" onClick={deleteData}>{s.deleteData}</button>
        <button type="button" className="btn btn-ghost" onClick={onRestart}>{s.restart}</button>
      </div>
    </div>
  );
}
