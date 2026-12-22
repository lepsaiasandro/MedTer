/** Canonical in-app path for a training post. */
export function postPath(id: number): string {
  return `/announcements/${id}`;
}

/** Absolute URL so a copied or shared post opens that post, not the homepage. */
export function postShareUrl(id: number): string {
  return `${window.location.origin}${postPath(id)}`;
}

export function parsePostId(value: string | null | undefined): number | null {
  if (!value || !/^\d+$/.test(value)) return null;
  const id = Number(value);
  return id > 0 ? id : null;
}
