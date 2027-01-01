import Link from "next/link";
import { ArrowDown, ArrowRight, ArrowUpRight, Check, CircleHelp, FileText, ShieldCheck } from "lucide-react";
import { Brand } from "@/components/brand";
import { ProductPreview, MiniPreview, ShowcasePreview, featureIcons, workflowIcons, audienceIcons } from "./previews";

const features = [
  ["Build trading strategies","Turn your trading ideas into structured strategies using visual configuration and advanced strategy editing."],
  ["Backtest with historical data","Test strategies against historical market data and evaluate how your trading rules would have performed."],
  ["Understand performance","Analyse profitability, win rate, drawdown, profit factor, individual trades and other important metrics."],
  ["Improve and compare","Maintain strategy versions, compare changes and build on previous experiments."],
  ["Organise your research","Keep strategies in private repositories and collaborate with invited contributors."],
];
const questions = [
  "Are your trading rules consistently profitable?",
  "How does your strategy perform in different market conditions?",
  "What is your actual maximum drawdown?",
  "Does changing an indicator improve your results?",
  "Are you relying on a few lucky trades?",
];
const steps = ["Create your strategy","Choose historical data","Configure your backtest","Run and analyse","Refine your strategy"];
const audiences = [
  ["Retail traders","Validate trading ideas before risking real capital."],
  ["Technical traders","Test indicator-based and price-action strategies."],
  ["Quantitative researchers","Run systematic experiments and evaluate performance."],
  ["Developers","Work with structured strategy logic and version-controlled research."],
];
const showcases = [
  ["Strategy Lab","Configure indicators, entry conditions, exit conditions and risk rules in one place."],
  ["Backtesting Workspace","Select historical data, configure your strategy and run a backtest."],
  ["Performance Analytics","Explore equity curves, drawdown, monthly performance, trade markers and performance metrics."],
  ["Strategy Repositories","Organise private strategies, review version history and collaborate with invited contributors."],
];

function StartLink({children = "Get Started Free"}: {children?: React.ReactNode}) {
  return <Link className="lp-button lp-primary" href="/register">{children}<ArrowRight size={17}/></Link>;
}

export function LandingPage() {
  return <div className="lp">
    <header className="lp-header">
      <div className="lp-nav lp-wrap">
        <Link href="/" aria-label="Liquidity home"><Brand/></Link>
        <nav aria-label="Main navigation" className="lp-nav-links">
          <a href="#platform">Platform</a><a href="#features">Features</a><a href="#how-it-works">How it works</a><a href="#about">About</a>
        </nav>
        <div className="lp-nav-actions"><Link href="/login" className="lp-login">Log in</Link><StartLink/></div>
      </div>
    </header>
    <main>
      <section className="lp-hero">
        <div className="lp-hero-copy">
          <div className="lp-kicker"><span className="lp-status"/> TRADING STRATEGY RESEARCH PLATFORM</div>
          <h1>Stop guessing.<br/><span>Start backtesting.</span></h1>
          <p className="lp-lead">Build trading strategies, test them against historical market data, understand their performance and improve your edge — all in one workspace.</p>
          <p className="lp-support">Liquidity gives traders the tools to turn trading ideas into measurable, testable strategies.</p>
          <div className="lp-hero-actions"><StartLink/><a className="lp-button lp-secondary" href="#platform">Explore the Platform <ArrowDown size={16}/></a></div>
        </div>
        <div className="lp-hero-visual"><ProductPreview/></div>
      </section>
      <section className="lp-section lp-problem" id="about">
        <div className="lp-wrap lp-problem-grid">
          <div><div className="lp-label"><span>01</span> THE RESEARCH GAP</div>
            <h2>Trading ideas are easy.<br/>Proving them is hard.</h2>
            <p>Most traders develop strategies through charts, indicators and experience. But without proper testing, it is difficult to know whether a strategy actually works.</p>
            <p className="lp-conclusion">Liquidity helps you answer these questions through structured backtesting and performance analysis.</p>
          </div>
          <ul className="lp-questions">{questions.map(q=><li key={q}><CircleHelp size={19}/>{q}</li>)}</ul>
        </div>
      </section>
      <section className="lp-section" id="features">
        <div className="lp-wrap">
          <div className="lp-label"><span>02</span> FEATURES</div>
          <h2>Everything you need to research a trading strategy.</h2>
          <div className="lp-feature-grid">{features.map(([title,desc],i)=>{
            const Icon=featureIcons[i];
            return <article className="lp-feature" key={title}><div className="lp-feature-icon"><Icon size={21}/></div><h3>{title}</h3><p>{desc}</p><MiniPreview kind={i}/></article>;
          })}</div>
        </div>
      </section>
      <section className="lp-section lp-showcase" id="platform">
        <div className="lp-wrap">
          <div className="lp-label"><span>03</span> PLATFORM</div>
          <h2>A complete workspace for your trading research.</h2>
          <div className="lp-showcase-list">{showcases.map(([title,desc],i)=><article className="lp-showcase-row" key={title}>
            <div className="lp-showcase-copy"><div className="lp-label">WORKSPACE / 0{i+1}</div><h3>{title}</h3><p>{desc}</p></div>
            <div className="lp-showcase-art"><ShowcasePreview kind={i}/><span className="lp-art-caption">Illustrative interface</span></div>
          </article>)}</div>
        </div>
      </section>
      <section className="lp-section" id="how-it-works">
        <div className="lp-wrap"><div className="lp-label"><span>04</span> HOW IT WORKS</div><h2>From trading idea to tested strategy.</h2>
          <ol className="lp-steps">{steps.map((s,i)=>{const Icon=workflowIcons[i];return <li key={s}><span className="lp-step-icon"><Icon size={21}/></span><small>STEP 0{i+1}</small><h3>{s}</h3></li>})}</ol>
        </div>
      </section>
      <section className="lp-section lp-audience"><div className="lp-wrap">
        <div className="lp-label"><span>05</span> WHO IT IS FOR</div><h2>Built for people who take trading seriously.</h2>
        <div className="lp-audience-grid">{audiences.map(([title,desc],i)=>{const Icon=audienceIcons[i];return <article key={title}><Icon size={21}/><h3>{title}</h3><p>{desc}</p></article>})}</div>
      </div></section>
      <section className="lp-section"><div className="lp-wrap lp-trust">
        <div className="lp-trust-icon"><ShieldCheck size={27}/></div><div><div className="lp-label"><span>06</span> TRANSPARENCY</div>
        <h2>Research first. Assumptions visible.</h2>
        <p>Backtest results are historical simulations and do not guarantee future performance. Results depend on historical data quality, strategy assumptions, trading costs and execution modelling.</p></div>
      </div></section>
      <section className="lp-final"><div className="lp-wrap">
        <div className="lp-label"><Check size={15}/> GET STARTED</div>
        <h2>Your next trading idea deserves to be tested.</h2>
        <p>Stop relying on assumptions. Start building a more systematic approach to trading.</p>
        <StartLink>Create your free Liquidity workspace</StartLink>
        <small>Backtest smarter. Understand deeper. Trade with evidence.</small>
      </div></section>
    </main>
    <footer className="lp-footer"><div className="lp-wrap">
      <div className="lp-footer-top"><Link href="/" aria-label="Liquidity home"><Brand/></Link>
        <div className="lp-footer-links"><a href="#features">Product</a><a href="#platform">Platform</a><a href="#about">About</a><Link href="/login">Login</Link><Link href="/register">Get Started <ArrowUpRight size={13}/></Link></div>
      </div>
      <div className="lp-footer-bottom"><div className="lp-legal"><span><FileText size={13}/> Privacy Policy (placeholder)</span><span>Terms of Service (placeholder)</span></div>
        <p>Backtesting involves historical simulation and does not guarantee future results. Trading involves risk, including possible loss of capital.</p>
      </div>
    </div></footer>
  </div>;
}
