import { describe, expect, it } from "vitest";
import { oneLine, sanitizeTerminalText, stripAnsi, truncateWithEllipsis } from "./text.js";

describe("stripAnsi", () => {
	it("removes SGR colour codes so text can be measured", () => {
		expect(stripAnsi("\x1b[31mred\x1b[0m")).toBe("red");
		expect(stripAnsi("\x1b[38;2;80;220;100mbright\x1b[39m")).toBe("bright");
	});

	it("leaves non-SGR content untouched", () => {
		// Narrow on purpose: callers use this for column maths, not for safety.
		expect(stripAnsi("plain")).toBe("plain");
		expect(stripAnsi("\x1b]52;c;x\x07after")).toBe("\x1b]52;c;x\x07after");
	});
});

describe("sanitizeTerminalText", () => {
	it("strips OSC sequences", () => {
		expect(sanitizeTerminalText("a\x1b]52;c;cGF5bG9hZA==\x07b")).toBe("ab");
	});

	it("strips CSI sequences", () => {
		expect(sanitizeTerminalText("a\x1b[2Kb\x1b[1;31mc")).toBe("abc");
	});

	it("strips DCS and lone escapes", () => {
		expect(sanitizeTerminalText("a\x1bP1;2;3qb\x1b\\c")).toBe("ac");
	});

	it("strips remaining control characters", () => {
		expect(sanitizeTerminalText("a\x00\x07\x08b\x7fc")).toBe("abc");
	});

	it("keeps tabs and newlines", () => {
		expect(sanitizeTerminalText("a\tb\nc")).toBe("a\tb\nc");
	});

	it("normalises carriage returns", () => {
		expect(sanitizeTerminalText("a\r\nb\rc")).toBe("a\nb\nc");
	});

	it("handles empty input", () => {
		expect(sanitizeTerminalText("")).toBe("");
	});
});

describe("oneLine", () => {
	it("collapses whitespace and trims", () => {
		expect(oneLine("  a \n\t b  ")).toBe("a b");
	});

	it("stringifies unknown values safely", () => {
		expect(oneLine(undefined)).toBe("");
		expect(oneLine(42)).toBe("42");
	});
});

describe("truncateWithEllipsis", () => {
	it("returns short text unchanged", () => {
		expect(truncateWithEllipsis("abc", 10)).toBe("abc");
	});

	it("truncates to the budget including the ellipsis", () => {
		const result = truncateWithEllipsis("abcdefghij", 5);
		expect(result).toBe("abcd…");
		expect(result.length).toBe(5);
	});

	it("returns empty for a non-positive budget", () => {
		expect(truncateWithEllipsis("abc", 0)).toBe("");
	});
});
