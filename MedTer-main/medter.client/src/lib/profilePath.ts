export function publicProfilePath(userId: string, role?: string) {
  return role === "TrainingCenter" ? `/centers/${userId}` : `/profiles/${userId}`;
}
