import { describe, expect, it } from "vitest";
import { loadBundledRulepackSpec } from "../src/declarative-frontend/rule-pack";
import { createDiagnostics } from "../src/diagnostics";
import { textToKlattTrackDetailed } from "../src/tts-frontend";
import { normalizeText, numberToWords } from "./g2p-fixture";

describe.each(["qlatt-english", "qlatt-beauty"])("%s source readings", (frontendId) => {
  const spec = loadBundledRulepackSpec(frontendId);
  it.each([
    ["I said no.", "i said no ."],
    ["Yes and no. Then he left.", "yes and no . then he left ."],
    ["Meet me on Main St. today.", "meet me on main street today ."],
    ["He lives at 12 Elm Dr. now.", "he lives at twelve elm drive now ."],
    ["No. 5", "number five"],
    ["St. John", "saint john"],
    ["Dr. Smith", "doctor smith"],
    ["Jones Inc.", "jones incorporated ."],
    ["I live on Main St. Then turn.", "i live on main street . then turn ."],
    ["Ask Dr. Jones.", "ask doctor jones ."],
    [
      "She works at Jones Inc. Then she leaves.",
      "she works at jones incorporated . then she leaves .",
    ],
    ["10,000 people", "ten thousand people"],
    ["1,000,000 people", "one million people"],
    ["I have 1, 2, 3", "i have one , two , three"],
    ["5%", "five percent"],
    ["-5 degrees", "minus five degrees"],
    ["−5", "minus five"],
    ["-$5", "minus five dollars"],
    ["A & B", "a and b"],
    ["20°C", "twenty degrees c"],
    ["a@b + c", "a at b plus c"],
    ["£5", "five pounds"],
    ["€10.50", "ten euros and fifty cents"],
    ["¥12", "twelve yen"],
    ["1/2 cup", "one half cup"],
    ["3/4 of 1/3", "three fourths of one third"],
    ["13/2/2020", "thirteen two two thousand twenty"],
    ["2020-00-01", "two thousand twenty zero one"],
    ["café naïve résumé", "cafe naive resume"],
    ["Łódź ø đ ß æ œ", "lodz o d ss ae oe"],
  ])("reads %s", (text, expected) => {
    expect(normalizeText(text, spec)).toBe(expected);
  });

  it("keeps a curly apostrophe without reporting a lost character", () => {
    const diagnostics = createDiagnostics();
    textToKlattTrackDetailed("I can’t.", undefined, undefined, { frontendId, diagnostics });
    expect(normalizeText("I can’t.", spec)).toBe("i can't .");
    expect(
      diagnostics
        .getEntries()
        .filter((entry) => entry.code === "NORMALIZATION_UNSUPPORTED_CHARACTER"),
    ).toEqual([]);
  });

  it("names the loss when the entire input is unsupported", () => {
    const diagnostics = createDiagnostics();
    textToKlattTrackDetailed("привет", undefined, undefined, { frontendId, diagnostics });
    const warnings = diagnostics
      .getEntries()
      .filter((entry) => entry.code === "NORMALIZATION_UNSUPPORTED_CHARACTER");
    expect(warnings).toHaveLength(6);
    for (const [index, character] of [..."привет"].entries()) {
      expect(warnings[index].message).toContain(character);
    }
  });

  it("reports each unsupported character at its original UTF-16 offset", () => {
    const diagnostics = createDiagnostics();
    textToKlattTrackDetailed("ß5 привет🧩☃", undefined, undefined, { frontendId, diagnostics });
    const losses = diagnostics
      .getEntries()
      .filter((entry) => entry.code === "NORMALIZATION_UNSUPPORTED_CHARACTER");
    expect(losses.map((entry) => entry.data)).toEqual(
      [..."привет🧩☃"].map((character, index) => ({
        character,
        offset: [3, 4, 5, 6, 7, 8, 9, 11][index],
      })),
    );
    for (const entry of losses) expect(entry.level).toBe("warn");
  });
});

describe("numberToWords", () => {
  it("converts 0", () => {
    expect(numberToWords(0)).toBe("zero");
  });

  it("converts single digits", () => {
    expect(numberToWords(1)).toBe("one");
    expect(numberToWords(5)).toBe("five");
    expect(numberToWords(9)).toBe("nine");
  });

  it("converts teens", () => {
    expect(numberToWords(10)).toBe("ten");
    expect(numberToWords(11)).toBe("eleven");
    expect(numberToWords(15)).toBe("fifteen");
    expect(numberToWords(19)).toBe("nineteen");
  });

  it("converts tens", () => {
    expect(numberToWords(20)).toBe("twenty");
    expect(numberToWords(42)).toBe("forty two");
    expect(numberToWords(99)).toBe("ninety nine");
  });

  it("converts hundreds", () => {
    expect(numberToWords(100)).toBe("one hundred");
    expect(numberToWords(142)).toBe("one hundred forty two");
    expect(numberToWords(999)).toBe("nine hundred ninety nine");
  });

  it("converts thousands", () => {
    expect(numberToWords(1000)).toBe("one thousand");
    expect(numberToWords(1234)).toBe("one thousand two hundred thirty four");
    expect(numberToWords(10000)).toBe("ten thousand");
    expect(numberToWords(99999)).toBe("ninety nine thousand nine hundred ninety nine");
  });

  it("converts millions", () => {
    expect(numberToWords(1000000)).toBe("one million");
    expect(numberToWords(1234567)).toBe(
      "one million two hundred thirty four thousand five hundred sixty seven",
    );
  });

  it("converts hundreds of millions", () => {
    expect(numberToWords(100000000)).toBe("one hundred million");
    expect(numberToWords(999999999)).toBe(
      "nine hundred ninety nine million nine hundred ninety nine thousand nine hundred ninety nine",
    );
  });
});

describe("normalizeText", () => {
  describe("numbers", () => {
    it("converts numbers in context", () => {
      expect(normalizeText("I have 142 cats")).toBe("i have one hundred forty two cats");
    });

    it("converts thousands", () => {
      expect(normalizeText("there are 1000 people")).toBe("there are one thousand people");
    });

    it("converts large numbers", () => {
      expect(normalizeText("I counted 1234")).toBe(
        "i counted one thousand two hundred thirty four",
      );
    });

    it("converts one million", () => {
      expect(normalizeText("a million is 1000000")).toBe("a million is one million");
    });

    it("converts two-digit numbers", () => {
      expect(normalizeText("room 42")).toBe("room forty two");
    });

    it("converts zero", () => {
      expect(normalizeText("0 degrees")).toBe("zero degrees");
    });

    it("converts decimal numbers", () => {
      expect(normalizeText("pi is 3.14")).toBe("pi is three point one four");
      expect(normalizeText("value 1,234.56")).toBe(
        "value one thousand two hundred thirty four point five six",
      );
    });
  });

  describe("currency", () => {
    it("converts whole-dollar amounts", () => {
      expect(normalizeText("$1")).toBe("one dollar");
      expect(normalizeText("$12")).toBe("twelve dollars");
    });

    it("converts dollars and cents", () => {
      expect(normalizeText("$1.01")).toBe("one dollar and one cent");
      expect(normalizeText("$2.50")).toBe("two dollars and fifty cents");
    });

    it("converts cents-only amounts when dollars are zero", () => {
      expect(normalizeText("$0.99")).toBe("ninety nine cents");
      expect(normalizeText("$0.01")).toBe("one cent");
    });

    it("converts comma-grouped dollar amounts", () => {
      expect(normalizeText("$1,234.56")).toBe(
        "one thousand two hundred thirty four dollars and fifty six cents",
      );
    });
  });

  describe("time and date", () => {
    it("converts times with explicit meridiem", () => {
      expect(normalizeText("meet at 3:05 pm")).toBe("meet at three oh five p m");
      expect(normalizeText("alarm at 9:00am")).toBe("alarm at nine o'clock a m");
    });

    it("converts 24-hour times to inferred 12-hour speech", () => {
      expect(normalizeText("depart 14:30")).toBe("depart two thirty p m");
      expect(normalizeText("start 00:15")).toBe("start twelve fifteen a m");
    });

    it("converts slash dates", () => {
      expect(normalizeText("on 12/25/2024")).toBe(
        "on december twenty fifth two thousand twenty four",
      );
    });

    it("converts iso dates", () => {
      expect(normalizeText("deadline 2026-02-27")).toBe(
        "deadline february twenty seventh two thousand twenty six",
      );
    });
  });

  describe("ordinals", () => {
    it("converts 1st", () => {
      expect(normalizeText("the 1st time")).toBe("the first time");
    });

    it("converts 2nd", () => {
      expect(normalizeText("the 2nd place")).toBe("the second place");
    });

    it("converts 3rd", () => {
      expect(normalizeText("the 3rd attempt")).toBe("the third attempt");
    });

    it("converts 4th", () => {
      expect(normalizeText("the 4th wall")).toBe("the fourth wall");
    });

    it("converts 21st", () => {
      expect(normalizeText("the 21st century")).toBe("the twenty first century");
    });
  });

  describe("abbreviations", () => {
    it("expands Dr.", () => {
      expect(normalizeText("Dr. Smith")).toBe("doctor smith");
    });

    it("expands Mr.", () => {
      expect(normalizeText("Mr. Jones")).toBe("mister jones");
    });

    it("expands Mrs.", () => {
      expect(normalizeText("Mrs. Brown")).toBe("missus brown");
    });

    it("expands St.", () => {
      expect(normalizeText("St. Louis")).toBe("saint louis");
    });

    it("expands Ave.", () => {
      expect(normalizeText("5th Ave.")).toBe("fifth avenue .");
    });

    it("expands dotted initialisms", () => {
      expect(normalizeText("U.S. policy")).toBe("u s policy");
      expect(normalizeText("U.S.A. today")).toBe("u s a today");
      expect(normalizeText("C.D.S briefing")).toBe("c d s briefing");
    });
  });

  describe("edge cases", () => {
    it("handles empty string", () => {
      expect(normalizeText("")).toBe("");
    });

    it("handles plain text", () => {
      expect(normalizeText("hello world")).toBe("hello world");
    });

    it("handles punctuation-only input", () => {
      expect(normalizeText("...")).toBe(". . .");
    });

    it("lowercases text", () => {
      expect(normalizeText("HELLO")).toBe("hello");
    });

    it("preserves apostrophes in contractions", () => {
      expect(normalizeText("it's fine")).toBe("it's fine");
    });
  });

  describe("punctuation handling", () => {
    it("preserves commas and exclamation marks as separate tokens", () => {
      expect(normalizeText("Hello, world!")).toBe("hello , world !");
    });

    it("preserves periods as separate tokens", () => {
      expect(normalizeText("end. start")).toBe("end . start");
    });

    it("preserves question marks as separate tokens", () => {
      expect(normalizeText("really?")).toBe("really ?");
    });

    it("preserves semicolons and colons as separate tokens", () => {
      expect(normalizeText("stop; go")).toBe("stop ; go");
      expect(normalizeText("note: important")).toBe("note : important");
    });

    it("strips non-pause punctuation (quotes, parens, brackets)", () => {
      expect(normalizeText("(hello)")).toBe("hello");
      expect(normalizeText('"hello"')).toBe("hello");
      expect(normalizeText("[test]")).toBe("test");
    });

    it("preserves apostrophes in contractions", () => {
      expect(normalizeText("it's fine")).toBe("it's fine");
      expect(normalizeText("don't stop")).toBe("don't stop");
    });

    it("preserves trailing apostrophes for colloquial elision spellings", () => {
      expect(normalizeText("comin' home")).toBe("comin' home");
      expect(normalizeText("ol' friend")).toBe("ol' friend");
    });

    it("preserves multiple internal apostrophes in one token", () => {
      expect(normalizeText("rock'n'roll forever")).toBe("rock'n'roll forever");
    });
  });
});
