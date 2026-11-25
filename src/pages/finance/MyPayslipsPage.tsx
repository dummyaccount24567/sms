import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { payrollApi } from '../../api/services';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  PageHeader,
  StatusBadge,
  TableSkeleton,
} from '../../components/ui/primitives';
import type { PayrollRun } from '../../types/api';
import { formatAED, monthNumberToName } from '../../utils/format';

export function MyPayslipsPage() {
  const [payslips, setPayslips] = useState<PayrollRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setPayslips(await payrollApi.mine());
    } catch (err) {
      setError(extractApiError(err, 'Unable to load your payslips.').message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-4">
      <PageHeader
        title="My Payslips"
        description="Your finalized salary statements and deductions in AED."
        actions={
          <Button variant="outline" onClick={load} loading={loading}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
        }
      />

      {error && <ErrorState message={error} onRetry={load} />}

      <Card>
        {loading ? (
          <TableSkeleton rows={5} cols={6} />
        ) : payslips.length === 0 ? (
          <EmptyState
            title="No payslips available yet"
            description="Finalized monthly payslips for your employee account will appear here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[12.5px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11.5px] font-semibold text-slate-600">
                  <th className="py-2.5 px-3.5">Period</th>
                  <th className="py-2.5 px-3.5 text-right">Gross Salary</th>
                  <th className="py-2.5 px-3.5 text-right">Absence Ded.</th>
                  <th className="py-2.5 px-3.5 text-right">Loan / Adv.</th>
                  <th className="py-2.5 px-3.5 text-right">Net Payable</th>
                  <th className="py-2.5 px-3.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payslips.map((p) => {
                  const line = p.lines?.[0];
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-3.5 font-semibold text-slate-900 tabular-nums">
                        {p.month ? `${monthNumberToName(p.month)} ${p.year}` : p.id}
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-mono tabular-nums">
                        {formatAED(line?.grossSalary ?? p.totalGross)}
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-red-700">
                        {formatAED(
                          Number(line?.monthlyAbsenceDeduction ?? line?.absenceDeduction ?? 0) +
                            Number(line?.hourlyAbsenceDeduction ?? 0),
                        )}
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-mono tabular-nums">
                        {formatAED(
                          Number(line?.advanceDeduction ?? line?.advance ?? 0) +
                            Number(line?.loanDeduction ?? line?.loan ?? 0),
                        )}
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-mono tabular-nums font-bold text-[#0C1B33]">
                        {formatAED(line?.payable ?? line?.netSalary ?? p.totalPayable ?? p.totalNet)}
                      </td>
                      <td className="py-2.5 px-3.5">
                        <StatusBadge status={line?.holdStatus === 'HELD' ? 'HELD' : p.status || 'FINALIZED'} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
