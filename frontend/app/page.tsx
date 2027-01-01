import type { Metadata } from "next";
import { LandingPage } from "@/components/landing/landing-page";
import "./landing.css";

export const metadata: Metadata = {
  title: "Liquidity | Trading Strategy Research & Backtesting",
  description: "Build trading strategies, backtest with historical market data, and analyse performance in a structured research workspace.",
};

export default function Home() {
  return <LandingPage />;
}
