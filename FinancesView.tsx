import { useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
} from 'firebase/firestore';
import { Download, Lock, Plus, Printer, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Modal } from '../components/Modal';
import { useApp } from '../context/AppContext';
import { logAdminAction } from '../lib/audit';
import { formatFbu } from '../lib/assets';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { FinanceTx } from '../lib/types';

export function FinancesView() {
  const { t } = useTranslation();
  const { user, profile, can, branding, toast } = useApp();
  const canReadFinances = can('finances.read');
  const canCreateFinances = can('finances.create');
  const canDeleteFinances = can('finances.delete');
  const canExportFinances = can('finances.export');
  const [txs, setTxs] = useState<FinanceTx[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);

  const [txType, setTxType] = useState<FinanceTx['type']>('income');
  const [amountFbu, setAmountFbu] = useState('');
  const [category, setCategory] = useState('Events & Tickets');
  const [counterparty, setCounterparty] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));

  const load = async () => {
    if (!canReadFinances) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const snap = await getDocs(
        query(collection(db, 'finances'), orderBy('createdAt', 'desc'), limit(100))
      );
      setTxs(
        snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FinanceTx, 'id'>) }))
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'finances');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [canReadFinances]);

  if (!canReadFinances) {
    return (
      <div className="py-16 text-center max-w-md mx-auto space-y-3">
        <Lock className="w-8 h-8 mx-auto text-[#C92335]" />
        <h2 className="font-display text-xl font-semibold">{t('finances.restrictedTitle')}</h2>
        <p className="text-sm text-neutral-500">{t('finances.restrictedBody')}</p>
      </div>
    );
  }

  const totalIn = txs
    .filter((tx) => tx.type !== 'expense')
    .reduce((acc, tx) => acc + tx.amountFbu, 0);
  const totalOut = txs
    .filter((tx) => tx.type === 'expense')
    .reduce((acc, tx) => acc + tx.amountFbu, 0);
  const totalDonations = txs
    .filter((tx) => tx.type === 'donation')
    .reduce((acc, tx) => acc + tx.amountFbu, 0);
  const balance = totalIn - totalOut;

  const chartData = [
    { name: 'Income', amount: txs.filter((tx) => tx.type === 'income').reduce((a, b) => a + b.amountFbu, 0) },
    { name: 'Donations', amount: totalDonations },
    { name: 'Dues', amount: txs.filter((tx) => tx.type === 'contribution').reduce((a, b) => a + b.amountFbu, 0) },
    { name: 'Expenses', amount: totalOut },
  ];

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const amt = Math.max(0, Number(amountFbu) || 0);
    const desc = description.trim().slice(0, 300);
    try {
      await addDoc(collection(db, 'finances'), {
        type: txType,
        amountFbu: amt,
        category: category.trim().slice(0, 60),
        description: desc,
        counterparty: counterparty.trim().slice(0, 120),
        date,
        recordedBy: user.uid,
        createdAt: serverTimestamp(),
      });
      await logAdminAction(
        user.uid,
        profile?.displayName || user.displayName || 'Administrator',
        `Recorded ${txType} entry (${formatFbu(amt)})`,
        'finance',
        desc
      );
      setCreateOpen(false);
      setAmountFbu('');
      setDescription('');
      setCounterparty('');
      toast('Transaction recorded in FBu ledger', 'success');
      await load();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'finances');
    }
  };

  const handleDelete = async (tx: FinanceTx) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'finances', tx.id));
      await logAdminAction(
        user.uid,
        profile?.displayName || user.displayName || 'Administrator',
        `Deleted ${tx.type} entry (${formatFbu(tx.amountFbu)})`,
        'finance',
        tx.description
      );
      toast('Entry deleted', 'info');
      await load();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `finances/${tx.id}`);
    }
  };

  const handleExportCsv = () => {
    const header = 'Date,Type,Category,Description,Counterparty,Amount (FBu)\n';
    const rows = txs
      .map(
        (tx) =>
          `${tx.date},${tx.type},"${tx.category.replace(/"/g, '""')}","${tx.description.replace(/"/g, '""')}","${tx.counterparty.replace(/"/g, '""')}",${tx.amountFbu}`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `umurundi-finances-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast('Financial report exported as CSV', 'success');
  };

  const handlePrintPdf = () => {
    window.print();
  };

  const generatedDate = new Date().toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div className="space-y-6">
      {/* Official Print Header (PDF export via browser print dialog) */}
      <div className="hidden print:flex items-center justify-between pb-4 mb-2 border-b border-neutral-300 text-black">
        <div className="flex items-center gap-3">
          <img
            src={branding.logoUrl}
            alt={branding.orgName}
            className="w-12 h-12 rounded-md object-cover border border-neutral-300"
          />
          <div>
            <h1 className="font-display text-lg font-bold tracking-tight">{branding.orgName}</h1>
            <p className="text-xs text-neutral-600">{branding.tagline} · {t('finances.title')}</p>
          </div>
        </div>
        <div className="text-right text-xs text-neutral-600">
          <p className="font-medium text-black">Official Financial Statement</p>
          <p className="tabular-nums">{generatedDate}</p>
          <p>Ngozi, Burundi</p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
        <div>
          <h1 className="font-display text-2xl font-bold">{t('finances.title')}</h1>
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            {t('finances.subtitle')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canExportFinances && (
            <>
              <button
                type="button"
                onClick={handlePrintPdf}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-xs font-medium border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 whitespace-nowrap"
              >
                <Printer className="w-4 h-4" />
                {t('finances.printPdf')}
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-xs font-medium border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                {t('finances.exportCsv')}
              </button>
            </>
          )}
          {canCreateFinances && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-[#168447] hover:bg-[#176B42] text-white whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              {t('finances.recordEntry')}
            </button>
          )}
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 print:grid-cols-4 print:gap-2">
        {[
          {
            label: t('finances.netBalance'),
            val: balance,
            color: balance >= 0 ? 'text-[#168447] dark:text-[#44B878] print:text-black' : 'text-[#C92335]',
          },
          { label: t('finances.totalInflow'), val: totalIn, color: 'text-neutral-900 dark:text-white print:text-black' },
          { label: t('finances.donations'), val: totalDonations, color: 'text-neutral-900 dark:text-white print:text-black' },
          { label: t('finances.expenses'), val: totalOut, color: 'text-[#C92335] dark:text-[#E54B5C]' },
        ].map((k) => (
          <div
            key={k.label}
            className="p-5 rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] print:bg-white print:border-neutral-300 print:p-3"
          >
            <p className="text-xs text-neutral-500 print:text-neutral-600">{k.label}</p>
            <p className={`mt-2 font-mono text-xl font-semibold tabular-nums print:text-base ${k.color}`}>
              {formatFbu(k.val)}
            </p>
          </div>
        ))}
      </div>

      <div className="p-5 rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] print:hidden">
        <h2 className="font-display text-base font-semibold mb-4">{t('finances.cashFlow')}</h2>
        <div className="h-[220px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" />
              <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#9CA3AF' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#9CA3AF' }} axisLine={false} tickLine={false} />
              <Tooltip
                formatter={(value) => formatFbu(Number(value))}
                contentStyle={{ backgroundColor: '#121314', border: '1px solid #2A2D32', borderRadius: '8px', color: '#fff', fontSize: '12px' }}
              />
              <Bar dataKey="amount" fill="#C92335" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Transactions Table */}
      <div className="bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] rounded-xl overflow-hidden print:border-neutral-300 print:bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left print:text-xs print:text-black">
            <thead className="border-b border-neutral-200 dark:border-[#222427] print:border-neutral-300 text-xs text-neutral-500">
              <tr>
                <th className="px-5 py-3 font-medium">Date</th>
                <th className="px-5 py-3 font-medium">Type</th>
                <th className="px-5 py-3 font-medium">Description</th>
                <th className="px-5 py-3 font-medium">Counterparty</th>
                <th className="px-5 py-3 font-medium text-right">Amount</th>
                <th className="px-5 py-3 print:hidden" />
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 dark:divide-[#222427] print:divide-neutral-200">
              {loading ? (
                <tr><td colSpan={6} className="px-5 py-8 text-center text-neutral-500">{t('common.loading')}</td></tr>
              ) : txs.length === 0 ? (
                <tr><td colSpan={6} className="px-5 py-8 text-center text-neutral-500">{t('common.noData')}</td></tr>
              ) : (
                txs.map((tx) => (
                  <tr key={tx.id} className="hover:bg-neutral-50 dark:hover:bg-[#181A1D]">
                    <td className="px-5 py-3 font-mono text-xs tabular-nums whitespace-nowrap">{tx.date}</td>
                    <td className="px-5 py-3 capitalize text-xs font-medium">{tx.type}</td>
                    <td className="px-5 py-3">
                      <p className="font-medium text-neutral-900 dark:text-white print:text-black">{tx.description}</p>
                      <p className="text-xs text-neutral-500">{tx.category}</p>
                    </td>
                    <td className="px-5 py-3 text-xs text-neutral-500">{tx.counterparty || '—'}</td>
                    <td className={`px-5 py-3 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap ${tx.type === 'expense' ? 'text-[#C92335]' : 'text-[#168447] dark:text-[#44B878] print:text-black'}`}>
                      {tx.type === 'expense' ? '-' : '+'}{formatFbu(tx.amountFbu)}
                    </td>
                    <td className="px-4 py-3 text-right print:hidden">
                      {canDeleteFinances && (
                        <button
                          type="button"
                          onClick={() => void handleDelete(tx)}
                          aria-label="Delete transaction"
                          className="text-neutral-400 hover:text-[#C92335]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Print Footer Signature Block */}
      <div className="hidden print:flex justify-between pt-8 mt-6 border-t border-neutral-300 text-xs text-neutral-600">
        <div>
          <p className="font-medium text-black">Prepared by</p>
          <p className="mt-1">{profile?.displayName || user?.displayName || 'Administrator'}</p>
        </div>
        <div className="text-right">
          <p className="font-medium text-black">Official Seal / Approval</p>
          <p className="mt-1">{branding.orgName} · {t('brand.credit')}</p>
        </div>
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title={t('finances.recordEntry')}>
        <form onSubmit={(e) => void handleAdd(e)} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <select value={txType} onChange={(e) => setTxType(e.target.value as FinanceTx['type'])} className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm">
              <option value="income">Income</option>
              <option value="donation">Donation / Grant</option>
              <option value="contribution">Member Contribution</option>
              <option value="expense">Expense</option>
            </select>
            <input type="number" required min={0} value={amountFbu} onChange={(e) => setAmountFbu(e.target.value)} placeholder="Amount (FBu)" className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm font-mono" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input type="text" required value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category" className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm" />
            <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm" />
          </div>
          <input type="text" value={counterparty} onChange={(e) => setCounterparty(e.target.value)} placeholder="Donor / Vendor / Member" className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm" />
          <input type="text" required minLength={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description" className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 text-sm rounded-lg border border-neutral-300 dark:border-neutral-700">{t('common.cancel')}</button>
            <button type="submit" className="px-5 py-2 text-sm font-medium rounded-lg bg-[#168447] text-white">{t('common.save')}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
