import { useState } from "react";
import api from "../api";
import { usePrefs } from "../i18n";
import CoverCropModal from "./CoverCropModal";
import { CitySelect, SpecialtyMultiSelect, splitCategories } from "./CatalogSelect";

const MAX_SOURCE_BYTES = 8_000_000;
const HOURS = Array.from({ length: 12 }, (_, i) => String(i + 1));
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));

type Period = "AM" | "PM";

function readPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("not-image"));
      return;
    }
    if (file.size > MAX_SOURCE_BYTES) {
      reject(new Error("too-large"));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("read"));
    reader.readAsDataURL(file);
  });
}

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function fromIso(iso?: string | null) {
  if (!iso) return { date: "", hour: "9", minute: "00", period: "AM" as Period };
  // API returns Unspecified DateTime without Z — parse as wall clock, not UTC.
  const wall = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(iso.trim());
  const hasZone = /[zZ]|[+-]\d{2}:?\d{2}$/.test(iso.trim());
  if (wall && !hasZone) {
    const h24 = Number(wall[4]);
    const period: Period = h24 >= 12 ? "PM" : "AM";
    let hour = h24 % 12;
    if (hour === 0) hour = 12;
    return {
      date: `${wall[1]}-${wall[2]}-${wall[3]}`,
      hour: String(hour),
      minute: wall[5],
      period,
    };
  }
  const d = new Date(iso);
  if (isNaN(d.getTime())) return { date: "", hour: "9", minute: "00", period: "AM" as Period };
  const h24 = d.getHours();
  const period: Period = h24 >= 12 ? "PM" : "AM";
  let hour = h24 % 12;
  if (hour === 0) hour = 12;
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    hour: String(hour),
    minute: pad(d.getMinutes()),
    period,
  };
}

/** Local wall-clock datetime for API DateTime (Unspecified) — no Z / no UTC shift. */
function toIso(date: string, hour: string, minute: string, period: Period) {
  if (!date) return null;
  let h = Number(hour);
  const m = Number(minute);
  if (!Number.isInteger(h) || h < 1 || h > 12) return null;
  if (!Number.isInteger(m) || m < 0 || m > 59) return null;
  if (period === "AM") h = h === 12 ? 0 : h;
  else h = h === 12 ? 12 : h + 12;
  const [y, mo, da] = date.split("-").map(Number);
  if (!y || !mo || !da) return null;
  return `${date}T${pad(h)}:${pad(m)}:00`;
}

type FieldKey = "title" | "category" | "startDate" | "points" | "seats" | "city" | "meetingAccess" | "price" | "paymentLink" | "description";

export type TrainingFormInitial = {
  id: number;
  title: string;
  category?: string | null;
  format?: string | null;
  description?: string | null;
  shortDescription?: string | null;
  city?: string | null;
  meetingAccess?: string | null;
  imageUrl?: string | null;
  points?: number | null;
  seats?: number | null;
  price?: number | null;
  paymentLink?: string | null;
  startDate?: string | null;
  status?: string | null;
};

function truncateSummary(text: string, max = 160) {
  const oneLine = text.replace(/\s+/g, " ").trim();
  if (oneLine.length <= max) return oneLine;
  return `${oneLine.slice(0, max - 1).trimEnd()}…`;
}

type Props = {
  onClose: () => void;
  onSaved: () => void;
  /** When set, the modal updates this training instead of creating a new one. */
  initial?: TrainingFormInitial | null;
};

export { splitCategories };

export default function AddTrainingModal({ onClose, onSaved, initial }: Props) {
  const { t } = usePrefs();
  const isEdit = !!initial;
  const parsed = fromIso(initial?.startDate);
  const [title, setTitle] = useState(initial?.title ?? "");
  const [categories, setCategories] = useState<string[]>(() => splitCategories(initial?.category));
  const [format, setFormat] = useState(initial?.format || "ონლაინ");
  const [date, setDate] = useState(parsed.date);
  const [hour, setHour] = useState(parsed.hour);
  const [minute, setMinute] = useState(parsed.minute);
  const [period, setPeriod] = useState<Period>(parsed.period);
  const [points, setPoints] = useState(
    initial?.points != null && initial.points !== undefined ? String(initial.points) : ""
  );
  const [seats, setSeats] = useState(
    initial?.seats != null && initial.seats !== undefined ? String(initial.seats) : ""
  );
  const [city, setCity] = useState(initial?.city ?? "");
  const [meetingAccess, setMeetingAccess] = useState(initial?.meetingAccess ?? "");
  const [description, setDescription] = useState(
    initial?.description || initial?.shortDescription || ""
  );
  const [price, setPrice] = useState(
    initial?.price != null && initial.price !== undefined ? String(initial.price) : "0"
  );
  const [paymentLink, setPaymentLink] = useState(initial?.paymentLink ?? "");
  const [imageUrl, setImageUrl] = useState(initial?.imageUrl ?? "");
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [saving, setSaving] = useState<"Published" | "Draft" | null>(null);
  const [formError, setFormError] = useState("");

  const onPickPhoto = async (file?: File) => {
    if (!file) return;
    setPhotoBusy(true);
    setFormError("");
    try {
      const data = await readPhoto(file);
      setCropSrc(data);
    } catch (err: unknown) {
      const code = (err as { message?: string })?.message;
      if (code === "too-large") {
        setFormError(t("ფოტო ძალიან დიდია (მაქს. ~8MB)", "Photo is too large (max ~8MB)"));
      } else if (code === "not-image") {
        setFormError(t("აირჩიე სურათის ფაილი", "Choose an image file"));
      } else {
        setFormError(t("ფოტოს ატვირთვა ვერ მოხერხდა", "Could not upload photo"));
      }
    } finally {
      setPhotoBusy(false);
    }
  };

  const submit = async (status: "Published" | "Draft") => {
    const next: Partial<Record<FieldKey, string>> = {};
    const startIso = toIso(date, hour, minute, period);
    if (!title.trim()) next.title = t("სათაური სავალდებულოა", "Title is required");
    const priceValue = Number(price);
    if (price.trim() === "" || Number.isNaN(priceValue) || priceValue < 0 || !Number.isInteger(priceValue)) {
      next.price = t("მიუთითე ფასი (0 = უფასო)", "Enter a price (0 = free)");
    }
    const payLink = paymentLink.trim();
    if (payLink && !/^https?:\/\//i.test(payLink)) {
      next.paymentLink = t("ლინკი https://-ით უნდა იწყებოდეს", "The link must start with https://");
    }
    if (status === "Published") {
      if (categories.length === 0) next.category = t("აირჩიე სპეციალობა", "Choose a specialty");
      if (!date || !startIso) next.startDate = t("მიუთითე თარიღი და დრო", "Set the date and time");
      if (points.trim() === "" || Number.isNaN(Number(points)) || Number(points) < 0) {
        next.points = t("მიუთითე უპგ ქულა", "Enter CPD points");
      }
      const seatCount = Number(seats);
      if (seats.trim() === "" || !Number.isInteger(seatCount) || seatCount < 1) {
        next.seats = t("მიუთითე ადგილების რაოდენობა", "Enter the number of seats");
      }
      if (format !== "ონლაინ" && !city.trim()) next.city = t("ქალაქი სავალდებულოა", "City is required");
      if (format !== "დასწრებით") {
        const link = meetingAccess.trim();
        if (!link) next.meetingAccess = t("შეხვედრის ლინკი სავალდებულოა", "Meeting link is required");
        else if (!/^https?:\/\//i.test(link)) next.meetingAccess = t("ლინკი https://-ით უნდა იწყებოდეს", "The link must start with https://");
      }
      if (!description.trim()) next.description = t("აღწერა სავალდებულოა", "Description is required");
      if (priceValue > 0 && !payLink) {
        next.paymentLink = t("ფასიანი ტრენინგისთვის რეგისტრაციის ლინკი სავალდებულოა", "Registration link is required for paid trainings");
      }
    }
    setErrors(next);
    setFormError("");
    if (Object.keys(next).length > 0) return;

    const fullDescription = description.trim() || null;
    const body = {
      title: title.trim(),
      type: "ტრენინგი",
      category: categories.join(", ") || null,
      format,
      description: fullDescription,
      shortDescription: fullDescription ? truncateSummary(fullDescription) : null,
      city: city.trim() || null,
      meetingAccess: meetingAccess.trim() || null,
      imageUrl: imageUrl || null,
      points: Number(points) || 0,
      seats: seats.trim() === "" ? null : Number(seats),
      price: priceValue || 0,
      paymentLink: payLink || null,
      startDate: startIso,
      status,
    };

    setSaving(status);
    try {
      if (isEdit && initial) {
        await api.put(`/announcements/${initial.id}`, body);
      } else {
        await api.post("/announcements", body);
      }
      onSaved();
      onClose();
    } catch (e: unknown) {
      const res = (e as { response?: { status?: number; data?: { message?: string; code?: string } } })?.response;
      if (res?.status === 402 || res?.data?.code === "subscription_required") {
        setFormError(t(
          "გამოქვეყნება საჭიროებს MedTer Pro-ს. შეინახე მონახაზად ან გაააქტიურე გამოწერა.",
          "Publishing requires MedTer Pro. Save as draft or activate a subscription."
        ));
      } else {
        setFormError(res?.data?.message || t("შენახვა ვერ მოხერხდა", "Save failed"));
      }
    } finally {
      setSaving(null);
    }
  };

  const err = (key: FieldKey) => errors[key]
    ? <div className="hint" style={{ color: "var(--danger)" }}>{errors[key]}</div>
    : null;

  return (
    <div className="modal" style={{ zIndex: 200 }} onClick={onClose}>
      <div className="box" style={{ maxWidth: 640 }} onClick={(e) => e.stopPropagation()}>
        <div className="mhead">
          <div>
            <h3>
              {isEdit
                ? t("ტექსტის, ბანერის და ინფორმაციის შეცვლა", "Edit text, banner & details")
                : t("ტრენინგის დამატება", "Add training")}
            </h3>
            <p>
              {isEdit
                ? t(
                    "შეცვალე აღწერა, სპეციალობები, თარიღი/დრო (AM/PM) და დეტალები, შემდეგ შეინახე.",
                    "Update description, specialties, date/time (AM/PM) and details, then save."
                  )
                : t("აქვე ივსება და ფიდზე ჩნდება. სხვა გვერდზე არ გადახვალ.", "Fill it in here and it shows on the feed. You stay on this page.")}
            </p>
          </div>
          <button type="button" className="xbtn" onClick={onClose} aria-label={t("დახურვა", "Close")}>×</button>
        </div>

        {Object.keys(errors).length > 0 && (
          <div className="auth-error">{t("შეავსე მონიშნული ველები", "Fill in the marked fields")}</div>
        )}
        {formError && (
          <div className="auth-error">
            {formError}
          </div>
        )}

        <div className="field">
          <label>{t("გარეკანის ფოტო", "Cover photo")}</label>
          <div className="training-photo-pick">
            <div className={`training-photo-preview${imageUrl ? " has-image" : ""}`}>
              {imageUrl ? (
                <img src={imageUrl} alt="" />
              ) : (
                <span>{t("ფოტო არ არის არჩეული", "No photo selected")}</span>
              )}
            </div>
            <div className="training-photo-actions">
              <label className="btn btn-ghost btn-sm" style={{ cursor: photoBusy ? "wait" : "pointer" }}>
                {photoBusy ? "…" : t("ფოტოს არჩევა", "Choose photo")}
                <input
                  type="file"
                  accept="image/*"
                  hidden
                  disabled={photoBusy || !!saving}
                  onChange={(e) => {
                    void onPickPhoto(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </label>
              {imageUrl && (
                <>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={photoBusy || !!saving}
                    onClick={() => setCropSrc(imageUrl)}
                  >
                    {t("ჩარჩოს შეცვლა", "Adjust frame")}
                  </button>
                  <button type="button" className="btn btn-text btn-sm" disabled={photoBusy || !!saving} onClick={() => setImageUrl("")}>
                    {t("ფოტოს წაშლა", "Remove photo")}
                  </button>
                </>
              )}
              <p className="hint" style={{ margin: 0 }}>
                {t("ოფციონალური. 16:9 ჩარჩოში მორგება — გადააადგილე სასურველი ნაწილი.", "Optional. Fit to a 16:9 frame — drag the part you want.")}
              </p>
            </div>
          </div>
        </div>

        <div className="field">
          <label>{t("სათაური", "Title")} <span className="req">*</span></label>
          <input className="control" value={title} onChange={(e) => setTitle(e.target.value)}
            placeholder={t("მაგ: Cardio Update 2026", "e.g. Cardio Update 2026")}
            style={errors.title ? { borderColor: "var(--danger)" } : undefined} />
          {err("title")}
        </div>

        <div className="field">
          <label>{t("სპეციალობები", "Specialties")} <span className="req">*</span></label>
          <SpecialtyMultiSelect
            values={categories}
            onChange={setCategories}
            style={errors.category ? { borderColor: "var(--danger)" } : undefined}
          />
          {err("category")}
        </div>

        <div className="field">
          <label>{t("ფორმატი", "Format")}</label>
          <select className="control" value={format} onChange={(e) => setFormat(e.target.value)}>
            <option value="ონლაინ">{t("ონლაინ", "Online")}</option>
            <option value="დასწრებით">{t("დასწრებით", "In person")}</option>
            <option value="ჰიბრიდული">{t("ჰიბრიდი", "Hybrid")}</option>
          </select>
        </div>

        <div className="field">
          <label>{t("თარიღი და დრო", "Date and time")} <span className="req">*</span></label>
          <div className="time-row">
            <input
              className="control time-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              aria-label={t("თარიღი", "Date")}
              style={errors.startDate ? { borderColor: "var(--danger)" } : undefined}
            />
            <select
              className="control"
              value={hour}
              onChange={(e) => setHour(e.target.value)}
              aria-label={t("საათი", "Hour")}
              style={errors.startDate ? { borderColor: "var(--danger)" } : undefined}
            >
              {HOURS.map((h) => <option key={h} value={h}>{h}</option>)}
            </select>
            <select
              className="control"
              value={minute}
              onChange={(e) => setMinute(e.target.value)}
              aria-label={t("წუთი", "Minute")}
              style={errors.startDate ? { borderColor: "var(--danger)" } : undefined}
            >
              {MINUTES.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
            <select
              className="control"
              value={period}
              onChange={(e) => setPeriod(e.target.value as Period)}
              aria-label="AM/PM"
              style={errors.startDate ? { borderColor: "var(--danger)" } : undefined}
            >
              <option value="AM">AM</option>
              <option value="PM">PM</option>
            </select>
          </div>
          {err("startDate")}
        </div>

        <div className="field-grid">
          <div className="field">
            <label>{t("უპგ ქულა", "CPD points")} <span className="req">*</span></label>
            <input className="control" type="number" min={0} value={points} onChange={(e) => setPoints(e.target.value)}
              placeholder="20" style={errors.points ? { borderColor: "var(--danger)" } : undefined} />
            {err("points")}
          </div>
          <div className="field">
            <label>{t("ადგილების რაოდენობა", "Number of seats")} <span className="req">*</span></label>
            <input className="control" type="number" min={1} step={1} value={seats} onChange={(e) => setSeats(e.target.value)}
              placeholder="30" style={errors.seats ? { borderColor: "var(--danger)" } : undefined} />
            {err("seats")}
          </div>
        </div>

        {format !== "ონლაინ" && (
          <div className="field">
            <label>{t("ქალაქი", "City")} <span className="req">*</span></label>
            <CitySelect
              value={city}
              onChange={setCity}
              style={errors.city ? { borderColor: "var(--danger)" } : undefined}
            />
            {err("city")}
          </div>
        )}

        {format !== "დასწრებით" && (
          <div className="field">
            <label>{t("შეხვედრის ლინკი", "Meeting link")} <span className="req">*</span></label>
            <input className="control" value={meetingAccess} onChange={(e) => setMeetingAccess(e.target.value)}
              placeholder="https://zoom.us/j/…"
              style={errors.meetingAccess ? { borderColor: "var(--danger)" } : undefined} />
            {err("meetingAccess")}
          </div>
        )}

        {format === "დასწრებით" && (
          <div className="field">
            <label>{t("ზუსტი მისამართი", "Exact address")}</label>
            <input className="control" value={meetingAccess} onChange={(e) => setMeetingAccess(e.target.value)}
              placeholder={t("მაგ: თბილისი, რადისონ ბლუ", "e.g. Tbilisi, Radisson Blu")} />
          </div>
        )}

        <div className="field-grid">
          <div className="field">
            <label>{t("ფასი (₾)", "Price (₾)")}</label>
            <input
              className="control"
              type="number"
              min={0}
              step={1}
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="0"
              style={errors.price ? { borderColor: "var(--danger)" } : undefined}
            />
            {err("price")}
            <p className="hint" style={{ margin: "6px 0 0" }}>{t("0 = უფასო", "0 = free")}</p>
          </div>
          <div className="field">
            <label>
              {t("რეგისტრაციის ლინკი", "Registration link")}
              {Number(price) > 0 ? <span className="req"> *</span> : null}
            </label>
            <input
              className="control"
              value={paymentLink}
              onChange={(e) => setPaymentLink(e.target.value)}
              placeholder="https://…"
              style={errors.paymentLink ? { borderColor: "var(--danger)" } : undefined}
            />
            {err("paymentLink")}
            <p className="hint" style={{ margin: "6px 0 0" }}>
              {t("გარე რეგისტრაციის / გადახდის გვერდი — ღილაკი აქ გადაგიყვანს", "External registration / checkout page — the Register button opens it")}
            </p>
          </div>
        </div>

        <div className="field">
          <label>{t("აღწერა", "Description")} <span className="req">*</span></label>
          <textarea
            className="control"
            rows={6}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t(
              "დაწერე სრული აღწერა — პროგრამა, ვისთვის არის, რა შედის…",
              "Write a full description — program, who it’s for, what’s included…"
            )}
            style={errors.description ? { borderColor: "var(--danger)", resize: "vertical" } : { resize: "vertical" }}
          />
          {err("description")}
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "flex-end" }}>
          <button type="button" className="btn btn-text" onClick={onClose} disabled={!!saving}>{t("გაუქმება", "Cancel")}</button>
          <button type="button" className="btn btn-ghost" onClick={() => submit("Draft")} disabled={!!saving || photoBusy || !!cropSrc}>
            {saving === "Draft" ? t("ინახება…", "Saving…") : t("მონახაზი", "Draft")}
          </button>
          <button type="button" className="btn btn-primary" onClick={() => submit("Published")} disabled={!!saving || photoBusy || !!cropSrc}>
            {saving === "Published"
              ? t("ინახება…", "Saving…")
              : isEdit
                ? t("შენახვა", "Save")
                : t("გამოქვეყნება", "Publish")}
          </button>
        </div>
      </div>

      {cropSrc && (
        <CoverCropModal
          src={cropSrc}
          onCancel={() => setCropSrc(null)}
          onConfirm={(cropped) => {
            setImageUrl(cropped);
            setCropSrc(null);
          }}
        />
      )}
    </div>
  );
}
