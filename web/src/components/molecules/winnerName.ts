// WinnerName is what a winner card needs to show a winner.
export interface WinnerName {
  user_id: number;
  first_name: string;
  last_name: string;
  username: string;
  photo: string;
}

// winnerName is the winner's full name, else their @username, else their Telegram ID.
export function winnerName(w: Omit<WinnerName, "photo">): string {
  const full = [w.first_name, w.last_name].filter((part) => part !== "").join(" ");
  if (full !== "") {
    return full;
  }
  return w.username !== "" ? `@${w.username}` : String(w.user_id);
}
