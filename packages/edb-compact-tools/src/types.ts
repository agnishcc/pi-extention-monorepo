export type CompactTheme = {
	fg: (color: any, text: string) => string;
	bg?: (color: any, text: string) => string;
	bold: (text: string) => string;
};

export type ToolBlockKind = "call" | "result" | "full";
