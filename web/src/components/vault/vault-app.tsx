'use client'

import { useVaultState } from '@/components/vault/hooks'
import { SetupFlow } from '@/components/vault/setup/setup-flow'
import { Workspace } from '@/components/vault/workspace'

export function VaultApp() {
  const state = useVaultState()
  return state ? <Workspace state={state} /> : <SetupFlow />
}
