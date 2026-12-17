"use client";
import React, { Suspense } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useLanguage } from "@/context/LanguageContext";
import { useTransition } from "react";
import { useAuth } from "@/components/AuthProvider";

const primaryBlue = "bg-[#0B4C8C]";

function LanguageSwitcher({ highlight }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { lang: currentLang } = useLanguage();
  const [localLang, setLocalLang] = React.useState(currentLang);

  React.useEffect(() => {
    setLocalLang(currentLang);
  }, [currentLang]);

  const [isPending, startTransition] = useTransition();

  const handleLangChange = (lang) => {
    if (lang === currentLang) return;

    setLocalLang(lang); // 🔥 THIS is the key line

    const params = new URLSearchParams(searchParams.toString());
    params.set("lang", lang);

    startTransition(() => {
      router.push(`${pathname}?${params.toString()}`);
    });
  };

  return (
    <div className="flex items-center bg-white/10 rounded-full p-[2px] scale-90 md:scale-100">
      <button
        onClick={() => handleLangChange("en")}
        className={`px-2 py-0.5 text-[11px] md:text-xs rounded-full transition ${
          localLang === "en" ? "bg-white text-[#0B4C8C]" : "text-white"
        } ${isPending ? "opacity-70" : ""}`}
      >
        EN
        {highlight && localLang === "en" && <span className="lang-underline" />}
      </button>

      <button
        onClick={() => handleLangChange("kn")}
        className={`px-2 py-0.5 text-[11px] md:text-xs rounded-full transition ${
          localLang === "kn" ? "bg-white text-[#0B4C8C]" : "text-white"
        } ${isPending ? "opacity-70" : ""}`}
      >
        KN
        {highlight && localLang === "kn" && <span className="lang-underline" />}
      </button>
    </div>
  );
}

const Navbar = () => {
  const [isMenuOpen, setIsMenuOpen] = React.useState(false);
  const [isAccountMenuOpen, setIsAccountMenuOpen] = React.useState(false);
  const [showLanguageHint, setShowLanguageHint] = React.useState(true);
  const { lang } = useLanguage();
  const { user, profile, role, logout } = useAuth();
  const accountEmail = profile?.email || user?.email || "";
  const identitySource = profile?.displayName?.trim() || accountEmail.split("@")[0];
  const identityParts = identitySource.split(/[\s._-]+/).filter(Boolean);
  const accountInitials = identityParts
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase() || "?";
  const roleBorder = {
    ustaad: "border-green-400",
    user: "border-sky-300",
    superadmin: "border-red-500",
    admin: "border-amber-400",
  }[role] || "border-white/60";

  const handleLogout = async () => {
    setIsAccountMenuOpen(false);
    setIsMenuOpen(false);
    await logout();
  };
  const navText = {
    en: {
      home: "Home",
      pioneers: "Pioneers",
      digipaper: "Digital Paper",
      articles: "Articles",
      calendar: "Calendar",
      security: "Account & security",
    },
    kn: {
      home: "ಮುಖಪುಟ",
      pioneers: "ಪೂರ್ವಜರು",
      digipaper: "ಡಿಜಿಟಲ್ ಪತ್ರಿಕೆ",
      articles: "ಲೇಖನಗಳು",
      calendar: "ಕ್ಯಾಲೆಂಡರ್",
      security: "ಖಾತೆ ಮತ್ತು ಭದ್ರತೆ",
    },
  };

  const t = navText[lang];

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setShowLanguageHint(false);
    }, 5000);

    return () => clearTimeout(timer);
  }, []);

  React.useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 768) {
        setIsMenuOpen(false);
      }
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  return (
    <nav
      className={`sticky top-0 z-50 ${primaryBlue} border-b border-white/10`}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-14">
          {/* Logo */}
          <Link href={`/?lang=${lang}`} className="flex items-center">
            <img
              src="/logo.png"
              alt="ALANSARWEEKLY Logo"
              className="h-9 md:h-11 w-auto"
            />
          </Link>

          {/* Desktop Links */}
          <div className="hidden md:flex items-center space-x-6">
            <Link
              href={`/?lang=${lang}`}
              className="text-white/80 hover:text-white text-sm font-medium transition"
            >
              {t.home}
            </Link>
            <Link
              href={`/about?lang=${lang}`}
              className="text-white/80 hover:text-white text-sm font-medium transition"
            >
              {t.pioneers}
            </Link>
            <Link
              href={`/digipaper?lang=${lang}`}
              className="text-white/80 hover:text-white text-sm font-medium transition"
            >
              {t.digipaper}
            </Link>

            <Link
              href={`/article?lang=${lang}`}
              className="text-white/80 hover:text-white text-sm font-medium transition"
            >
              {t.articles}
            </Link>
            <Link
              href={`/calendar?lang=${lang}`}
              className="text-white/80 hover:text-white text-sm font-medium transition"
            >
              {t.calendar}
            </Link>
          </div>

          {/* Right Side */}
          <div className="relative flex items-center gap-2">
            {showLanguageHint && (
              <div
                className="
        absolute
        top-9
        right-0
        z-50

        bg-white
        border
        border-gray-200

        rounded-lg
        shadow-md

        px-3
        py-2

        text-xs
        text-gray-600

        whitespace-nowrap

        animate-languageHint
      "
              >
                <div className="font-medium">🌐 English ↔ ಕನ್ನಡ</div>

                <div className="text-[11px] text-gray-500">Change language</div>

                <div
                  className="
          absolute
          -top-1
          right-5

          w-2
          h-2

          bg-white

          border-l
          border-t
          border-gray-200

          rotate-45
        "
                />
              </div>
            )}

            <Suspense fallback={null}>
              <LanguageSwitcher />
            </Suspense>

            {user && (
              <div className="relative hidden md:block">
                <button
                  type="button"
                  onClick={() => setIsAccountMenuOpen((open) => !open)}
                  className={`flex h-9 w-9 items-center justify-center rounded-full border-2 ${roleBorder} bg-white/15 text-xs font-semibold text-white transition hover:bg-white/25`}
                  aria-expanded={isAccountMenuOpen}
                  aria-haspopup="menu"
                  aria-label="Open account menu"
                >
                  <span className="leading-none">{accountInitials}</span>
                </button>
                {isAccountMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 top-full z-50 mt-2 w-56 max-w-[calc(100vw-2rem)] rounded-md border border-gray-200 bg-white p-2 text-gray-800 shadow-lg"
                  >
                    <div className="break-all px-2 py-1.5 text-xs text-gray-600" title={accountEmail}>
                      {accountEmail}
                    </div>
                    <Link href={`/account-security?lang=${lang}`} onClick={() => setIsAccountMenuOpen(false)} role="menuitem" className="block rounded px-2 py-1.5 text-left text-sm font-medium hover:bg-gray-100">
                      {t.security}
                    </Link>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleLogout}
                      className="w-full rounded px-2 py-1.5 text-left text-sm font-medium hover:bg-gray-100"
                    >
                      Logout
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Mobile Burger */}
            <button
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              className="md:hidden text-white"
              aria-label="Toggle menu"
            >
              {isMenuOpen ? <X size={24} /> : <Menu size={24} />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Menu */}
      {isMenuOpen && (
        <div className="md:hidden px-4 pb-4 bg-[#0B4C8C] space-y-4">
          <Link
            href={`/?lang=${lang}`}
            onClick={() => setIsMenuOpen(false)}
            className="block text-white text-base font-medium hover:bg-white/10 rounded px-3 py-2"
          >
            {t.home}
          </Link>

          <Link
            href={`/about?lang=${lang}`}
            onClick={() => setIsMenuOpen(false)}
            className="block text-white text-base font-medium hover:bg-white/10 rounded px-3 py-2"
          >
            {t.pioneers}
          </Link>
          <Link
            href={`/digipaper?lang=${lang}`}
            onClick={() => setIsMenuOpen(false)}
            className="block text-white text-base font-medium hover:bg-white/10 rounded px-3 py-2"
          >
            {t.digipaper}
          </Link>

          <Link
            href={`/article?lang=${lang}`}
            onClick={() => setIsMenuOpen(false)}
            className="block text-white text-base font-medium hover:bg-white/10 rounded px-3 py-2"
          >
            {t.articles}
          </Link>

          <Link
            href={`/calendar?lang=${lang}`}
            onClick={() => setIsMenuOpen(false)}
            className="block text-white text-base font-medium hover:bg-white/10 rounded px-3 py-2"
          >
            {t.calendar}
          </Link>

          {user && (
            <div className="relative flex justify-end border-t border-white/15 pt-3">
              <button
                type="button"
                onClick={() => setIsAccountMenuOpen((open) => !open)}
                className={`flex h-9 w-9 items-center justify-center rounded-full border-2 ${roleBorder} bg-white/15 text-xs font-semibold text-white transition hover:bg-white/25`}
                aria-expanded={isAccountMenuOpen}
                aria-haspopup="menu"
                aria-label="Open account menu"
              >
                <span className="leading-none">{accountInitials}</span>
              </button>
              {isAccountMenuOpen && (
                <div role="menu" className="absolute right-0 top-full z-50 mt-1 w-56 max-w-[calc(100vw-2rem)] rounded border border-gray-200 bg-white p-2 text-gray-800 shadow-lg">
                  <div className="break-all px-2 py-1.5 text-xs text-gray-600" title={accountEmail}>
                    {accountEmail}
                  </div>
                  <Link href={`/account-security?lang=${lang}`} onClick={() => { setIsAccountMenuOpen(false); setIsMenuOpen(false); }} role="menuitem" className="block rounded px-2 py-1.5 text-left text-sm font-medium hover:bg-gray-100">
                    {t.security}
                  </Link>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleLogout}
                    className="w-full rounded px-2 py-1.5 text-left text-sm font-medium hover:bg-gray-100"
                  >
                    Logout
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </nav>
  );
};

export default Navbar;
