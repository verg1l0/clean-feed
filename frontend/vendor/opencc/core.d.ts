export type DictLike = string | string[][];
export type DictGroup = DictLike[];
export type ConverterFunction = (text: string) => string;

export declare function ConverterFactory(...groups: DictGroup[][]): ConverterFunction;
