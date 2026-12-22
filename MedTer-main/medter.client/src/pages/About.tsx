import { useNavigate } from "react-router-dom";
import { usePrefs } from "../i18n";
import { Cap, Check, Shield, Stethoscope, Calendar } from "../components/icons";
import logoIcon from "../assets/medter-icon.png";

export default function About() {
  const { t } = usePrefs();
  const navigate = useNavigate();

  return (
    <div className="landing about-page">
      <section className="landing-section landing-about-hero">
        <img src={logoIcon} alt="" className="landing-brand" />
        <h1 className="section-title" style={{ fontSize: "clamp(1.6rem, 1.2rem + 1.5vw, 2.1rem)" }}>
          Med<span style={{ color: "var(--brand)" }}>Ter</span>
        </h1>
        <p className="landing-section-sub" style={{ maxWidth: "42ch", marginTop: 10 }}>
          {t(
            "ქართული სამედიცინო საზოგადოებისთვის შექმნილი პლატფორმა. ტრენინგები, ცენტრები და უპგ ქულები ერთ სივრცეში.",
            "A platform built for the Georgian medical community. Trainings, centers and CPD points in one place."
          )}
        </p>
      </section>

      <section className="landing-section">
        <h2 className="section-title">{t("რა პრობლემას ვაგვარებთ", "The problem we solve")}</h2>
        <p className="landing-section-sub" style={{ maxWidth: "54ch" }}>
          {t(
            "ექიმები ტრენინგებს სხვადასხვა საიტსა და ჩატში ეძებენ; ცენტრებს კი რთული აქვთ აუდიტორიამდე მისვლა. MedTer ორივე მხარეს ერთ ადგილას აერთიანებს.",
            "Doctors hunt trainings across sites and chats; centers struggle to reach the right audience. MedTer brings both sides together."
          )}
        </p>
        <div className="landing-trust-grid" style={{ marginTop: 18 }}>
          <div className="landing-trust-item">
            <Calendar size={18} />
            <div>
              <strong>{t("ერთი კატალოგი", "One catalog")}</strong>
              <p>{t("მომავალი ტრენინგები ფილტრებითა და ძიებით.", "Upcoming trainings with filters and search.")}</p>
            </div>
          </div>
          <div className="landing-trust-item">
            <Shield size={18} />
            <div>
              <strong>{t("ექიმები და ცენტრები", "Doctors and centers")}</strong>
              <p>{t("ორივე მხარე ერთ პლატფორმაზე ხვდება.", "Both sides meet on one platform.")}</p>
            </div>
          </div>
          <div className="landing-trust-item">
            <Cap size={18} />
            <div>
              <strong>{t("უპგ თვალყური", "CPD tracking")}</strong>
              <p>{t("ქულები და ისტორია პროფილში რჩება.", "Points and history stay in your profile.")}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="landing-section landing-audience" id="audience">
        <div className="landing-audience-head">
          <h2 className="section-title">{t("ვისთვისაა", "Who it is for")}</h2>
          <p className="landing-section-sub">
            {t(
              "MedTer აერთიანებს ექიმებს და ტრენინგ ცენტრებს.",
              "MedTer connects doctors and training centers."
            )}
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
              <li><Check size={16} /> {t("პროფილების ძიება და დაფოლოვება", "Search and follow profiles")}</li>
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
                "მოიზიდე ექიმები, მართე კურსები და გაზარდე შენი აუდიტორია.",
                "Attract doctors, manage courses, and grow your audience."
              )}
            </p>
            <ul className="checks">
              <li><Check size={16} /> {t("კონფერენციებისა და ტრენინგების გამოქვეყნება", "Publish conferences and trainings")}</li>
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
          <h2>{t("კონტაქტი", "Contact")}</h2>
          <p>
            {t(
              "შექმენი ანგარიში რამდენიმე წუთში. კითხვებისთვის: info.medter@gmail.com",
              "Create an account in a few minutes. Questions: info.medter@gmail.com"
            )}
          </p>
          <div className="landing-banner-cta">
            <button className="btn btn-primary btn-lg" onClick={() => navigate("/register")}>
              {t("რეგისტრაცია", "Register")}
            </button>
            <button className="btn btn-ghost btn-lg" onClick={() => navigate("/login")}>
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
