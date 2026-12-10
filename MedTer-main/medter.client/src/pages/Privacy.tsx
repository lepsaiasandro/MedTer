import { Link } from "react-router-dom";
import { usePrefs } from "../i18n";

export default function Privacy() {
  const { t } = usePrefs();
  return (
    <div className="plans-page" style={{ maxWidth: 720 }}>
      <header className="plans-head">
        <h1>{t("კონფიდენციალურობა", "Privacy policy")}</h1>
        <p>{t("ბოლო განახლება: 2026", "Last updated: 2026")}</p>
      </header>
      <div style={{ display: "flex", flexDirection: "column", gap: 14, color: "var(--text-body)", lineHeight: 1.6, fontSize: 14.5 }}>
        <p>
          {t(
            "MedTer აგროვებს ანგარიშის მონაცემებს (ელფოსტა, სახელი, როლი, პროფილის დეტალები), ტრენინგების რეგისტრაციებს, ჩატის შეტყობინებებს და გამოწერის სტატუსს სერვისის მუშაობისთვის.",
            "MedTer collects account data (email, name, role, profile details), training registrations, chat messages, and subscription status to operate the service."
          )}
        </p>
        <p>
          {t(
            "მონაცემებს ვიყენებთ ანგარიშის ვერიფიკაციის, ტრენინგების ორგანიზების, შეტყობინებების და გადახდისთვის. არ ვყიდით პირად მონაცემებს მესამე მხარეებს.",
            "We use data for account verification, organizing trainings, messaging, and billing. We do not sell personal data to third parties."
          )}
        </p>
        <p>
          {t(
            "გადახდები მუშავდება Stripe-ის მეშვეობით. ბარათის მონაცემები ჩვენს სერვერებზე არ ინახება.",
            "Payments are processed by Stripe. Card details are not stored on our servers."
          )}
        </p>
        <p>
          {t(
            "კითხვებისთვის მოგვწერე: info.medter@gmail.com",
            "For questions, email info.medter@gmail.com"
          )}
        </p>
        <p><Link to="/">{t("მთავარზე დაბრუნება", "Back to home")}</Link></p>
      </div>
    </div>
  );
}
