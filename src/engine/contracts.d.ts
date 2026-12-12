/** Shared contracts for the experimental Veltor engine modules. */
export type EngineLanguage = "javascript" | "typescript" | "rust" | "cpp" | "python" | "c" | "wasm";
export interface EngineLimits {
  maxDocumentBytes: number;
  maxNodes: number;
  maxResourceBytes: number;
}
export interface EngineDiagnostics {
  module: string;
  language: EngineLanguage;
  durationMs: number;
  inputBytes: number;
  warnings: string[];
}
export interface NativeEngineAdapter {
  readonly name: string;
  initialize(limits: EngineLimits): Promise<void>;
  validateUrl(url: string): boolean;
  dispose(): Promise<void>;
}
