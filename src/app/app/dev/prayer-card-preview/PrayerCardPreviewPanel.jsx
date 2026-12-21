"use client";

import { useEffect, useState } from "react";
import PrayerAndQiblaCard from "../../features/prayer/PrayerAndQiblaCard.jsx";

const skyStates = [
  { sky: "fajr", names: { en: "Fajr", kn: "ಫಜ್ರ್" }, times: { en: "5:14 AM", kn: "೫:೧೪ ಬೆಳಗ್ಗೆ" }, previous: { en: "Isha", kn: "ಇಶಾ" } },
  { sky: "sunrise", names: { en: "Sunrise", kn: "ಸೂರ್ಯೋದಯ" }, times: { en: "6:27 AM", kn: "೬:೨೭ ಬೆಳಗ್ಗೆ" }, previous: { en: "Fajr", kn: "ಫಜ್ರ್" } },
  { sky: "dhuhr", names: { en: "Dhuhr", kn: "ದುಹರ್" }, times: { en: "12:28 PM", kn: "೧೨:೨೮ ಮಧ್ಯಾಹ್ನ" }, previous: { en: "Fajr", kn: "ಫಜ್ರ್" } },
  { sky: "asr", names: { en: "Asr", kn: "ಅಸರ್" }, times: { en: "3:56 PM", kn: "೩:೫೬ ಸಂಜೆ" }, previous: { en: "Dhuhr", kn: "ದುಹರ್" } },
  { sky: "maghrib", names: { en: "Maghrib", kn: "ಮಗ್ರಿಬ್" }, times: { en: "6:12 PM", kn: "೬:೧೨ ಸಂಜೆ" }, previous: { en: "Asr", kn: "ಅಸರ್" } },
  { sky: "isha", names: { en: "Isha", kn: "ಇಶಾ" }, times: { en: "7:28 PM", kn: "೭:೨೮ ರಾತ್ರಿ" }, previous: { en: "Maghrib", kn: "ಮಗ್ರಿಬ್" } },
];

const copy = {
  en: { heading: "Prayer card visual preview", note: "Deterministic preview data only. Prayer timings, preferences and production data are not changed.", language: "Language", appearance: "Appearance", width: "Viewport width", system: "System", light: "Light", dark: "Dark", replay: "Replay gloss sweep", state: (name) => `${name} illustration` },
  kn: { heading: "ನಮಾಝ್ ಕಾರ್ಡ್ ದೃಶ್ಯ ಪೂರ್ವವೀಕ್ಷಣೆ", note: "ಸ್ಥಿರ ಪೂರ್ವವೀಕ್ಷಣೆ ದತ್ತಾಂಶ ಮಾತ್ರ. ನಮಾಝ್ ಸಮಯಗಳು, ಆದ್ಯತೆಗಳು ಅಥವಾ ಉತ್ಪಾದನಾ ದತ್ತಾಂಶ ಬದಲಾಗುವುದಿಲ್ಲ.", language: "ಭಾಷೆ", appearance: "ದೃಶ್ಯ", width: "ವೀಕ್ಷಣಾ ಅಗಲ", system: "ಸಿಸ್ಟಮ್", light: "ಬೆಳಕು", dark: "ಕತ್ತಲೆ", replay: "ಹೊಳಪು ಚಲನೆಯನ್ನು ಮತ್ತೆ ತೋರಿಸಿ", state: (name) => `${name} ಚಿತ್ರಣ` },
};

export default function PrayerCardPreviewPanel() {
  const [language, setLanguage] = useState("en");
  const [appearance, setAppearance] = useState("system");
  const [systemDark, setSystemDark] = useState(false);
  const [cardWidth, setCardWidth] = useState(390);
  const [replayGloss, setReplayGloss] = useState(false);
  const t = copy[language];
  const resolvedAppearance = appearance === "system" ? (systemDark ? "dark" : "light") : appearance;

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    setSystemDark(media.matches);
    const update = (event) => setSystemDark(event.matches);
    media.addEventListener?.("change", update);
    return () => media.removeEventListener?.("change", update);
  }, []);

  useEffect(() => {
    if (!replayGloss) return undefined;
    const timer = window.setTimeout(() => setReplayGloss(false), 1500);
    return () => window.clearTimeout(timer);
  }, [replayGloss]);

  function replay() {
    setReplayGloss(false);
    window.requestAnimationFrame(() => setReplayGloss(true));
  }

  return <main className="ui0135-preview" data-ui0135-preview="true" data-preview-appearance={resolvedAppearance} lang={language}>
    <header className="ui0135-preview-heading">
      <div><h1>{t.heading}</h1><p>{t.note}</p></div>
      <button type="button" onClick={replay}>{t.replay}</button>
    </header>
    <section className="ui0135-preview-controls" aria-label={language === "kn" ? "ಪೂರ್ವವೀಕ್ಷಣೆ ನಿಯಂತ್ರಣಗಳು" : "Preview controls"}>
      <label>{t.language}<select value={language} onChange={(event) => setLanguage(event.target.value)}><option value="en">English</option><option value="kn">ಕನ್ನಡ</option></select></label>
      <label>{t.appearance}<select value={appearance} onChange={(event) => setAppearance(event.target.value)}><option value="light">{t.light}</option><option value="dark">{t.dark}</option><option value="system">{t.system}</option></select></label>
      <label>{t.width}<select value={cardWidth} onChange={(event) => setCardWidth(Number(event.target.value))}><option value="320">320px</option><option value="360">360px</option><option value="390">390px</option></select></label>
    </section>
    <div className="ui0135-preview-cards" style={{ "--ui0135-preview-card-width": `${cardWidth}px` }}>
      {skyStates.map(({ sky, names, times, previous }, index) => {
        const name = names[language];
        return <article key={sky} aria-label={t.state(name)}>
          <PrayerAndQiblaCard compact preview={{
            sky,
            language,
            prayerName: name,
            scheduledTime: times[language],
            scheduledAt: `2026-12-21T${["05:14", "06:27", "12:28", "15:56", "18:12", "19:28"][index]}:00+05:30`,
            countdown: "00:42:18",
            previousPrayerName: previous[language],
            progressFraction: 0.62,
            replayGloss,
          }} />
        </article>;
      })}
    </div>
  </main>;
}
