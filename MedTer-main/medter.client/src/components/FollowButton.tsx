import { useState } from "react";
import api from "../api";
import { useAuth } from "../auth";
import { usePrefs } from "../i18n";
import { Check, UserPlus } from "./icons";

export default function FollowButton({
  userId,
  following,
  onChange,
  size = "md",
}: {
  userId: string;
  following: boolean;
  onChange?: (next: { isFollowing: boolean; followersCount: number; followingCount: number }) => void;
  size?: "sm" | "md";
}) {
  const { user } = useAuth();
  const { t } = usePrefs();
  const [busy, setBusy] = useState(false);
  const isSelf = user?.userId === userId;
  const canFollow = Boolean(user && user.role !== "Admin" && !isSelf);

  if (isSelf || user?.role === "Admin") return null;

  const askLogin = () => window.dispatchEvent(new Event("medter:open-login"));

  const toggle = async () => {
    if (!user) {
      askLogin();
      return;
    }
    if (!canFollow || busy) return;
    setBusy(true);
    try {
      const { data } = following
        ? await api.delete<{ isFollowing: boolean; followersCount: number; followingCount: number }>(`/profiles/${userId}/follow`)
        : await api.post<{ isFollowing: boolean; followersCount: number; followingCount: number }>(`/profiles/${userId}/follow`);
      onChange?.(data);
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      className={`btn ${following ? "btn-ghost" : "btn-primary"} ${size === "sm" ? "btn-sm" : ""} follow-btn${following ? " is-on" : ""}`}
      disabled={busy}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        void toggle();
      }}
    >
      {following ? <Check size={15} /> : <UserPlus size={15} />}
      {following ? "following" : t("დაფოლოვება", "Follow")}
    </button>
  );
}
