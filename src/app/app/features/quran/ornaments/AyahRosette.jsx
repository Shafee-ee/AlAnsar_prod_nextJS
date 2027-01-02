import "./AyahRosette.css";
export default function AyahRosette({ number }) {
  const digits = String(number).replace(/[0-9]/g, d => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);
  return (
    <span className="al-ayah-rosette" aria-hidden="true" data-digits={digits.length}>
      <svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="-50 -50 100 100" aria-hidden="true" focusable="false"><path d="M0.00 -49.00L10.87 -40.57L24.50 -42.44L29.70 -29.70L42.44 -24.50L40.57 -10.87L49.00 -0.00L40.57 10.87L42.44 24.50L29.70 29.70L24.50 42.44L10.87 40.57L0.00 49.00L-10.87 40.57L-24.50 42.44L-29.70 29.70L-42.44 24.50L-40.57 10.87L-49.00 0.00L-40.57 -10.87L-42.44 -24.50L-29.70 -29.70L-24.50 -42.44L-10.87 -40.57Z" fill="var(--quran-ornament-primary,#10345a)" stroke="var(--quran-ornament-accent,#c4984c)" strokeWidth="2"/><circle r="39" fill="var(--quran-ornament-secondary,#168085)" stroke="var(--quran-ornament-accent,#c4984c)" strokeWidth="2"/><circle r="34" fill="var(--quran-ornament-fill,#fffcf1)" stroke="var(--quran-ornament-accent,#c4984c)" strokeWidth="2.4"/></svg>
      <bdi dir="ltr" lang="ar">{digits}</bdi>
    </span>
  );
}
