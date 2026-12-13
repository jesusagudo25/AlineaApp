import { PrivateAmount } from './Privacy';
import type { Metrics } from './transactions-api';

export function FlowBreakdown({ metrics, accountFiltered = false }: { metrics: Metrics; accountFiltered?: boolean }) {
  return <><dl className="flow-breakdown">
    <div><dt>Gastos pagados desde cuentas</dt><dd><PrivateAmount value={metrics.accountExpenses} /></dd></div>
    <div><dt>Compras con crédito</dt><dd><PrivateAmount value={metrics.creditPurchases} /></dd></div>
    <div><dt>Pagos de tarjetas</dt><dd><PrivateAmount value={metrics.cardPayments} /></dd></div>
    {accountFiltered ? <><div><dt>Transferencias enviadas</dt><dd><PrivateAmount value={metrics.transfersSent} /></dd></div><div><dt>Transferencias recibidas</dt><dd><PrivateAmount value={metrics.transfersReceived} /></dd></div></>
      : <div><dt>Transferencias internas</dt><dd><PrivateAmount value={metrics.internalTransfers} /></dd></div>}
  </dl><p className="field-hint">Las salidas suman gastos pagados desde cuentas y pagos de tarjetas. Las compras con crédito cuentan como consumo. Las transferencias internas no son consumo ni salidas externas. Los anulados no afectan los totales.</p></>;
}
