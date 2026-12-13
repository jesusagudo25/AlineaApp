import { money } from './api';
import type { Metrics } from './transactions-api';

export function FlowBreakdown({ metrics, accountFiltered = false }: { metrics: Metrics; accountFiltered?: boolean }) {
  return <><dl className="flow-breakdown">
    <div><dt>Gastos pagados desde cuentas</dt><dd>{money(metrics.accountExpenses)}</dd></div>
    <div><dt>Compras con crédito</dt><dd>{money(metrics.creditPurchases)}</dd></div>
    <div><dt>Pagos de tarjetas</dt><dd>{money(metrics.cardPayments)}</dd></div>
    {accountFiltered ? <><div><dt>Transferencias enviadas</dt><dd>{money(metrics.transfersSent)}</dd></div><div><dt>Transferencias recibidas</dt><dd>{money(metrics.transfersReceived)}</dd></div></>
      : <div><dt>Transferencias internas</dt><dd>{money(metrics.internalTransfers)}</dd></div>}
  </dl><p className="field-hint">Las salidas suman gastos pagados desde cuentas y pagos de tarjetas. Las compras con crédito cuentan como consumo. Las transferencias internas no son consumo ni salidas externas. Los anulados no afectan los totales.</p></>;
}
