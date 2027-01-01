import { z } from "zod";

export const symbols = ["EURUSD", "GBPUSD", "USDJPY", "XAUUSD"] as const;
export const timeframes = ["M1", "M5", "M15", "H1", "H4", "D1"] as const;
export const operators = ["above", "below", "crosses_above", "crosses_below"] as const;
export const operandKinds = ["close", "open", "high", "low", "constant", "ema", "sma", "rsi"] as const;
const price = z.strictObject({ kind: z.enum(["close", "open", "high", "low"]) });
const indicator = z.strictObject({ kind: z.enum(["ema", "sma", "rsi"]), period: z.number().int().min(2).max(500) });
const constant = z.strictObject({ kind: z.literal("constant"), value: z.number().finite() });
export const operandSchema = z.union([price, indicator, constant]);
export const conditionSchema = z.strictObject({ operator: z.enum(operators), left: operandSchema, right: operandSchema });
export const strategySchema = z.strictObject({
  schema_version: z.literal("1.0"),
  symbol: z.enum(symbols),
  timeframe: z.enum(timeframes),
  side: z.enum(["long", "short"]),
  entry: z.array(conditionSchema).min(1).max(10),
  exit: z.array(conditionSchema).max(10),
  risk: z.strictObject({
    risk_percent: z.number().gt(0).max(5),
    stop_pips: z.number().gt(0).max(10000),
    reward_multiple: z.number().gt(0).max(20),
  }),
}).superRefine((spec, ctx) => {
  const indicators = new Set<string>();
  for (const condition of [...spec.entry, ...spec.exit]) {
    for (const operand of [condition.left, condition.right]) {
      if ("period" in operand) indicators.add(`${operand.kind}:${operand.period}`);
    }
  }
  if (indicators.size > 8) ctx.addIssue({ code: "custom", path: ["entry"], message: "Use at most eight distinct indicators." });
});
export type StrategySpec = z.infer<typeof strategySchema>;
export type Operand = z.infer<typeof operandSchema>;
export type Condition = z.infer<typeof conditionSchema>;
export type OperandKind = typeof operandKinds[number];

export const defaultCondition = (): Condition => ({
  operator: "crosses_above", left: { kind: "ema", period: 20 }, right: { kind: "ema", period: 50 },
});
export const defaultSpec = (): StrategySpec => ({
  schema_version: "1.0", symbol: "EURUSD", timeframe: "M15", side: "long",
  entry: [defaultCondition()], exit: [],
  risk: { risk_percent: 1, stop_pips: 20, reward_multiple: 2 },
});
export function makeOperand(kind: OperandKind): Operand {
  if (kind === "constant") return { kind, value: 50 };
  if (kind === "ema" || kind === "sma" || kind === "rsi") return { kind, period: 14 };
  return { kind };
}
export const operatorLabels = {
  above: "is above", below: "is below", crosses_above: "crosses above", crosses_below: "crosses below",
};
export function operandLabel(operand: Operand) {
  if ("period" in operand) return `${operand.kind.toUpperCase()}(${operand.period})`;
  if ("value" in operand) return String(operand.value);
  return `Price ${operand.kind}`;
}
export function conditionLabel(condition: Condition) {
  return `${operandLabel(condition.left)} ${operatorLabels[condition.operator]} ${operandLabel(condition.right)}`;
}
