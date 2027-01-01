import { useQuery } from "@tanstack/react-query";
import { type ReactNode, createContext, use, useMemo } from "react";
import { settingsQuery } from "./api";

const LOCALE = "en-PK";

export interface Money {
  currency: string;
  symbol: string;
  /** "Rs 70,000" */
  full: (amount: number) => string;
  /** "70,000", for places that already show the currency nearby */
  plain: (amount: number) => string;
  /** "72.5K" */
  short: (amount: number) => string;
}

export function moneyFor(currency: string): Money {
  const style = { style: "currency", currency, currencyDisplay: "narrowSymbol" } as const;
  const digits = (n: number) => ({ minimumFractionDigits: n, maximumFractionDigits: n });
  const whole = new Intl.NumberFormat(LOCALE, { ...style, ...digits(0) });
  const exact = new Intl.NumberFormat(LOCALE, { ...style, ...digits(2) });
  const plainWhole = new Intl.NumberFormat(LOCALE, digits(0));
  const plainExact = new Intl.NumberFormat(LOCALE, digits(2));
  const compact = new Intl.NumberFormat(LOCALE, { notation: "compact", maximumFractionDigits: 1 });
  const isWhole = (amount: number) => amount % 100 === 0;
  return {
    currency,
    symbol: whole.formatToParts(0).find((p) => p.type === "currency")!.value,
    full: (amount) => (isWhole(amount) ? whole : exact).format(amount / 100),
    plain: (amount) => (isWhole(amount) ? plainWhole : plainExact).format(amount / 100),
    short: (amount) => compact.format(amount / 100),
  };
}

const MoneyContext = createContext<Money>(moneyFor("PKR"));

export function MoneyProvider({ children }: { children: ReactNode }) {
  const currency = useQuery(settingsQuery).data?.currency ?? "PKR";
  const money = useMemo(() => moneyFor(currency), [currency]);
  return <MoneyContext value={money}>{children}</MoneyContext>;
}

export const useMoney = () => use(MoneyContext);
