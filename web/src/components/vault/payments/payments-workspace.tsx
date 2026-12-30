'use client'

import { useState } from 'react'
import { Activity, BadgeCheck, Banknote, Droplets, HeartPulse, Landmark, Users } from 'lucide-react'
import { FundOp, HealthOp, KeepAliveOp, ReceiptsOp } from '@/components/vault/payments/audit-ops'
import { PaymentComposer } from '@/components/vault/payments/payment-composer'
import { PaymentRelayInbox } from '@/components/vault/payments/payment-relay-inbox'
import { HowItWorks, OpNav, Pane } from '@/components/vault/primitives'
import type { VaultState } from '@/lib/citadel-client'

const OPS = [
  { id: 'fund', label: 'Fund', meta: 'Testnet XLM', icon: Droplets },
  { id: 'spend', label: 'Spend', meta: '2-of-3', icon: Banknote },
  { id: 'payroll', label: 'Batch Payroll', meta: '2-of-3 · capped', icon: Users },
  { id: 'big', label: 'Big Payment', meta: '3-of-3', icon: Landmark },
  { id: 'receipts', label: 'Receipts', meta: 'Verify on-chain', icon: BadgeCheck },
  { id: 'keepalive', label: 'Keep-Alive', meta: 'Extend TTL', icon: Activity },
  { id: 'health', label: 'Health Check', meta: 'Ping signers', icon: HeartPulse },
] as const

type OpId = (typeof OPS)[number]['id']

export function PaymentsWorkspace({ state }: { state: VaultState }) {
  const [op, setOp] = useState<OpId>(state.balanceXlm > 0 ? 'spend' : 'fund')

  return (
    <div className="flex flex-col gap-5">
      <PaymentRelayInbox state={state} />
      <HowItWorks
        steps={[
          'Fund the vault from Testnet Friendbot.',
          'Everyday spends and payroll need any 2 of 3 seats and are capped at 20 XLM per day. Anything bigger needs all 3.',
          'Before signing, every seat decodes the raw transaction itself and shows you the real amount, destination and expiry.',
          'The approvals combine into one ML-DSA-44 signature, and a receipt of who approved is anchored on-chain for later audits.',
        ]}
      />
      <div className="grid gap-5 md:grid-cols-[13rem_minmax(0,1fr)]">
        <OpNav label="Payment operations" items={[...OPS]} value={op} onChange={setOp} />
        <div className="carved light-card min-w-0 rounded-3xl p-5 sm:p-7 lg:p-8">
          {op === 'fund' && (
            <Pane kicker="Testnet" title="Fund the vault" description="Friendbot sends free test XLM to the vault’s contract address.">
              <FundOp />
            </Pane>
          )}
          {op === 'spend' && (
            <Pane
              kicker="2-of-3"
              title="Spend"
              description="Any two keepers can approve everyday payments, up to 20 XLM per day in total."
            >
              <PaymentComposer key="spend" kind="spend" state={state} />
            </Pane>
          )}
          {op === 'payroll' && (
            <Pane
              kicker="2-of-3 · batch"
              title="Batch payroll"
              description="Pay several people in one transaction with one signature, still inside the daily cap."
            >
              <PaymentComposer key="payroll" kind="payroll" state={state} />
            </Pane>
          )}
          {op === 'big' && (
            <Pane
              kicker="3-of-3"
              title="Big payment"
              description="Large or unusual payments skip the daily cap but need every keeper to agree."
            >
              <PaymentComposer key="big" kind="big-payment" state={state} />
            </Pane>
          )}
          {op === 'receipts' && (
            <Pane
              kicker="Audit"
              title="On-chain receipts"
              description="Re-hash each payment’s approvals and compare them with the hash stored on-chain."
            >
              <ReceiptsOp state={state} />
            </Pane>
          )}
          {op === 'keepalive' && (
            <Pane
              kicker="Maintenance"
              title="Keep-alive"
              description="Soroban storage expires unless it’s renewed. Extend it so the vault never goes dormant."
            >
              <KeepAliveOp state={state} />
            </Pane>
          )}
          {op === 'health' && (
            <Pane
              kicker="Signers"
              title="Signer health check"
              description="Confirm every seat is reachable and holds a share for the current keyset."
            >
              <HealthOp />
            </Pane>
          )}
        </div>
      </div>
    </div>
  )
}
