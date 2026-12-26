import React, { useMemo, useState } from 'react';
import { BarChart, Bar, Cell, LineChart, Line, PieChart, Pie, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { addDays, addMonths, addWeeks, addYears, eachDayOfInterval, eachMonthOfInterval, endOfDay, endOfMonth, endOfWeek, endOfYear, format, parseISO, startOfDay, startOfMonth, startOfWeek, startOfYear } from 'date-fns';
import { ChevronLeft, ChevronRight, ArrowDownRight, ArrowUpRight, Landmark, TrendingUp, Wallet } from 'lucide-react';
import { FinanceAccount, FinanceBudget, FinanceSavingsGoal, FinanceTransaction } from '../db/schema';
import { TransactionForm } from './TransactionForm';
import { money, useCurrency } from '../lib/currency';
import { ProgressRing } from './ui';

type Period = 'day' | 'week' | 'month' | 'year';
const VARS = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)', 'var(--chart-6)', 'var(--chart-7)'];
const AXIS = { fontSize: 11, fill: 'var(--chart-axis)' } as const;
const tip = { contentStyle: { background: 'var(--bg-elevated)', border: '1px solid var(--border-color)', borderRadius: 8, fontSize: 12 }, cursor: { fill: 'var(--surface-hover)' } } as const;

const bounds = (p: Period, d: Date): [Date, Date] => p === 'day' ? [startOfDay(d), endOfDay(d)] : p === 'week' ? [startOfWeek(d, { weekStartsOn: 1 }), endOfWeek(d, { weekStartsOn: 1 })] : p === 'month' ? [startOfMonth(d), endOfMonth(d)] : [startOfYear(d), endOfYear(d)];
const shift = (p: Period, d: Date, n: number) => p === 'day' ? addDays(d, n) : p === 'week' ? addWeeks(d, n) : p === 'month' ? addMonths(d, n) : addYears(d, n);
const label = (p: Period, d: Date) => { const [a, b] = bounds(p, d); return p === 'day' ? format(d, 'MMM d, yyyy') : p === 'week' ? `${format(a, 'MMM d')} – ${format(b, 'MMM d, yyyy')}` : p === 'month' ? format(d, 'MMMM yyyy') : format(d, 'yyyy'); };

interface Props { accounts: FinanceAccount[]; transactions: FinanceTransaction[]; budgets: FinanceBudget[]; goals: FinanceSavingsGoal[]; onViewAll?: () => void }

export const FinanceOverview: React.FC<Props> = ({ accounts, transactions }) => {
  const [period, setPeriod] = useState<Period>('month');
  const [anchor, setAnchor] = useState(new Date());
  const [breakdownView, setBreakdownView] = useState<'trend' | 'table'>('trend');
  const [cur] = useCurrency();

  const inRange = (a: Date, b: Date) => transactions.filter((t) => { const d = parseISO(t.date); return d >= a && d <= b; });
  const sum = (arr: FinanceTransaction[], type: FinanceTransaction['type']) => arr.filter((t) => t.type === type).reduce((x, t) => x + t.amount, 0);
  const [from, to] = bounds(period, anchor);
  const [pFrom, pTo] = bounds(period, shift(period, anchor, -1));
  const now = inRange(from, to), prev = inRange(pFrom, pTo);
  const income = sum(now, 'income'), spend = sum(now, 'expense'), savings = income - spend;
  const pIncome = sum(prev, 'income'), pSpend = sum(prev, 'expense'), pSave = pIncome - pSpend;
  const rate = income > 0 ? Math.round((savings / income) * 1000) / 10 : 0;
  const pRate = pIncome > 0 ? Math.round((pSave / pIncome) * 1000) / 10 : 0;
  const chg = (a: number, b: number) => (b > 0 ? Math.round(((a - b) / b) * 1000) / 10 : null);

  const expenses = now.filter((t) => t.type === 'expense');
  const cats = useMemo(() => {
    const m = new Map<string, { amount: number; count: number }>();
    expenses.forEach((t) => {
      const curCat = m.get(t.category) || { amount: 0, count: 0 };
      m.set(t.category, { amount: curCat.amount + t.amount, count: curCat.count + 1 });
    });
    return [...m.entries()].sort((a, b) => b[1].amount - a[1].amount);
  }, [expenses]);
  const topCats = cats.slice(0, 6).map(([c]) => c);

  const buckets = useMemo(() => {
    const monthly = period === 'year';
    const points = monthly ? eachMonthOfInterval({ start: from, end: to }) : eachDayOfInterval({ start: from, end: to });
    let running = 0;
    return points.map((d, idx) => {
      const key = monthly ? format(d, 'yyyy-MM') : format(d, 'yyyy-MM-dd');
      const txs = now.filter((t) => (monthly ? t.date.slice(0, 7) : t.date) === key);
      const row: Record<string, number | string> = { label: monthly ? format(d, 'MMM') : format(d, 'd MMM'), key };
      let other = 0;
      txs.filter((t) => t.type === 'expense').forEach((t) => { if (topCats.includes(t.category)) row[t.category] = ((row[t.category] as number) || 0) + t.amount; else other += t.amount; });
      if (other) row.Other = other;
      const inc = sum(txs, 'income'), exp = sum(txs, 'expense'); running += inc - exp;
      return { ...row, Income: inc, Expenses: exp, Savings: running, idx } as Record<string, number | string>;
    }).map((r, i, arr) => {
      const slice = arr.slice(Math.max(0, i - 6), i + 1);
      const avg = Math.round((slice.reduce((a, x) => a + Number(x.Expenses || 0), 0) / slice.length) * 100) / 100;
      return { ...r, ExpensesMA: avg } as Record<string, number | string>;
    });
  }, [now, period, from, to, topCats.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  const stackKeys = [...topCats, ...(buckets.some((b) => !!(b as Record<string, number | string>).Other) ? ['Other'] : [])];

  const total = cats.reduce((a, [, v]) => a + v.amount, 0);
  const Card: React.FC<{ title: string; value: string; change: number | null; icon: React.ReactNode; invert?: boolean }> = ({ title, value, change, icon, invert }) => (
    <div className="liquid-panel" style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', padding: '0.5rem 0.75rem' }}>
      <span aria-hidden="true" style={{ width: 34, height: 34, borderRadius: 9, background: 'var(--accent-soft)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent-primary)', flex: 'none' }}>{icon}</span>
      <div style={{ minWidth: 0 }}><div className="subtitle" style={{ fontSize: '0.72rem', fontWeight: 600 }}>{title}</div><div className="num" style={{ fontSize: '1.15rem', fontWeight: 700, lineHeight: 1.15 }}>{value}</div>
        {change !== null ? <span className="num" style={{ display: 'inline-flex', alignItems: 'center', gap: 2, fontSize: '0.68rem', fontWeight: 600, color: (change >= 0) !== !!invert ? 'var(--success)' : 'var(--danger)' }}>{change >= 0 ? <ArrowUpRight size={11} /> : <ArrowDownRight size={11} />}{change >= 0 ? '+' : '−'}{Math.abs(change)}% vs last {period}</span> : <span className="subtitle" style={{ fontSize: '0.68rem' }}>No data last {period}</span>}</div>
    </div>);

  const catChartData = cats.map(([name, info], i) => ({
    name,
    spent: info.amount,
    count: info.count,
    pct: total ? Math.round((info.amount / total) * 100) : 0,
    color: VARS[i % VARS.length],
  }));

  return (
    <div className="fin-overview-row" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 380px', gap: '0.65rem' }}>
      <div className="fin-overview-main" style={{ minWidth: 0, gap: '0.45rem' }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', flex: 'none' }}>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', flex: '0 1 auto', minWidth: 0 }}>
            <button className="btn btn-secondary btn-icon btn-xs" aria-label="Previous period" onClick={() => setAnchor(shift(period, anchor, -1))}><ChevronLeft size={14} /></button>
            <strong className="num" style={{ minWidth: 0, textAlign: 'center', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: '0.88rem' }}>{label(period, anchor)}</strong>
            <button className="btn btn-secondary btn-icon btn-xs" aria-label="Next period" onClick={() => setAnchor(shift(period, anchor, 1))}><ChevronRight size={14} /></button>
          </div>
          <div role="radiogroup" aria-label="Period" style={{ display: 'inline-flex', flex: 'none', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', overflow: 'hidden' }}>
            {(['day', 'week', 'month', 'year'] as Period[]).map((p) => <button key={p} type="button" role="radio" aria-checked={period === p} className="btn btn-xs" style={{ borderRadius: 0, height: 28, background: period === p ? 'var(--accent-primary)' : 'var(--bg-surface)', color: period === p ? 'var(--text-on-accent)' : 'var(--text-primary)' }} onClick={() => setPeriod(p)}>{{ day: 'Today', week: 'Week', month: 'Month', year: 'Year' }[p]}</button>)}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.45rem', flex: 'none' }}>
          <Card title="Total Income" value={money(income, cur)} change={chg(income, pIncome)} icon={<Wallet size={17} />} />
          <Card title="Total Expenses" value={money(spend, cur)} change={chg(spend, pSpend)} icon={<ArrowDownRight size={17} />} invert />
          <Card title="Total Savings" value={money(savings, cur)} change={chg(savings, pSave)} icon={<Landmark size={17} />} />
          <div className="liquid-panel" style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', padding: '0.5rem 0.75rem' }}><ProgressRing pct={Math.max(0, rate)} size={42} /><div><div className="subtitle" style={{ fontSize: '0.72rem', fontWeight: 600 }}>Savings Rate</div><div className="num" style={{ fontSize: '1.1rem', fontWeight: 700, lineHeight: 1.15 }}>{rate}%</div><span className="num subtitle" style={{ fontSize: '0.68rem' }}>{rate - pRate >= 0 ? '+' : '−'}{Math.abs(Math.round((rate - pRate) * 10) / 10)} pts vs last {period}</span></div></div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '0.5rem', flex: '1 1 0', minHeight: 0 }}>
          <section className="liquid-panel" aria-label="Spending by category" style={{ padding: '0.7rem 0.85rem', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4, flex: 'none' }}>
              <div>
                <h3 className="panel-title" style={{ fontSize: '0.9rem', margin: 0 }}>Spending by Category</h3>
                <p className="subtitle" style={{ fontSize: '0.68rem', margin: 0 }}>Category share, transaction count &amp; total spent</p>
              </div>
              <span className="chip chip-neutral num" style={{ fontSize: '0.68rem', padding: '1px 7px' }}>{catChartData.length} {catChartData.length === 1 ? 'category' : 'categories'} · {expenses.length} txns</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, flex: 1, minHeight: 0 }}>
              <div style={{ position: 'relative', width: 184, height: 184, flex: 'none' }}>
                <ResponsiveContainer>
                  <PieChart>
                    <Pie data={total ? catChartData : [{ name: 'none', spent: 1, color: 'var(--progress-track)' }]} dataKey="spent" innerRadius={56} outerRadius={86} paddingAngle={total ? 2 : 0} stroke="var(--bg-surface)" strokeWidth={2} isAnimationActive={false}>
                      {(total ? catChartData : [{ name: 'none', spent: 1, color: 'var(--progress-track)' }]).map((c) => <Cell key={c.name} fill={c.color} />)}
                    </Pie>
                    {total > 0 && <Tooltip {...tip} formatter={(v) => money(Number(v), cur)} />}
                  </PieChart>
                </ResponsiveContainer>
                <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none', textAlign: 'center', padding: '0 8px' }}>
                  <strong className="num" style={{ fontSize: '0.96rem', lineHeight: 1.1 }}>{money(total, cur)}</strong>
                  <span className="subtitle" style={{ fontSize: '0.64rem', marginTop: 2 }}>Total Spent</span>
                  {expenses.length > 0 && <span className="num subtitle" style={{ fontSize: '0.6rem', opacity: 0.85 }}>{expenses.length} txns</span>}
                </div>
              </div>
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', height: '100%', minHeight: 0 }}>
                <ul style={{ listStyle: 'none', flex: 1, fontSize: '0.76rem', margin: 0, padding: 0, minWidth: 0, overflowY: 'auto', scrollbarWidth: 'none' }}>
                  {catChartData.slice(0, 7).map((c) => (
                    <li key={c.name} style={{ display: 'flex', flexDirection: 'column', gap: 2, padding: '3px 0', borderBottom: '1px solid var(--divider)' }}>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <span aria-hidden="true" style={{ width: 9, height: 9, borderRadius: 2, background: c.color, flex: 'none' }} />
                        <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 600 }}>{c.name}</span>
                        <span className="num subtitle" style={{ fontSize: '0.68rem' }}>{c.count}×</span>
                        <span className="num subtitle" style={{ minWidth: 30, textAlign: 'right' }}>{c.pct}%</span>
                        <span className="num" style={{ fontWeight: 700, minWidth: 64, textAlign: 'right' }}>{money(c.spent, cur)}</span>
                      </div>
                      <div className="progress-bar-track" style={{ height: 3 }}>
                        <div style={{ width: `${c.pct}%`, height: '100%', borderRadius: 999, background: c.color }} />
                      </div>
                    </li>
                  ))}
                  {!catChartData.length && <li className="subtitle">No spending in this period.</li>}
                </ul>
                {catChartData.length > 0 && (
                  <div className="num subtitle" style={{ fontSize: '0.68rem', paddingTop: 4, display: 'flex', justifyContent: 'space-between', gap: 8, flex: 'none' }}>
                    <span>Top: <strong style={{ color: 'var(--text-primary)' }}>{catChartData[0].name}</strong> ({catChartData[0].pct}%)</span>
                    <span>Avg/txn: <strong style={{ color: 'var(--text-primary)' }}>{money(total / Math.max(1, expenses.length), cur)}</strong></span>
                  </div>
                )}
              </div>
            </div>
          </section>
          <section className="liquid-panel" aria-label="Income vs expenses vs savings" style={{ padding: '0.7rem 0.85rem', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
            <h3 className="panel-title" style={{ fontSize: '0.9rem', marginBottom: 1, flex: 'none' }}>Income vs Expenses vs Savings</h3>
            <p className="subtitle" style={{ fontSize: '0.68rem', marginBottom: 4, flex: 'none' }}>Financial trend over time (savings is cumulative)</p>
            <div style={{ flex: 1, minHeight: 135 }}><ResponsiveContainer><LineChart data={buckets} margin={{ left: -10, right: 8 }}><CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="label" tick={AXIS} interval="preserveStartEnd" minTickGap={16} /><YAxis tick={AXIS} /><Tooltip {...tip} formatter={(v) => money(Number(v), cur)} /><Legend wrapperStyle={{ fontSize: 10 }} />
              <Line dataKey="Income" stroke="var(--chart-3)" strokeWidth={2} dot={false} isAnimationActive={false} /><Line dataKey="Expenses" stroke="var(--chart-4)" strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={false} /><Line dataKey="Savings" stroke="var(--chart-1)" strokeWidth={2} dot={false} isAnimationActive={false} /></LineChart></ResponsiveContainer></div>
          </section>
        </div>

        {/* Full-width Analytical Finance Trends + Category Data Table */}
        <section className="liquid-panel" aria-label="Category breakdown" style={{ padding: '0.65rem 0.85rem', flex: '1.35 1 0', minHeight: 0, display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, flex: 'none' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <TrendingUp size={17} style={{ color: 'var(--accent-primary)' }} />
              <h3 className="panel-title" style={{ fontSize: '0.92rem', margin: 0 }}>Finance Trends &amp; Category Breakdown</h3>
            </div>
            <div role="radiogroup" aria-label="Category breakdown view" style={{ display: 'inline-flex', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', overflow: 'hidden' }}>
              {([['trend', 'Finance Trends'], ['table', 'Data Table']] as const).map(([id, lbl]) => (
                <button key={id} type="button" role="radio" aria-checked={breakdownView === id} className="btn btn-xs" style={{ borderRadius: 0, height: 26, background: breakdownView === id ? 'var(--accent-primary)' : 'var(--bg-surface)', color: breakdownView === id ? 'var(--text-on-accent)' : 'var(--text-primary)' }} onClick={() => setBreakdownView(id)}>
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          {breakdownView === 'trend' && (
            <div aria-label="Finance trends" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '0.65rem', flex: 1, minHeight: 0 }}>
              <div style={{ background: 'var(--surface-sunken)', padding: '0.65rem 0.8rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                <h5 style={{ fontSize: '0.84rem', fontWeight: 700, margin: 0 }}>Cashflow by period</h5>
                <p className="subtitle" style={{ fontSize: '0.68rem', margin: '0.1rem 0 0.4rem' }}>Income vs expenses per {period === 'year' ? 'month' : 'day'}</p>
                <div style={{ width: '100%', flex: 1, minHeight: 120 }}>
                  <ResponsiveContainer>
                    <BarChart data={buckets} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
                      <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="label" tick={AXIS} interval="preserveStartEnd" minTickGap={16} />
                      <YAxis tick={AXIS} />
                      <Tooltip {...tip} formatter={(v) => money(Number(v), cur)} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="Income" fill="var(--success)" isAnimationActive={false} />
                      <Bar dataKey="Expenses" fill="var(--danger)" isAnimationActive={false} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <details style={{ marginTop: '0.35rem', fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                  <summary style={{ cursor: 'pointer' }}>View data table</summary>
                  <div style={{ overflowX: 'auto', maxHeight: 110, marginTop: '0.25rem' }}>
                    <table style={{ borderCollapse: 'collapse', width: '100%' }}>
                      <thead><tr><th style={{ textAlign: 'left', padding: '2px 6px' }}>Period</th><th style={{ textAlign: 'right', padding: '2px 6px' }}>Income</th><th style={{ textAlign: 'right', padding: '2px 6px' }}>Expenses</th></tr></thead>
                      <tbody>{buckets.map((b, idx) => <tr key={idx}><td style={{ padding: '2px 6px' }}>{b.label}</td><td className="num" style={{ textAlign: 'right', padding: '2px 6px' }}>{money(Number(b.Income), cur)}</td><td className="num" style={{ textAlign: 'right', padding: '2px 6px' }}>{money(Number(b.Expenses), cur)}</td></tr>)}</tbody>
                    </table>
                  </div>
                </details>
              </div>

              <div style={{ background: 'var(--surface-sunken)', padding: '0.65rem 0.8rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                <h5 style={{ fontSize: '0.84rem', fontWeight: 700, margin: 0 }}>Spending &amp; savings trend</h5>
                <p className="subtitle" style={{ fontSize: '0.68rem', margin: '0.1rem 0 0.4rem' }}>Expenses with 7-point moving average vs cumulative savings</p>
                <div style={{ width: '100%', flex: 1, minHeight: 120 }}>
                  <ResponsiveContainer>
                    <LineChart data={buckets} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
                      <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="label" tick={AXIS} interval="preserveStartEnd" minTickGap={16} />
                      <YAxis tick={AXIS} />
                      <Tooltip {...tip} formatter={(v) => money(Number(v), cur)} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Line type="monotone" dataKey="Expenses" stroke="var(--danger)" strokeWidth={2} dot={false} isAnimationActive={false} />
                      <Line type="monotone" dataKey="ExpensesMA" name="7-pt avg" stroke="var(--warning)" strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
                      <Line type="monotone" dataKey="Savings" stroke="var(--chart-1)" strokeWidth={2} dot={false} isAnimationActive={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
                <details style={{ marginTop: '0.35rem', fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                  <summary style={{ cursor: 'pointer' }}>View data table</summary>
                  <div style={{ overflowX: 'auto', maxHeight: 110, marginTop: '0.25rem' }}>
                    <table style={{ borderCollapse: 'collapse', width: '100%' }}>
                      <thead><tr><th style={{ textAlign: 'left', padding: '2px 6px' }}>Period</th><th style={{ textAlign: 'right', padding: '2px 6px' }}>Expenses</th><th style={{ textAlign: 'right', padding: '2px 6px' }}>7-pt avg</th><th style={{ textAlign: 'right', padding: '2px 6px' }}>Savings</th></tr></thead>
                      <tbody>{buckets.map((b, idx) => <tr key={idx}><td style={{ padding: '2px 6px' }}>{b.label}</td><td className="num" style={{ textAlign: 'right', padding: '2px 6px' }}>{money(Number(b.Expenses), cur)}</td><td className="num" style={{ textAlign: 'right', padding: '2px 6px' }}>{money(Number(b.ExpensesMA), cur)}</td><td className="num" style={{ textAlign: 'right', padding: '2px 6px' }}>{money(Number(b.Savings), cur)}</td></tr>)}</tbody>
                    </table>
                  </div>
                </details>
              </div>
            </div>
          )}

          {breakdownView === 'table' && (
            <div aria-label="Spent and total data table" style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                <thead>
                  <tr style={{ textAlign: 'left', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-color)' }}>
                    <th style={{ padding: '0.4rem' }}>Category</th>
                    <th style={{ padding: '0.4rem', textAlign: 'right' }}>Txns</th>
                    <th style={{ padding: '0.4rem', textAlign: 'right' }}>Share</th>
                    <th style={{ padding: '0.4rem', textAlign: 'right' }}>Spent</th>
                  </tr>
                </thead>
                <tbody>
                  {catChartData.map((c) => (
                    <tr key={c.name} style={{ borderBottom: '1px solid var(--divider)' }}>
                      <td style={{ padding: '0.4rem', display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 2, background: c.color, flex: 'none' }} />
                        <span>{c.name}</span>
                      </td>
                      <td className="num" style={{ padding: '0.4rem', textAlign: 'right' }}>{c.count}</td>
                      <td className="num" style={{ padding: '0.4rem', textAlign: 'right' }}>{c.pct}%</td>
                      <td className="num" style={{ padding: '0.4rem', textAlign: 'right', fontWeight: 600 }}>{money(c.spent, cur)}</td>
                    </tr>
                  ))}
                  {catChartData.length > 0 && (
                    <tr style={{ fontWeight: 700, borderTop: '1.5px solid var(--border-color)' }}>
                      <td style={{ padding: '0.45rem 0.4rem' }}>Total</td>
                      <td className="num" style={{ padding: '0.45rem 0.4rem', textAlign: 'right' }}>{expenses.length}</td>
                      <td className="num" style={{ padding: '0.45rem 0.4rem', textAlign: 'right' }}>100%</td>
                      <td className="num" style={{ padding: '0.45rem 0.4rem', textAlign: 'right' }}>{money(total, cur)}</td>
                    </tr>
                  )}
                  {catChartData.length === 0 && (
                    <tr><td colSpan={4} className="subtitle" style={{ padding: '0.6rem 0.4rem' }}>No spending in this period.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <aside className="fin-overview-aside">
        <section className="liquid-panel" style={{ flex: 1, padding: '0.8rem 0.95rem', display: 'flex', flexDirection: 'column' }} aria-label="Add transaction">
          <h3 className="panel-title" style={{ marginBottom: 8, fontSize: '0.96rem' }}>Add Transaction</h3>
          <TransactionForm accounts={accounts} onDone={() => undefined} />
        </section>
      </aside>
    </div>
  );
};
