import { Link } from "react-router-dom";
import { usePrefs } from "../i18n";

export default function Terms() {
  const { t } = usePrefs();
  return (
    <div className="plans-page" style={{ maxWidth: 720 }}>
      <header className="plans-head">
        <h1>{t("მომსახურების პირობები", "Terms of service")}</h1>
        <p>{t("ბოლო განახლება: 2026", "Last updated: 2026")}</p>
      </header>
      <div style={{ display: "flex", flexDirection: "column", gap: 14, color: "var(--text-body)", lineHeight: 1.6, fontSize: 14.5 }}>
        <p>
          {t(
            "MedTer არის პლატფორმა ქართველი ექიმებისა და ტრენინგ ცენტრებისთვის. ანგარიშის შექმნით ეთანხმები ამ პირობებს.",
            "MedTer is a platform for Georgian doctors and training centers. By creating an account you agree to these terms."
          )}
        </p>
        <p>
          {t(
            "ტრენინგ ცენტრებმა გამოქვეყნებისთვის უნდა ჰქონდეთ აქტიური MedTer Pro გამოწერა. მონახაზები უფასოა. ადმინისტრატორი შეიძლება დაამტკიცოს ან უარყოს ანგარიშები და განცხადებები.",
            "Training centers need an active MedTer Pro subscription to publish. Drafts are free. An administrator may approve or reject accounts and listings."
          )}
        </p>
        <p>
          {t(
            "მომხმარებლები პასუხისმგებელნი არიან შინაარსის სიზუსტეზე. აკრძალულია სპამი, შეცდომაში შემყვანი ინფორმაცია და არაავტორიზებული წვდომა.",
            "Users are responsible for the accuracy of their content. Spam, misleading information, and unauthorized access are prohibited."
          )}
        </p>
        <p>
          {t(
            "MedTer არ არის სამედიცინო რჩევა. ტრენინგების შინაარსზე პასუხისმგებელია გამომცემელი ცენტრი.",
            "MedTer is not medical advice. Publishing centers are responsible for training content."
          )}
        </p>
        <p><Link to="/privacy">{t("კონფიდენციალურობა", "Privacy")}</Link> · <Link to="/">{t("მთავარი", "Home")}</Link></p>
      </div>
    </div>
  );
}
