import { describe, it, expect } from "vitest";
import { parseMonths } from "./freezer-life";

describe("parseMonths", () => {
  it.each([
    ["4", 4],
    [" 3 mois ", 3],
    ["1", 1],
    ["12 mois.", 12],
  ])("accepte %j", (content, months) => {
    expect(parseMonths(content)).toBe(months);
  });

  it.each(["0", "13", "3-4", "2.5", "environ 3 mois", "", null, undefined])("refuse %j", (content) => {
    expect(parseMonths(content)).toBeNull();
  });
});
