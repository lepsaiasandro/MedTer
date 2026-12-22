import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "../api";
import { usePrefs } from "../i18n";
import { Cap, Check, Pin, Stethoscope, Calendar, Shield } from "../components/icons";
import { StarsView } from "../components/Stars";
import { postPath } from "../lib/postLink";
import logoIcon from "../assets/medter-icon.png";

interface TopCenter {
  userId: string;
  name: string;
  city?: string;
  averageRating: number;
  ratingCount: number;
}

interface UpcomingTraining {
  id: number;
  title: string;
  startDate?: string;
  points: number;
  format?: string;
  city?: string;
  centerName: string;
}

export default function Home() {
  const { t, lang } = usePrefs();
  const navigate = useNavigate();
  const [topCenters, setTopCenters] = useState<TopCenter[]>([]);
  const [upcoming, setUpcoming] = useState<UpcomingTraining[]>([]);
  const [loadingTop, setLoadingTop] = useState(true);
  const [loadingTrainings, setLoadingTrainings] = useState(true);

  useEffect(() => {
    let cancelled = false;
    api.get<TopCenter[]>("/training-centers")
      .then((r) => {
        if (cancelled) return;
        const ranked = [...r.data]
          .sort((a, b) => b.averageRating - a.averageRating || b.ratingCount - a.ratingCount || a.name.localeCompare(b.name, "ka"))
          .slice(0, 4);
        setTopCenters(ranked);
      })
      .catch(() => { if (!cancelled) setTopCenters([]); })
      .finally(() => { if (!cancelled) setLoadingTop(false); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    api.get<UpcomingTraining[]>("/announcements")
      .then((r) => {
        if (cancelled) return;
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const list = [...r.data]
          .filter((a) => !a.startDate || new Date(a.startDate).getTime() >= today.getTime())
          .sort((a, b) => new Date(a.startDate ?? Number.MAX_SAFE_INTEGER).getTime() - new Date(b.startDate ?? Number.MAX_SAFE_INTEGER).getTime())
          .slice(0, 3);
        setUpcoming(list);
      })
      .catch(() => { if (!cancelled) setUpcoming([]); })
      .finally(() => { if (!cancelled) setLoadingTrainings(false); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const id = window.location.hash.replace("#", "");
    if (!id) return;
    const timer = window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
    return () => window.clearTimeout(timer);
  }, []);

  const fmtDate = (iso?: string) => {
    if (!iso) return t("თარიღი მალე", "Date soon");
    const d = new Date(iso);
    if (isNaN(d.getTime())) return t("თარიღი მალე", "Date soon");
    return d.toLocaleDateString(lang === "en" ? "en-GB" : "ka-GE", { day: "numeric", month: "short" });
  };

  return (
    <div className="landing">
      <div className="landing-bg" aria-hidden="true">
        <div className="landing-hero-glow landing-hero-glow--soft" />
      </div>

      <section className="landing-hero">
        <div className="landing-hero-inner">
          <img src={logoIcon} alt="" className="landing-brand" />
          <h1 className="landing-title">
            Med<span>Ter</span>.ge
          </h1>
          <p className="landing-tagline">
            {t(
              "სამედიცინო ტრენინგები, ცენტრები და უპგ ქულები ერთ სივრცეში.",
              "Medical trainings, centers and CPD points in one place."
            )}
          </p>
          <div className="landing-cta">
            <button type="button" className="btn btn-primary btn-lg" onClick={() => navigate("/register")}>
              {t("რეგისტრაცია", "Register")}
            </button>
            <button type="button" className="btn btn-ghost btn-lg" onClick={() => navigate("/announcements")}>
              {t("ტრენინგების ნახვა", "Browse trainings")}
            </button>
          </div>
        </div>
      </section>

      <section className="landing-section landing-trust" aria-label={t("რატომ MedTer", "Why MedTer")}>
        <div className="landing-trust-grid">
          <div className="landing-trust-item">
            <Shield size={18} />
            <div>
              <strong>{t("ექიმები და ცენტრები", "Doctors and centers")}</strong>
              <p>{t("ორივე მხარე ერთ პლატფორმაზე ხვდება.", "Both sides meet on one platform.")}</p>
            </div>
          </div>
          <div className="landing-trust-item">
            <Calendar size={18} />
            <div>
              <strong>{t("უპგ ქულები", "CPD points")}</strong>
              <p>{t("ტრენინგები და ქულები ერთ ადგილას გროვდება.", "Trainings and points stay in one place.")}</p>
            </div>
          </div>
          <div className="landing-trust-item">
            <Cap size={18} />
            <div>
              <strong>{t("ცენტრების აღმოჩენა", "Discover centers")}</strong>
              <p>{t("იპოვე პროგრამები სპეციალობისა და ფორმატის მიხედვით.", "Find programs by specialty and format.")}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="landing-section landing-top" id="upcoming">
        <div className="landing-top-head">
          <div>
            <h2 className="section-title">{t("მომავალი ტრენინგები", "Upcoming trainings")}</h2>
            <p className="landing-section-sub">
              {t("გადახედე უახლოეს პროგრამებს სტუმრადაც.", "Browse upcoming programs even as a guest.")}
            </p>
          </div>
          <Link to="/announcements" className="btn btn-text btn-sm landing-top-all">
            {t("ყველა ტრენინგი →", "All trainings →")}
          </Link>
        </div>

        {loadingTrainings ? (
          <div className="landing-train-grid">
            {[0, 1, 2].map((i) => <div key={i} className="landing-top-skel" />)}
          </div>
        ) : upcoming.length === 0 ? (
          <p className="landing-top-empty">
            {t("ამ მომენტში გამოქვეყნებული ტრენინგი არ არის.", "No published trainings right now.")}
          </p>
        ) : (
          <div className="landing-train-grid">
            {upcoming.map((a, i) => (
              <button
                key={a.id}
                type="button"
                className="landing-train-card reveal"
                style={{ animationDelay: `${i * 60}ms` }}
                onClick={() => navigate(postPath(a.id))}
              >
                <span className="landing-train-date">
                  <Calendar size={14} /> {fmtDate(a.startDate)}
                </span>
                <strong>{a.title}</strong>
                <span className="landing-train-meta">
                  {a.centerName}
                  {a.format ? ` · ${a.format === "ონლაინ" ? t("ონლაინ", "Online") : (a.city || t("დასწრებით", "In person"))}` : ""}
                </span>
                {a.points > 0 && (
                  <span className="landing-train-points">{a.points} {t("უპგ", "CPD")}</span>
                )}
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="landing-section landing-top" id="top-centers">
        <div className="landing-top-head">
          <div>
            <h2 className="section-title">{t("ტოპ ტრენინგ ცენტრები", "Top training centers")}</h2>
            <p className="landing-section-sub">
              {t(
                "ცენტრები, რომლებსაც ექიმები ყველაზე ხშირად ირჩევენ.",
                "Centers that doctors choose most often."
              )}
            </p>
          </div>
          <button type="button" className="btn btn-text btn-sm landing-top-all" onClick={() => navigate("/centers")}>
            {t("ყველა ცენტრი →", "All centers →")}
          </button>
        </div>

        {loadingTop ? (
          <div className="landing-top-grid">
            {[0, 1, 2, 3].map((i) => <div key={i} className="landing-top-skel" />)}
          </div>
        ) : topCenters.length === 0 ? (
          <p className="landing-top-empty">
            {t("ჯერ არ არის ტრენინგ ცენტრები.", "No training centers yet.")}
          </p>
        ) : (
          <div className="landing-top-grid">
            {topCenters.map((c, i) => {
              const noRating = !c.ratingCount;
              return (
                <button
                  key={c.userId}
                  type="button"
                  className="landing-top-card reveal"
                  style={{ animationDelay: `${i * 60}ms` }}
                  onClick={() => navigate(`/centers/${c.userId}`)}
                >
                  <span className="landing-top-rank">{i + 1}</span>
                  <span className="landing-top-body">
                    <strong>{c.name}</strong>
                    {c.city && (
                      <span className="landing-top-city">
                        <Pin size={12} /> {c.city}
                      </span>
                    )}
                    <span className="landing-top-meta">
                      {noRating ? (
                        <span className="landing-top-norate">
                          {t("შეფასება ჯერ არ არის", "No rating yet")}
                        </span>
                      ) : (
                        <StarsView value={c.averageRating} count={c.ratingCount} size={13} />
                      )}
                      {noRating && (
                        <span className="landing-top-new">{t("ახალი", "New")}</span>
                      )}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <section className="landing-section landing-audience" id="audience">
        <div className="landing-audience-head">
          <h2 className="section-title">{t("ვისთვისაა MedTer", "Who MedTer is for")}</h2>
          <p className="landing-section-sub">
            {t("ერთი პლატფორმა ექიმებისა და ტრენინგ ცენტრებისთვის.", "One platform for doctors and training centers.")}
          </p>
        </div>

        <div className="landing-roles">
          <div className="landing-role reveal">
            <span className="landing-role-icon" aria-hidden="true">
              <Stethoscope size={20} />
            </span>
            <h3>{t("ექიმებისთვის", "For doctors")}</h3>
            <p className="landing-role-desc">
              {t(
                "იპოვე ტრენინგები შენი სპეციალობის მიხედვით და დააგროვე უპგ ქულები.",
                "Find trainings by your specialty and earn CPD credits."
              )}
            </p>
            <ul className="checks">
              <li><Check size={16} /> {t("ცენტრების ძიება და შეფასება", "Search and rate centers")}</li>
              <li><Check size={16} /> {t("ტრენინგებზე დარეგისტრირება", "Register for trainings")}</li>
              <li><Check size={16} /> {t("უპგ ქულების თვალყური", "Track CPD points")}</li>
            </ul>
            <button
              type="button"
              className="btn btn-ghost landing-role-cta"
              onClick={() => navigate("/register?role=doctor")}
            >
              {t("ექიმის რეგისტრაცია", "Doctor registration")}
            </button>
          </div>

          <div className="landing-role reveal" style={{ animationDelay: "80ms" }}>
            <span className="landing-role-icon" aria-hidden="true">
              <Cap size={20} />
            </span>
            <h3>{t("ტრენინგ ცენტრებისთვის", "For training centers")}</h3>
            <p className="landing-role-desc">
              {t(
                "გამოაქვეყნე პროგრამები, მართე მონაწილეები და გაიზარდე აუდიტორია.",
                "Publish programs, manage participants, and grow your audience."
              )}
            </p>
            <ul className="checks">
              <li><Check size={16} /> {t("ტრენინგების გამოქვეყნება", "Publish trainings")}</li>
              <li><Check size={16} /> {t("მონაწილეების მართვა", "Manage participants")}</li>
              <li><Check size={16} /> {t("აუდიტორიის ზრდა ერთ ადგილას", "Grow your audience in one place")}</li>
            </ul>
            <button
              type="button"
              className="btn btn-ghost landing-role-cta"
              onClick={() => navigate("/register?role=center")}
            >
              {t("ცენტრის რეგისტრაცია", "Center registration")}
            </button>
          </div>
        </div>
      </section>

      <section className="landing-section landing-banner" id="contact">
        <div className="landing-banner-inner reveal">
          <h2>{t("მზად ხარ პროფესიული ზრდისთვის?", "Ready for professional growth?")}</h2>
          <p>
            {t(
              "შექმენი ანგარიში რამდენიმე წუთში. კითხვებისთვის: info.medter@gmail.com",
              "Create an account in a few minutes. Questions: info.medter@gmail.com"
            )}
          </p>
          <div className="landing-banner-cta">
            <button type="button" className="btn btn-primary btn-lg" onClick={() => navigate("/register")}>
              {t("რეგისტრაცია", "Register")}
            </button>
            <button type="button" className="btn btn-ghost btn-lg" onClick={() => navigate("/login")}>
              {t("შესვლა", "Sign in")}
            </button>
            <a className="btn btn-ghost btn-lg" href="mailto:info.medter@gmail.com">
              {t("მეილი", "Email")}
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
