import { describe, expect, it } from "vitest";
import { diagnosticLogPath, logDiagnostic } from "./log.js";

describe("logDiagnostic", () => {
	it("never throws, whatever it is handed", () => {
		expect(() => logDiagnostic("test-scope", "plain message")).not.toThrow();
		expect(() => logDiagnostic("test-scope", "with error", new Error("boom"))).not.toThrow();
		expect(() => logDiagnostic("test-scope", "with string", "detail")).not.toThrow();
		expect(() => logDiagnostic("test-scope", "with object", { a: 1 })).not.toThrow();
		const cyclic: Record<string, unknown> = {};
		cyclic.self = cyclic;
		expect(() => logDiagnostic("test-scope", "with cycle", cyclic)).not.toThrow();
		expect(() => logDiagnostic("test-scope", "with null", null)).not.toThrow();
	});

	it("derives a safe file name from the scope", () => {
		const path = diagnosticLogPath("../../../etc/passwd");
		expect(path.endsWith(".log")).toBe(true);
		expect(path.includes("etc")).toBe(true);
		expect(path.includes("/../")).toBe(false);
		expect(path.includes("..")).toBe(false);
	});

	it("keeps ordinary scopes readable", () => {
		expect(diagnosticLogPath("edb-token-tracker").endsWith("/logs/edb-token-tracker.log")).toBe(true);
	});
});
