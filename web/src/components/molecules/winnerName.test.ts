import { describe, expect, it } from "vitest";
import { winnerName } from "./winnerName";

const ann = { user_id: 7, first_name: "Ann", last_name: "Lee", username: "ann" };

describe("winnerName", () => {
  it("is the full name", () => {
    expect(winnerName(ann)).toBe("Ann Lee");
    expect(winnerName({ ...ann, last_name: "" })).toBe("Ann");
  });

  it("falls back to the @username, then the Telegram ID", () => {
    expect(winnerName({ ...ann, first_name: "", last_name: "" })).toBe("@ann");
    expect(winnerName({ ...ann, first_name: "", last_name: "", username: "" })).toBe("7");
  });
});
