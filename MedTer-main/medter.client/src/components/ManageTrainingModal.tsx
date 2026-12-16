import { useEffect, useRef, useState } from "react";
import api from "../api";
import { usePrefs } from "../i18n";
import { Cap, Check, Edit, Trash, Users, X } from "./icons";

interface InterestedDoctor {
  userId: string;
  displayName: string;
  specialty?: string | null;
  city?: string | null;
  email: string;
  interestedAt: string;
  hasCertificate: boolean;
}

interface TrainingSummary {
  id: number;
  title: string;
  status: string;
  interestedCount: number;
  points: number;
  startDate?: string | null;
}

type Props = {
  training: TrainingSummary;
  onClose: () => void;
  onChanged: () => void;
  /** Opens the edit form for this training. */
  onEdit?: () => void;
};

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("read failed"));
    reader.readAsDataURL(file);
  });
}

export default function ManageTrainingModal({ training, onClose, onChanged, onEdit }: Props) {
  const { t, lang } = usePrefs();
  const [doctors, setDoctors] = useState<InterestedDoctor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notifyOpen, setNotifyOpen] = useState(false);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [notifyBusy, setNotifyBusy] = useState(false);
  const [note, setNote] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const [certTarget, setCertTarget] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get<InterestedDoctor[]>(`/announcements/${training.id}/interested`);
      setDoctors(data);
    } catch {
      setError(t("მონაწილეები ვერ ჩაიტვირთა", "Could not load participants"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [training.id]);

  const issueCertificate = async (doctorUserId: string, file?: File | null) => {
    setBusyId(doctorUserId);
    setError("");
    try {
      let fileUrl: string | null = null;
      let fileName: string | null = null;
      if (file) {
        if (file.size > 1_800_000) {
          setError(t("ფაილი ძალიან დიდია (მაქს ~1.8MB)", "File is too large (max ~1.8MB)"));
          return;
        }
        fileUrl = await readFileAsDataUrl(file);
        fileName = file.name;
      }
      await api.post(`/announcements/${training.id}/certificate`, {
        doctorUserId,
        fileUrl,
        fileName,
      });
      setNote(t("სერტიფიკატი გაიცა", "Certificate issued"));
      await load();
      onChanged();
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setError(msg || t("სერტიფიკატის გაცემა ვერ მოხერხდა", "Could not issue certificate"));
    } finally {
      setBusyId(null);
      setCertTarget(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const sendNotify = async () => {
    if (!subject.trim() || !message.trim()) {
      setError(t("შეავსე სათაური და ტექსტი", "Fill in subject and message"));
      return;
    }
    setNotifyBusy(true);
    setError("");
    try {
      const { data } = await api.post<{ sent: number }>(`/announcements/${training.id}/notify`, {
        subject: subject.trim(),
        message: message.trim(),
      });
      setNote(t(`გაიგზავნა ${data.sent} მონაწილესთან`, `Sent to ${data.sent} participants`));
      setNotifyOpen(false);
      setSubject("");
      setMessage("");
    } catch {
      setError(t("შეტყობინება ვერ გაიგზავნა", "Could not send notification"));
    } finally {
      setNotifyBusy(false);
    }
  };

  const removeTraining = async () => {
    if (!confirm(t("წაიშალოს ეს ტრენინგი?", "Delete this training?"))) return;
    setBusyId("delete");
    try {
      await api.delete(`/announcements/${training.id}`);
      onChanged();
      onClose();
    } catch {
      setError(t("წაშლა ვერ მოხერხდა", "Delete failed"));
      setBusyId(null);
    }
  };

  const fmt = (iso: string) => {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    return d.toLocaleDateString(lang === "en" ? "en-GB" : "ka-GE");
  };

  return (
    <div className="modal" style={{ zIndex: 220 }} onClick={onClose}>
      <div className="box" style={{ maxWidth: 640 }} onClick={(e) => e.stopPropagation()}>
        <div className="mhead">
          <div>
            <h3>{t("ტრენინგის მართვა", "Manage training")}</h3>
            <p>{training.title}</p>
          </div>
          <button type="button" className="xbtn" onClick={onClose} aria-label={t("დახურვა", "Close")}>×</button>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
          <span className="plans-kicker" style={{ background: "var(--surface-2)" }}>
            {training.status} · {training.interestedCount} {t("რეგისტრირებული", "registered")}
          </span>
          {training.points > 0 && (
            <span className="plans-kicker">{training.points} {t("უპგ", "CPD")}</span>
          )}
        </div>

        {note && <div className="plans-note" style={{ marginBottom: 12 }}>{note}</div>}
        {error && <div className="auth-error" style={{ marginBottom: 12 }}>{error}</div>}

        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
          {onEdit && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={onEdit}>
              <Edit size={14} /> {t("რედაქტირება", "Edit")}
            </button>
          )}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setNotifyOpen((o) => !o)} disabled={doctors.length === 0}>
            {t("შეტყობინება მონაწილეებს", "Notify participants")}
          </button>
          <button type="button" className="btn btn-ghost btn-sm" style={{ color: "var(--danger)" }} disabled={busyId === "delete"} onClick={() => void removeTraining()}>
            <Trash size={14} /> {busyId === "delete" ? "…" : t("წაშლა", "Delete")}
          </button>
        </div>

        {notifyOpen && (
          <div style={{ marginBottom: 16, padding: 12, borderRadius: 12, border: "1px solid var(--border)", background: "var(--surface-2)" }}>
            <div className="field">
              <label>{t("სათაური", "Subject")}</label>
              <input className="control" value={subject} onChange={(e) => setSubject(e.target.value)} />
            </div>
            <div className="field">
              <label>{t("ტექსტი", "Message")}</label>
              <textarea className="control" rows={3} value={message} onChange={(e) => setMessage(e.target.value)} />
            </div>
            <button type="button" className="btn btn-primary btn-sm" disabled={notifyBusy} onClick={() => void sendNotify()}>
              {notifyBusy ? "…" : t("გაგზავნა", "Send")}
            </button>
          </div>
        )}

        <h4 style={{ margin: "0 0 10px", display: "flex", alignItems: "center", gap: 8 }}>
          <Users size={16} /> {t("მონაწილეები", "Participants")}
        </h4>

        {loading ? (
          <p style={{ color: "var(--muted)" }}>…</p>
        ) : doctors.length === 0 ? (
          <p style={{ color: "var(--muted)" }}>
            {t("ჯერ არავინ არის რეგისტრირებული.", "No one has registered yet.")}
          </p>
        ) : (
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 10 }}>
            {doctors.map((d) => (
              <li
                key={d.userId}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                  padding: "10px 12px",
                  borderRadius: 12,
                  border: "1px solid var(--border)",
                  background: "var(--surface)",
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <strong style={{ display: "block" }}>{d.displayName}</strong>
                  <span style={{ fontSize: 12.5, color: "var(--muted)" }}>
                    {[d.specialty, d.city, fmt(d.interestedAt)].filter(Boolean).join(" · ")}
                  </span>
                  <span style={{ display: "block", fontSize: 12, color: "var(--soft)" }}>{d.email}</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flex: "none" }}>
                  {d.hasCertificate ? (
                    <span style={{ color: "var(--teal)", fontSize: 12.5, fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 4 }}>
                      <Check size={14} /> {t("სერტიფიკატი", "Certificate")}
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={busyId === d.userId}
                      onClick={() => {
                        setCertTarget(d.userId);
                        fileRef.current?.click();
                      }}
                    >
                      <Cap size={14} /> {busyId === d.userId ? "…" : t("სერტიფიკატი", "Certificate")}
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}

        <input
          ref={fileRef}
          type="file"
          accept=".pdf,image/*"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0] ?? null;
            if (certTarget) void issueCertificate(certTarget, file);
          }}
        />

        <p style={{ marginTop: 14, fontSize: 12.5, color: "var(--muted)" }}>
          {t(
            "სერტიფიკატის გაცემისას შეგიძლია ატვირთო PDF ან გამოსცე ფაილის გარეშე.",
            "When issuing a certificate you can upload a PDF or issue without a file."
          )}{" "}
          {certTarget && (
            <button type="button" className="btn btn-text btn-sm" onClick={() => void issueCertificate(certTarget, null)}>
              {t("ფაილის გარეშე", "Without file")}
            </button>
          )}
        </p>

        <div style={{ marginTop: 8, textAlign: "right" }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={14} /> {t("დახურვა", "Close")}
          </button>
        </div>
      </div>
    </div>
  );
}
