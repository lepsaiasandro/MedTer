import { Link } from "react-router-dom";
import { usePrefs } from "../i18n";
import ShareMenu from "./ShareMenu";
import ExpandableText from "./ExpandableText";
import { copyPostLink, usePostTranslation } from "./PostTranslate";
import { Calendar, Pin, Check, Cap, Chat, Bookmark, Video, Heart, ExternalLink } from "./icons";
import { CHAT_ENABLED } from "../features";
import PostMenu from "./PostMenu";
import { pickCardBanner } from "../lib/cardBanners";
import { postShareUrl } from "../lib/postLink";
import { SpecChips, splitCategories } from "./CatalogSelect";

export interface EventDetailData {
  id: number;
  title: string;
  category?: string;
  format?: string;
  shortDescription?: string;
  description?: string;
  city?: string;
  meetingAccess?: string;
  paymentLink?: string;
  duration?: string;
  language?: string;
  points: number;
  price: number;
  seats?: number;
  imageUrl?: string;
  startDate?: string;
  registrationDeadline?: string;
  centerUserId?: string;
  centerName: string;
  interestedCount: number;
  isInterested: boolean;
  isFavorite: boolean;
  hasGroupChat?: boolean;
  createdAt?: string;
  likeCount?: number;
  isLiked?: boolean;
}

type Props = {
  a: EventDetailData;
  isDoctor: boolean;
  mineTab: boolean;
  busyId: number | null;
  whenFull: string;
  placeLabel: string;
  dateParts: { day: number; month: string; weekday?: string; year?: number } | null;
  fmtDate: (iso?: string) => string;
  meetingAccess: React.ReactNode;
  onClose: () => void;
  onStop: (e: React.MouseEvent | React.KeyboardEvent) => void;
  onLike: () => void;
  onGoing: () => void;
  onChat: () => void;
  /** Owner center can edit / delete / manage from the detail view. */
  isOwner?: boolean;
  deleteBusy?: boolean;
  onEdit?: () => void;
  onDelete?: () => void;
  onManage?: () => void;
};

export default function EventDetailModal({
  a, isDoctor, mineTab, busyId, whenFull, placeLabel, dateParts, fmtDate,
  meetingAccess, onClose, onStop, onLike, onGoing, onChat,
  isOwner, deleteBusy, onEdit, onDelete, onManage,
}: Props) {
  const { t } = usePrefs();
  const cover = pickCardBanner(a.id, a.imageUrl);
  const hostInitial = (a.centerName || "?").charAt(0).toUpperCase();
  const online = a.format === "ონლაინ";
  const about = (a.description || a.shortDescription || "").trim();
  const translated = usePostTranslation(a.title, about);
  const registrationLink = (a.paymentLink || "").trim();

  return (
    <div className="modal fb-event-modal" onClick={onClose}>
      <div className="box fb-event-page" onClick={onStop}>
        <div className="fb-event-page-top">
          <div className="social-post-more-wrap" style={{ marginLeft: 0 }}>
            <PostMenu
              className="social-post-more fb-event-page-more"
              deleteBusy={deleteBusy}
              translateBusy={translated.translateBusy}
              showOriginal={translated.showTranslated}
              onTranslate={translated.canTranslate ? translated.toggleTranslate : undefined}
              onCopyLink={() => void copyPostLink(a.title, a.id)}
              onEdit={isOwner ? onEdit : undefined}
              onManage={isOwner ? onManage : undefined}
              onDelete={isOwner ? onDelete : undefined}
            />
          </div>
          <button type="button" className="fb-event-page-close" aria-label={t("დახურვა", "Close")} onClick={onClose}>
            ×
          </button>
        </div>

        <div className="fb-event-page-cover">
          <img src={cover} alt="" />
          <div className="fb-event-datechip">
            {dateParts ? (
              <>
                <span className="fb-event-month">{dateParts.month}</span>
                <span className="fb-event-day">{dateParts.day}</span>
              </>
            ) : (
              <>
                <span className="fb-event-month">—</span>
                <span className="fb-event-day"><Calendar size={16} /></span>
              </>
            )}
          </div>
        </div>

        <div className="fb-event-page-main">
          <div className="fb-event-page-when">{whenFull}</div>
          <h2 className="fb-event-page-title">{translated.title}</h2>
          <div className="fb-event-page-privacy">
            {t("ტრენინგი", "Training")}
            <span className="fb-event-dot">·</span>
            {t("ორგანიზატორი", "Hosted by")}{" "}
            {a.centerUserId ? (
              <Link to={`/centers/${a.centerUserId}`} onClick={onClose}>{a.centerName}</Link>
            ) : (
              <strong>{a.centerName}</strong>
            )}
          </div>

          <div className="fb-event-page-guests">
            <div className="fb-event-guest-counts">
              <b className="social-like-count"><Heart size={14} filled /> {a.likeCount ?? 0} {t("ლაიქი", "likes")}</b>
            </div>
          </div>

          <div className="fb-event-actions fb-event-page-rsvp">
            {!isOwner && isDoctor && (
              <button
                type="button"
                className={`fb-rsvp fb-rsvp-primary${a.isInterested ? " active going" : ""}`}
                disabled={busyId === a.id}
                aria-label={a.isInterested ? t("დარეგისტრირებული", "Registered") : t("რეგისტრაცია", "Register")}
                title={a.isInterested ? t("დარეგისტრირებული", "Registered") : t("რეგისტრაცია", "Register")}
                onClick={onGoing}
              >
                {registrationLink ? <ExternalLink size={16} /> : <Check size={16} />}
                <span className="fb-rsvp-label">{t("რეგისტრაცია", "Register")}</span>
              </button>
            )}
            <button
              type="button"
              className={`fb-rsvp${a.isLiked ? " active like" : ""}`}
              aria-label={a.isLiked ? t("მოგწონს", "Liked") : t("ლაიქი", "Like")}
              title={a.isLiked ? t("მოგწონს", "Liked") : t("ლაიქი", "Like")}
              onClick={onLike}
            >
              <Heart size={16} filled={a.isLiked} />
              <span className="fb-rsvp-label">{a.isLiked ? t("მოგწონს", "Liked") : t("ლაიქი", "Like")}</span>
            </button>
            {CHAT_ENABLED && mineTab && a.hasGroupChat && (
              <button type="button" className="fb-rsvp" aria-label={t("ჩატი", "Chat")} title={t("ჩატი", "Chat")} onClick={onChat}>
                <Chat size={16} /> <span className="fb-rsvp-label">{t("ჩატი", "Chat")}</span>
              </button>
            )}
            <ShareMenu title={a.title} url={postShareUrl(a.id)} className="fb-rsvp" label={t("გაზიარება", "Share")} />
          </div>

          <div className="fb-event-page-grid">
            <section className="fb-event-panel">
              <h3>{t("დეტალები", "Details")}</h3>
              <ul className="fb-event-detail-list">
                <li>
                  <Calendar size={18} />
                  <div>
                    <b>{whenFull}</b>
                    {a.duration && <span>{a.duration}</span>}
                  </div>
                </li>
                <li>
                  {online ? <Video size={18} /> : <Pin size={18} />}
                  <div>
                    <b>{placeLabel}</b>
                    <span>
                      {online
                        ? t("ონლაინ ტრენინგი", "Online training")
                        : t("დასწრებით", "In person")}
                    </span>
                  </div>
                </li>
                {a.price > 0 ? (
                  <li>
                    <Cap size={18} />
                    <div>
                      <b>{a.price} ₾</b>
                      <span>{t("ბილეთი / რეგისტრაცია", "Ticket / registration")}</span>
                      {registrationLink && (
                        <a
                          className="fb-event-reg-link"
                          href={registrationLink}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <ExternalLink size={14} />
                          {t("რეგისტრაციის ლინკი", "Registration link")}
                        </a>
                      )}
                    </div>
                  </li>
                ) : (
                  <li>
                    <Cap size={18} />
                    <div>
                      <b>{t("უფასო", "Free")}</b>
                      <span>{t("რეგისტრაცია საჭიროა", "Registration required")}</span>
                      {registrationLink && (
                        <a
                          className="fb-event-reg-link"
                          href={registrationLink}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <ExternalLink size={14} />
                          {t("რეგისტრაციის ლინკი", "Registration link")}
                        </a>
                      )}
                    </div>
                  </li>
                )}
                {a.points > 0 && (
                  <li>
                    <Check size={18} />
                    <div>
                      <b>{a.points} {t("უპგ ქულა", "CPD points")}</b>
                      <span>{t("ტრენინგის შემდეგ", "After training")}</span>
                    </div>
                  </li>
                )}
                {typeof a.seats === "number" && a.seats > 0 && (
                  <li>
                    <Cap size={18} />
                    <div>
                      <b>{a.seats}</b>
                      <span>{t("ადგილების რაოდენობა", "Available seats")}</span>
                    </div>
                  </li>
                )}
                {a.language && (
                  <li>
                    <Calendar size={18} />
                    <div>
                      <b>{a.language}</b>
                      <span>{t("ენა", "Language")}</span>
                    </div>
                  </li>
                )}
                {a.createdAt && (
                  <li>
                    <Calendar size={18} />
                    <div>
                      <b>{fmtDate(a.createdAt)}</b>
                      <span>{t("გამოქვეყნების თარიღი", "Published")}</span>
                    </div>
                  </li>
                )}
                {a.registrationDeadline && (
                  <li>
                    <Calendar size={18} />
                    <div>
                      <b>{fmtDate(a.registrationDeadline)}</b>
                      <span>{t("რეგისტრაციის ვადა", "Registration deadline")}</span>
                    </div>
                  </li>
                )}
                {!!splitCategories(a.category).length && (
                  <li>
                    <Bookmark size={18} />
                    <div>
                      <SpecChips specs={splitCategories(a.category)} max={4} />
                      <span>{t("სპეციალობები", "Specialties")}</span>
                    </div>
                  </li>
                )}
              </ul>
              {meetingAccess}
            </section>

            <section className="fb-event-panel">
              <h3>{t("შესახებ", "About")}</h3>
              {about ? (
                <ExpandableText text={translated.body} className="fb-event-about social-copy" lines={6} />
              ) : (
                <p className="fb-event-about muted">{t("აღწერა ჯერ არ არის დამატებული.", "No description added yet.")}</p>
              )}
              {translated.note}

              <h3 className="fb-event-host-title">{t("ორგანიზატორი", "Host")}</h3>
              <div className="fb-event-host-card">
                <span className="fb-event-host-av">{hostInitial}</span>
                <div>
                  {a.centerUserId ? (
                    <Link to={`/centers/${a.centerUserId}`} onClick={onClose}>{a.centerName}</Link>
                  ) : (
                    <b>{a.centerName}</b>
                  )}
                  <span>{t("ტრენინგ ცენტრი", "Training center")}</span>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
