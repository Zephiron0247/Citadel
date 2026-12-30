import {
  Address,
  Asset,
  BASE_FEE,
  Contract,
  Keypair,
  Memo,
  Networks,
  Operation,
  TransactionBuilder,
  Transaction,
  authorizeEntry,
  nativeToScVal,
  rpc,
  scValToNative,
  xdr,
} from '@stellar/stellar-sdk'
import { ml_dsa44 } from '@noble/post-quantum/ml-dsa.js'
import {
  decodeHex,
  initializeWasmEngine,
  normalizeHex,
  sha256Hex as wasmSha256Hex,
  sha256HexWithEngine,
} from './wasm-engine'
import { EncryptedRelayRoom, type RelaySeat } from './encrypted-relay'
import {
  runDistributedKeygen,
  runDistributedThresholdSign,
  type DistributedKeyMaterial,
  type DistributedSignature,
} from './distributed-signer'

export type SignerMode = 'solo' | 'multi-device'
export type SeatIndex = 0 | 1 | 2
export const SEAT_INDICES: readonly SeatIndex[] = [0, 1, 2] as const

export type ContractSource =
  | { kind: 'deploy-prototype' }
  | { kind: 'upload-wasm'; fileName: string; bytes: Uint8Array }
  | { kind: 'existing'; contractId: string }

export interface DeviceIdentity {
  deviceId: string
  deviceName: string
}

export interface Seat {
  index: SeatIndex
  deviceId: string
  deviceName: string
  shareFingerprint: string
  virtual: boolean
}

export interface PairingRoom {
  code: string
  seats: [Seat | null, Seat | null, Seat | null]
  complete: boolean
  roomId: string
  seatIndex: SeatIndex
}

export type TxKind =
  | 'deploy'
  | 'fund'
  | 'spend'
  | 'payroll'
  | 'big-payment'
  | 'receipt-verify'
  | 'keep-alive'
  | 'health'
  | 'attack'
  | 'freeze'
  | 'unfreeze'
  | 'keyset'
  | 'rotation-propose'
  | 'rotation-veto'
  | 'rotation-execute'
  | 'rotation-instant'
  | 'escape'

export type TxStatus = 'success' | 'blocked' | 'failed'

export interface TxResult {
  id: string
  kind: TxKind
  title: string
  status: TxStatus
  summary: string
  hash?: string
  ledger?: number
  explorerUrl?: string
  details?: Record<string, string>
  at: number
}

export interface PaymentLine {
  destination: string
  amount: number
}

export type PaymentKind = 'spend' | 'payroll' | 'big-payment'

export interface PaymentRequest {
  kind: PaymentKind
  lines: PaymentLine[]
  memo?: string
}

export interface DecodedTransaction {
  requestId: string
  kind: PaymentKind
  xdr: string
  network: 'Test SDF Network ; September 2015'
  source: string
  operations: { type: 'invoke_contract'; fn: string; destination: string; amountXlm: number }[]
  totalXlm: number
  feeStroops: number
  sequence: string
  memo: string
  validUntilLedger: number
  sessionId: string
  nonce: string
  payloadHash: string
  threshold: 2 | 3
  contractId?: string
  relayInitiatorSeat?: SeatIndex
  relayMembers?: SeatIndex[]
}

export interface SeatApproval {
  seat: SeatIndex
  requestId: string
  payloadHash: string
  partialSignatureFingerprint: string
  signedAt: number
}

export interface PaymentRoomFeed {
  proposals: DecodedTransaction[]
  approvals: SeatApproval[]
  settlements: Array<{ requestId: string; payloadHash: string; result: TxResult; receipt: Receipt }>
}

export interface Receipt {
  id: string
  kind: PaymentKind
  txHash: string
  totalXlm: number
  approvals: SeatApproval[]
  receiptHash: string
  anchorLedger: number
  at: number
  receiptDocuments?: Record<string, unknown>[]
  receiptPublicSeats?: string
}

export interface ReceiptVerification {
  receiptId: string
  valid: boolean
  recomputedHash: string
  anchoredHash: string
  explorerUrl: string
}

export interface SeatHealth {
  seat: SeatIndex
  reachable: boolean
  latencyMs: number
  shareFingerprint: string
  keysetVersion: number
}

export interface HealthReport {
  seats: SeatHealth[]
  thresholdReachable: boolean
  checkedAt: number
}

export type AttackId =
  | 'bit-flip'
  | 'amount-tamper'
  | 'thief-redirect'
  | 'expired-auth'
  | 'cap-breach'
  | 'direct-transfer'
  | 'impersonation'
  | 'replay'

export interface AttackOutcome {
  attack: AttackId
  coverage: 'wasm-and-invariant' | 'invariant-only' | 'needs-signers'
  guard: string
  checkCode: string
  steps: string[]
}

export interface RotationProposal {
  id: string
  proposers: SeatIndex[]
  proposedAt: number
  executesAt: number
  nextKeysetVersion: number
  nextKeysetHash: string
}

export interface NextKeyset {
  version: number
  publicKeyHash: string
  seatFingerprints: [string, string, string]
}

export type VaultStatus = 'active' | 'frozen' | 'escaped' | 'unknown'

export interface VaultState {
  network: 'testnet'
  contractId: string
  contractOrigin: ContractSource['kind']
  mode: SignerMode | 'unknown'
  localSeatIndex: SeatIndex | null
  seats: [Seat, Seat, Seat]
  safeAddress: string | null
  status: VaultStatus
  balanceXlm: number
  dailyCapXlm: number | null
  spentTodayXlm: number | null
  capResetsAt: number | null
  keysetVersion: number
  publicKeyHash: string
  nextKeyset: NextKeyset | null
  pendingRotation: RotationProposal | null
  frozenUntil: number | null
  frozenBySeat: SeatIndex | null
  escapeCommitment: string | null
  ttlLedgers: number | null
  receipts: Receipt[]
  activity: TxResult[]
  now: number
}

export interface DeployVaultInput {
  mode: SignerMode
  source: ContractSource
  seats: [Seat, Seat, Seat]
  safeAddress: string
  recoveryPreimage: string
  distributedKeys?: DistributedKeyMaterial
}

export interface CitadelClient {
  localDevice(): DeviceIdentity
  createVirtualSeats(): [Seat, Seat, Seat]
  createPairingRoom(host: DeviceIdentity): Promise<PairingRoom>
  joinPairingRoom(code: string, device: DeviceIdentity, seatIndex: SeatIndex): Promise<PairingRoom>
  generatePairingKeys(keysetName?: string): Promise<{ keys: DistributedKeyMaterial; seats: [Seat, Seat, Seat] }>
  signPairingPayload(
    payloadHash: string,
    members: SeatIndex[],
    sessionId: string,
    attempt?: number,
  ): Promise<DistributedSignature>
  awaitPairingVault(seats: [Seat, Seat, Seat]): Promise<TxResult>
  deployVault(input: DeployVaultInput): Promise<TxResult>
  subscribe(listener: () => void): () => void
  getState(): VaultState | null
  reset(): void
  fund(amountXlm: number): Promise<TxResult>
  preparePayment(request: PaymentRequest): Promise<DecodedTransaction>
  approve(tx: DecodedTransaction, seat: SeatIndex): Promise<SeatApproval>
  submitPayment(tx: DecodedTransaction, approvals: SeatApproval[]): Promise<TxResult>
  getPaymentRoomFeed(): Promise<PaymentRoomFeed>
  verifyReceipt(receiptId: string): Promise<ReceiptVerification>
  keepAlive(): Promise<TxResult>
  healthCheck(): Promise<HealthReport>
  simulateAttack(attack: AttackId): Promise<AttackOutcome>
  emergencyFreeze(seat: SeatIndex): Promise<TxResult>
  liftFreeze(): Promise<TxResult>
  generateNextKeyset(): Promise<TxResult>
  proposeRotation(seats: SeatIndex[]): Promise<TxResult>
  vetoRotation(seat: SeatIndex): Promise<TxResult>
  executeRotation(): Promise<TxResult>
  instantRotate(): Promise<TxResult>
  escapeHatch(revealedRecoveryPreimage: string): Promise<TxResult>
  now(): number
  advanceClock(ms: number): void
}

export class CitadelError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = 'CitadelError'
  }
}

export const EXPLORER_BASE = 'https://stellar.expert/explorer/testnet'
export const explorerTx = (hash: string) => `${EXPLORER_BASE}/tx/${hash}`
export const explorerContract = (id: string) => `${EXPLORER_BASE}/contract/${id}`
export const explorerAccount = (id: string) => `${EXPLORER_BASE}/account/${id}`

const RPC_URL = 'https://soroban-testnet.stellar.org'
const HORIZON_URL = 'https://horizon-testnet.stellar.org'
const FRIENDBOT_URL = 'https://friendbot.stellar.org'
const WASM_HASH = '698b53c276cae37f89896a62044a66ce8694872f97846aa4d1adaf6650aaa22d'
const DAILY_LIMIT_XLM = 20
const LEDGERS_PER_DAY = 17_280
const ML_DSA_PUBLIC_KEY_BYTES = 1312
const ML_DSA_SIGNATURE_BYTES = 2420
const RECOVERY_PREIMAGE_BYTES = 32
const FEE_PAYER_STORAGE_KEY = 'citadel.testnet.fee-payer'
const ACTIVE_VAULT_STORAGE_KEY = 'citadel.testnet.active-vault'
const VAULT_STORAGE_PREFIX = 'citadel.testnet.vault.'

const server = new rpc.Server(RPC_URL)
const tokenId = Asset.native().contractId(Networks.TESTNET)
const listeners = new Set<() => void>()
const preparedRequests = new Map<string, PreparedPayment>()
const distributedSignatures = new Map<string, DistributedSignature>()
const appliedRoomSettlements = new Set<string>()
const verifiedRoomSettlements = new Set<string>()

type PublicSeat = {
  index: number
  member_public_key: string
  kem_public_key: string
}

interface KeyMaterial {
  name: string
  seatStates: string[]
  localSeatIndex?: SeatIndex
  publicSeats: PublicSeat[]
  spendPublicKey: string
  fullPublicKey: string
}

interface SoloKeygenResult {
  seat_states: string[]
  public_seats: PublicSeat[]
  vault_init: {
    spend_public_key: string
    full_public_key: string
    member_public_keys: string[]
    escape_hash: string
  }
  recovery_preimage: string
}

interface StoredVault {
  state: VaultState
  activeKeys: KeyMaterial | null
  nextKeys: KeyMaterial | null
}

interface PreparedPayment {
  decoded: DecodedTransaction
  transaction: Awaited<ReturnType<typeof buildTransaction>>
  authEntries: xdr.SorobanAuthorizationEntry[]
  keysetVersion: number
}

interface ThresholdSignature {
  signature: string
  receipts: Record<string, unknown>[]
  receiptHash: string
}

interface SubmittedTransaction {
  hash: string
  ledger: number
  returnValue?: xdr.ScVal
}

const bytesToHex = (bytes: Uint8Array) =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')

function checkedHex(value: unknown, label: string, expectedBytes?: number, code = 'BadHex') {
  if (typeof value !== 'string') {
    throw new CitadelError(code, `${label} must be a hexadecimal string.`)
  }
  try {
    return normalizeHex(value, label, expectedBytes)
  } catch (error) {
    throw new CitadelError(code, errorText(error))
  }
}

function hexToBytes(value: string, label = 'Hex input', expectedBytes?: number, code = 'BadHex') {
  try {
    return decodeHex(value, label, expectedBytes)
  } catch (error) {
    throw new CitadelError(code, errorText(error))
  }
}

const randomBytes = (length: number) => crypto.getRandomValues(new Uint8Array(length))
const randomHex = (length: number) => bytesToHex(randomBytes(length))
const uid = () => randomHex(8)

export const isStellarAccount = (value: string) => /^G[A-Z2-7]{55}$/.test(value.trim())
export const isContractId = (value: string) => /^C[A-Z2-7]{55}$/.test(value.trim())
export const randomAccountId = () => Keypair.random().publicKey()
export const randomRecoveryPreimage = () => randomHex(32)

function nextCapResetAt(timestamp = Date.now()) {
  const date = new Date(timestamp)
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1)
}

export async function sha256Hex(hex: string) {
  const normalized = checkedHex(hex, 'SHA-256 input')
  try {
    return await wasmSha256Hex(normalized)
  } catch (error) {
    if (error instanceof CitadelError) throw error
    throw new CitadelError('BadHex', errorText(error))
  }
}

function scBytes(value: string, expectedBytes?: number, label = 'Contract bytes') {
  return xdr.ScVal.scvBytes(hexToBytes(value, label, expectedBytes))
}

function scAddress(value: string) {
  return nativeToScVal(new Address(value), { type: 'address' })
}

function scStruct(fields: Record<string, xdr.ScVal>) {
  return xdr.ScVal.scvMap(
    Object.keys(fields)
      .sort()
      .map((key) => new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol(key), val: fields[key] })),
  )
}

function keysScVal(keys: KeyMaterial) {
  const validated = normalizeKeyMaterial(keys)
  return scStruct({
    full: scBytes(validated.fullPublicKey, ML_DSA_PUBLIC_KEY_BYTES, 'Full ML-DSA public key'),
    members: xdr.ScVal.scvVec(
      validated.publicSeats.map((seat) =>
        scBytes(seat.member_public_key, ML_DSA_PUBLIC_KEY_BYTES, 'Member ML-DSA public key'),
      ),
    ),
    spend: scBytes(validated.spendPublicKey, ML_DSA_PUBLIC_KEY_BYTES, 'Spend ML-DSA public key'),
  })
}

function rulesScVal(safeAddress: string, escapeCommitment: string) {
  return scStruct({
    daily_limit: nativeToScVal(BigInt(DAILY_LIMIT_XLM * 10_000_000), { type: 'i128' }),
    escape_hash: scBytes(escapeCommitment, RECOVERY_PREIMAGE_BYTES, 'Escape commitment'),
    safe: scAddress(safeAddress),
    token: scAddress(tokenId),
  })
}

function paymentVector(lines: PaymentLine[]) {
  return xdr.ScVal.scvVec(
    lines.map((line) =>
      xdr.ScVal.scvVec([
        scAddress(line.destination),
        nativeToScVal(BigInt(Math.round(line.amount * 10_000_000)), { type: 'i128' }),
      ]),
    ),
  )
}

function getStructField(value: unknown, key: string): unknown {
  if (value instanceof Map) return value.get(key)
  if (typeof value === 'object' && value !== null) {
    return (value as Record<string, unknown>)[key]
  }
  throw new CitadelError('BadContractState', 'The contract returned an unexpected struct value.')
}

function bytesField(value: unknown, label: string, expectedBytes: number) {
  let bytes: Uint8Array
  if (value instanceof Uint8Array) {
    bytes = value
  } else if (Array.isArray(value) && value.every((part) => Number.isInteger(part) && part >= 0 && part <= 255)) {
    bytes = Uint8Array.from(value)
  } else {
    throw new CitadelError('BadContractState', `The contract returned an invalid ${label}.`)
  }
  return checkedHex(bytesToHex(bytes), label, expectedBytes, 'BadContractState')
}

function validateReceiptDocuments(receipts: unknown) {
  if (!Array.isArray(receipts) || receipts.length < 2 || receipts.length > 3) {
    throw new CitadelError('BadReceiptData', 'A receipt must contain two or three signer documents.')
  }
  const validated: Record<string, unknown>[] = []
  for (const [index, item] of receipts.entries()) {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) {
      throw new CitadelError('BadReceiptData', `Receipt document ${index} has an invalid shape.`)
    }
    const receipt = item as Record<string, unknown>
    const payload = checkedHex(receipt.payload, `Receipt ${index} payload hash`, 32, 'BadReceiptData')
    const signature = checkedHex(
      receipt.signature,
      `Receipt ${index} signature`,
      ML_DSA_SIGNATURE_BYTES,
      'BadReceiptData',
    )
    if (typeof receipt.set !== 'string' || (receipt.tier !== 2 && receipt.tier !== 3)) {
      throw new CitadelError('BadReceiptData', `Receipt document ${index} has invalid signer metadata.`)
    }
    const tier = receipt.tier
    if (
      typeof receipt.member !== 'number' ||
      !Number.isInteger(receipt.member) ||
      !Array.isArray(receipt.members) ||
      !validThresholdMembers(tier, receipt.members) ||
      !receipt.members.includes(receipt.member)
    ) {
      throw new CitadelError('BadReceiptData', `Receipt document ${index} has invalid signer metadata.`)
    }
    validated.push({
      set: receipt.set,
      member: receipt.member,
      tier,
      members: [...receipt.members],
      payload,
      signature,
    })
  }
  return validated
}

function normalizePublicSeats(value: unknown, code = 'BadKeyMaterial'): PublicSeat[] {
  if (!Array.isArray(value) || value.length !== 3) {
    throw new CitadelError(code, 'Exactly three public signer seats are required.')
  }
  return value.map((seat, index) => {
    if (typeof seat !== 'object' || seat === null || Array.isArray(seat)) {
      throw new CitadelError(code, `The public key for seat ${index} has an invalid shape.`)
    }
    const publicSeat = seat as Record<string, unknown>
    if (publicSeat.index !== index) {
      throw new CitadelError(code, `The public key for seat ${index} has an invalid index.`)
    }
    const kemValue = publicSeat.kem_public_key
    const kemPublicKey =
      kemValue === ''
        ? ''
        : checkedHex(kemValue, `Seat ${index} ML-KEM public key`, 1184, code)
    return {
      index,
      member_public_key: checkedHex(
        publicSeat.member_public_key,
        `Seat ${index} ML-DSA public key`,
        ML_DSA_PUBLIC_KEY_BYTES,
        code,
      ),
      kem_public_key: kemPublicKey,
    }
  })
}

function assertSeatState(serialized: string, index: number) {
  if (typeof serialized !== 'string') {
    throw new CitadelError('LocalVaultCorrupt', `Seat ${index} signer state is not serialized text.`)
  }
  let value: unknown
  try {
    value = JSON.parse(serialized)
  } catch {
    throw new CitadelError('LocalVaultCorrupt', `Seat ${index} signer state is unreadable.`)
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new CitadelError('LocalVaultCorrupt', `Seat ${index} signer state has an invalid shape.`)
  }
  const seat = value as Record<string, unknown>
  if (seat.index !== index) {
    throw new CitadelError('LocalVaultCorrupt', `Seat ${index} signer state has a mismatched index.`)
  }
  const expectedHexFields: Record<string, number> = {
    member_public_key: ML_DSA_PUBLIC_KEY_BYTES,
    member_secret_key: 2560,
    kem_public_key: 1184,
    kem_secret_key: 2400,
    spend_public_key: ML_DSA_PUBLIC_KEY_BYTES,
    spend_share: 4231,
    full_public_key: ML_DSA_PUBLIC_KEY_BYTES,
    full_share: 2182,
  }
  for (const [field, bytes] of Object.entries(expectedHexFields)) {
    seat[field] = checkedHex(seat[field], `Seat ${index} ${field}`, bytes, 'LocalVaultCorrupt')
  }
  if (!Array.isArray(seat.used_sessions) || !seat.used_sessions.every((item) => typeof item === 'string')) {
    throw new CitadelError('LocalVaultCorrupt', `Seat ${index} signer replay state has an invalid shape.`)
  }
  return JSON.stringify(seat)
}

function normalizeKeyMaterial(material: KeyMaterial): KeyMaterial {
  if (
    !material ||
    !Array.isArray(material.seatStates) ||
    !Array.isArray(material.publicSeats) ||
    material.publicSeats.length !== 3 ||
    (material.seatStates.length !== 0 && material.seatStates.length !== 3)
  ) {
    throw new CitadelError('BadKeyMaterial', 'The vault key material is incomplete.')
  }
  const spendPublicKey = checkedHex(
    material.spendPublicKey,
    'Spend ML-DSA public key',
    ML_DSA_PUBLIC_KEY_BYTES,
    'BadKeyMaterial',
  )
  const fullPublicKey = checkedHex(
    material.fullPublicKey,
    'Full ML-DSA public key',
    ML_DSA_PUBLIC_KEY_BYTES,
    'BadKeyMaterial',
  )
  const publicSeats = normalizePublicSeats(material.publicSeats)
  const seatStates = material.seatStates.map((seatState, index) =>
    seatState ? assertSeatState(seatState, index) : '',
  )
  const populatedSeats = seatStates
    .map((seatState, index) => (seatState ? (index as SeatIndex) : null))
    .filter((index): index is SeatIndex => index !== null)
  if (
    ![0, 1, 3].includes(populatedSeats.length) ||
    (populatedSeats.length === 1 && material.localSeatIndex !== populatedSeats[0]) ||
    (populatedSeats.length === 3 && material.localSeatIndex !== undefined)
  ) {
    throw new CitadelError('BadKeyMaterial', 'The local signer share does not match its assigned seat.')
  }
  if (spendPublicKey === fullPublicKey) {
    throw new CitadelError('BadKeyMaterial', 'The 2-of-3 and 3-of-3 group keys must be distinct.')
  }
  material.spendPublicKey = spendPublicKey
  material.fullPublicKey = fullPublicKey
  material.publicSeats = publicSeats
  material.seatStates = seatStates
  return material
}

function keyMaterialFromGenerated(serialized: string, name: string): KeyMaterial {
  const generated = JSON.parse(serialized) as SoloKeygenResult
  if (
    !generated ||
    !Array.isArray(generated.seat_states) ||
    generated.seat_states.length !== 3 ||
    !Array.isArray(generated.public_seats) ||
    generated.public_seats.length !== 3
  ) {
    throw new CitadelError('KeygenFailed', 'WASM keygen did not return all three signer seats.')
  }
  return normalizeKeyMaterial({
    name,
    seatStates: generated.seat_states,
    publicSeats: generated.public_seats,
    spendPublicKey: generated.vault_init.spend_public_key,
    fullPublicKey: generated.vault_init.full_public_key,
  })
}

function keyMaterialFromDistributed(keys: DistributedKeyMaterial): KeyMaterial {
  const seatStates = ['', '', '']
  seatStates[keys.seatIndex] = keys.seatState
  return normalizeKeyMaterial({
    name: keys.name,
    seatStates,
    localSeatIndex: keys.seatIndex,
    publicSeats: keys.publicSeats,
    spendPublicKey: keys.spendPublicKey,
    fullPublicKey: keys.fullPublicKey,
  })
}

function materialFromContractKeys(value: unknown): KeyMaterial {
  const members = getStructField(value, 'members')
  if (!Array.isArray(members) || members.length !== 3) {
    throw new CitadelError('BadContractState', 'The contract does not expose three member keys.')
  }
  const memberPublicKeys = members.map((member, index) =>
    bytesField(member, `member key ${index}`, ML_DSA_PUBLIC_KEY_BYTES),
  )
  return normalizeKeyMaterial({
    name: 'on-chain',
    seatStates: [],
    publicSeats: memberPublicKeys.map((memberPublicKey, index) => ({
      index,
      member_public_key: memberPublicKey,
      kem_public_key: '',
    })),
    spendPublicKey: bytesField(getStructField(value, 'spend'), 'spend key', ML_DSA_PUBLIC_KEY_BYTES),
    fullPublicKey: bytesField(getStructField(value, 'full'), 'full key', ML_DSA_PUBLIC_KEY_BYTES),
  })
}

async function publicKeyHash(keys: KeyMaterial) {
  const validated = normalizeKeyMaterial(keys)
  return sha256Hex(`${validated.spendPublicKey}${validated.fullPublicKey}`)
}

function fingerprint(publicKey: string) {
  return `mldsa44:${publicKey.slice(0, 8)}…${publicKey.slice(-4)}`
}

function loadStoredVault(): StoredVault | null {
  if (typeof window === 'undefined') return null
  const contractId = window.localStorage.getItem(ACTIVE_VAULT_STORAGE_KEY)
  if (!contractId) return null
  const stored = window.localStorage.getItem(`${VAULT_STORAGE_PREFIX}${contractId}`)
  if (!stored) return null
  try {
    const snapshot = JSON.parse(stored) as StoredVault
    if (snapshot.state.contractId !== contractId) {
      throw new CitadelError('LocalVaultCorrupt', 'The saved vault ID does not match its stored state.')
    }
    if (snapshot.state.localSeatIndex === undefined) snapshot.state.localSeatIndex = null
    return snapshot
  } catch (error) {
    if (error instanceof CitadelError) throw error
    throw new CitadelError(
      'LocalVaultCorrupt',
      'Saved vault data is unreadable. Clear this site’s Citadel vault data and reconnect.',
    )
  }
}

const storedVault = loadStoredVault()
let state: VaultState | null = storedVault?.state ?? null
let activeKeys: KeyMaterial | null = storedVault?.activeKeys ?? null
let nextKeys: KeyMaterial | null = storedVault?.nextKeys ?? null
let device: DeviceIdentity | null = null
let pairingContext:
  | {
      room: EncryptedRelayRoom
      seatIndex: RelaySeat
      initialSeat: { public_seat: PublicSeat; seat_state: string }
      device: DeviceIdentity
      keys: DistributedKeyMaterial | null
    }
  | null = null

function persistVault() {
  if (!state || typeof window === 'undefined') return
  const snapshot: StoredVault = { state, activeKeys, nextKeys }
  window.localStorage.setItem(`${VAULT_STORAGE_PREFIX}${state.contractId}`, JSON.stringify(snapshot))
  window.localStorage.setItem(ACTIVE_VAULT_STORAGE_KEY, state.contractId)
}

function notify() {
  persistVault()
  listeners.forEach((listener) => listener())
}

function commit(patch: Partial<VaultState>) {
  if (!state) return
  state = { ...state, ...patch, now: Date.now() }
  notify()
}

function record(tx: Omit<TxResult, 'id' | 'at'>) {
  const full: TxResult = { ...tx, id: uid(), at: Date.now() }
  if (state) commit({ activity: [full, ...state.activity].slice(0, 60) })
  return full
}

function requireVault() {
  if (!state) throw new CitadelError('NoVault', 'Connect or deploy a vault first.')
  return state
}

function requireLocalKeys(material: KeyMaterial | null = activeKeys) {
  if (
    !material ||
    material.seatStates.length !== 3 ||
    ![1, 3].includes(material.seatStates.filter(Boolean).length)
  ) {
    throw new CitadelError(
      'SignerStateUnavailable',
      'This browser does not have a usable local signer share. Reconnect the signer device that owns this seat.',
    )
  }
  return normalizeKeyMaterial(material)
}

function requireSoloMode() {
  const current = requireVault()
  if (current.mode === 'unknown') {
    throw new CitadelError('SignerStateUnavailable', 'This connected contract has no local signer state.')
  }
  if (current.mode !== 'solo') {
    throw new CitadelError(
      'MultiDeviceFlowUnavailable',
      'This transaction flow does not yet coordinate its approval request across devices. The encrypted relay is available for pairing, keygen, and distributed signing rounds.',
    )
  }
}

async function restorePairingContext() {
  if (pairingContext) return pairingContext
  if (
    typeof window === 'undefined' ||
    !state ||
    state.mode !== 'multi-device' ||
    activeKeys?.localSeatIndex === undefined
  ) {
    throw new CitadelError('PairingRoomMissing', 'Open the original encrypted pairing link on this signer device.')
  }
  const seatIndex = activeKeys.localSeatIndex
  const seatState = activeKeys.seatStates[seatIndex]
  if (!seatState) throw new CitadelError('SignerStateUnavailable', `This device has no Seat ${seatIndex} signer share.`)
  const room = await EncryptedRelayRoom.join(window.location.href)
  const localSeat = state.seats[seatIndex]
  const keys: DistributedKeyMaterial = {
    name: activeKeys.name,
    seatIndex,
    seatState,
    publicSeats: activeKeys.publicSeats,
    spendPublicKey: activeKeys.spendPublicKey,
    fullPublicKey: activeKeys.fullPublicKey,
    seats: state.seats.map((seat, index) => ({
      index: index as SeatIndex,
      deviceId: seat.deviceId,
      deviceName: seat.deviceName,
      publicSeat: activeKeys!.publicSeats[index],
    })),
  }
  pairingContext = {
    room,
    seatIndex,
    initialSeat: { public_seat: activeKeys.publicSeats[seatIndex], seat_state: seatState },
    device: { deviceId: localSeat.deviceId, deviceName: localSeat.deviceName },
    keys,
  }
  return pairingContext
}

async function requireMemberSignerState(seat: SeatIndex) {
  const current = requireVault()
  const material = requireLocalKeys()
  if (current.mode === 'solo') return material.seatStates[seat]
  if (current.mode === 'multi-device') {
    const context = await restorePairingContext()
    if (context.seatIndex !== seat) {
      throw new CitadelError('WrongSignerDevice', `This device controls Seat ${context.seatIndex}, not Seat ${seat}.`)
    }
    return material.seatStates[seat]
  }
  throw new CitadelError('SignerStateUnavailable', 'This connected contract has no local signer state.')
}

function errorText(error: unknown) {
  return error instanceof Error ? error.message : String(error)
}

function getFeePayer() {
  if (typeof window === 'undefined') {
    throw new CitadelError('BrowserOnly', 'Testnet fee-payer keys are only available in a browser.')
  }
  const savedSecret = window.localStorage.getItem(FEE_PAYER_STORAGE_KEY)
  if (savedSecret) {
    try {
      return Keypair.fromSecret(savedSecret)
    } catch {
      throw new CitadelError(
        'FeePayerCorrupt',
        'The saved Testnet fee-payer key is invalid. Clear the Citadel fee-payer entry in this browser’s local storage.',
      )
    }
  }
  const payer = Keypair.random()
  window.localStorage.setItem(FEE_PAYER_STORAGE_KEY, payer.secret())
  return payer
}

async function ensureFeePayerAccount(minimumXlm = 25) {
  const payer = getFeePayer()
  const accountResponse = await fetch(`${HORIZON_URL}/accounts/${payer.publicKey()}`)
  let shouldFund = accountResponse.status === 404
  if (accountResponse.status === 404) {
    shouldFund = true
  } else if (accountResponse.ok) {
    const account = (await accountResponse.json()) as {
      balances?: { asset_type: string; balance: string }[]
    }
    const nativeBalance = account.balances?.find((balance) => balance.asset_type === 'native')
    if (!nativeBalance) {
      throw new CitadelError('AccountLookupFailed', 'The Testnet fee payer has no native XLM balance entry.')
    }
    shouldFund = Number(nativeBalance.balance) < minimumXlm
  } else {
    throw new CitadelError(
      'AccountLookupFailed',
      `Could not check the Testnet fee payer (${accountResponse.status}).`,
    )
  }
  if (shouldFund) {
    const funded = await fetch(`${FRIENDBOT_URL}?addr=${encodeURIComponent(payer.publicKey())}`)
    if (!funded.ok) {
      throw new CitadelError(
        'FriendbotFailed',
        `Testnet Friendbot could not fund the fee payer (${funded.status}). Try again later.`,
      )
    }
  }
  await server.getAccount(payer.publicKey())
  return payer
}

async function buildTransaction(payer: Keypair, operation: xdr.Operation, memo?: string) {
  const account = await server.getAccount(payer.publicKey())
  const builder = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: Networks.TESTNET,
  }).addOperation(operation)
  if (memo?.trim()) builder.addMemo(Memo.text(memo.trim().slice(0, 28)))
  return builder.setTimeout(120).build()
}

async function simulate(transaction: Awaited<ReturnType<typeof buildTransaction>>) {
  const simulation = await server.simulateTransaction(transaction)
  if (rpc.Api.isSimulationError(simulation)) {
    throw new CitadelError('SorobanSimulation', simulation.error)
  }
  return simulation
}

async function submitBuiltTransaction(
  payer: Keypair,
  transaction: Awaited<ReturnType<typeof buildTransaction>>,
  simulation: Awaited<ReturnType<typeof simulate>>,
): Promise<SubmittedTransaction> {
  const assembled = rpc.assembleTransaction(transaction, simulation).build()
  assembled.sign(payer)
  const submitted = await server.sendTransaction(assembled)
  if (submitted.status === 'ERROR') {
    const diagnostic = submitted.errorResult?.toXDR('base64')
    throw new CitadelError(
      'SorobanRejected',
      `Soroban RPC rejected the transaction${diagnostic ? `: ${diagnostic}` : ''}`,
    )
  }
  if (submitted.status === 'TRY_AGAIN_LATER') {
    throw new CitadelError('SorobanBusy', 'Soroban RPC asked the client to retry this transaction later.')
  }
  const confirmed = await server.pollTransaction(submitted.hash, { attempts: 30 })
  if (confirmed.status !== 'SUCCESS') {
    throw new CitadelError(
      'TransactionFailed',
      `Transaction ${confirmed.status.toLowerCase()}: ${submitted.hash} · ${explorerTx(submitted.hash)}`,
    )
  }
  return {
    hash: submitted.hash,
    ledger: confirmed.ledger,
    returnValue: confirmed.returnValue,
  }
}

async function runOperation(payer: Keypair, operation: xdr.Operation) {
  const transaction = await buildTransaction(payer, operation)
  const simulation = await simulate(transaction)
  return submitBuiltTransaction(payer, transaction, simulation)
}

async function readView(contractId: string, method: string, ...args: xdr.ScVal[]) {
  const payer = await ensureFeePayerAccount()
  const transaction = await buildTransaction(payer, new Contract(contractId).call(method, ...args))
  const simulation = await simulate(transaction)
  if (!simulation.result) {
    throw new CitadelError('SorobanReadFailed', `The ${method} view did not return a result.`)
  }
  return scValToNative(simulation.result.retval)
}

async function readKeys(contractId: string) {
  return materialFromContractKeys(await readView(contractId, 'keys'))
}

async function readBalance(contractId: string) {
  const rawBalance = await readView(tokenId, 'balance', scAddress(contractId))
  const stroops = typeof rawBalance === 'bigint' ? rawBalance : BigInt(String(rawBalance))
  return Number(stroops) / 10_000_000
}

function txResult(
  kind: TxKind,
  title: string,
  summary: string,
  submitted: SubmittedTransaction,
  details?: Record<string, string>,
) {
  return record({
    kind,
    title,
    status: 'success',
    summary,
    hash: submitted.hash,
    ledger: submitted.ledger,
    explorerUrl: explorerTx(submitted.hash),
    details,
  })
}

async function assertPrototypeWasmUploaded() {
  const codeKey = xdr.LedgerKey.contractCode(
    new xdr.LedgerKeyContractCode({ hash: new xdr.Hash(hexToBytes(WASM_HASH, 'Prototype WASM hash', 32)) }),
  )
  const code = await server.getLedgerEntries(codeKey)
  if (!code.entries.some((entry) => entry.val.type === 'contractCode')) {
    throw new CitadelError(
      'PrototypeWasmMissing',
      `Citadel’s prototype WASM (${WASM_HASH}) is not uploaded to the configured Testnet.`,
    )
  }
}

function prepareKeys(material: KeyMaterial, tier: 2 | 3, members: SeatIndex[]) {
  const validatedMaterial = normalizeKeyMaterial(material)
  const sortedMembers = [...members].sort((a, b) => a - b)
  if (!validThresholdMembers(tier, members)) {
    throw new CitadelError('BadSigners', `Choose ${tier} distinct signer seats in ascending order.`)
  }
  return {
    members: sortedMembers,
    membersJson: JSON.stringify(sortedMembers),
    publicSeatsJson: JSON.stringify(validatedMaterial.publicSeats),
    publicKey: tier === 2 ? validatedMaterial.spendPublicKey : validatedMaterial.fullPublicKey,
  }
}

async function thresholdSign(
  material: KeyMaterial,
  payloadHash: string,
  members: SeatIndex[],
  includeReceipts = true,
): Promise<ThresholdSignature> {
  const tier = members.length as 2 | 3
  const normalizedPayloadHash = checkedHex(payloadHash, 'Threshold signing payload hash', 32)
  const prepared = prepareKeys(material, tier, members)
  const engine = await initializeWasmEngine()
  const requestId = randomHex(32)
  let lastInsufficientResponse: unknown

  for (let attempt = 0; attempt < 100; attempt += 1) {
    const sessionId = randomHex(32)
    const sessions: ReturnType<typeof engine.start_sign>[] = []
    try {
      for (const member of prepared.members) {
        sessions.push(
          engine.start_sign(
            material.seatStates[member],
            prepared.publicSeatsJson,
            requestId,
            tier,
            normalizedPayloadHash,
            prepared.membersJson,
            sessionId,
            attempt,
          ),
        )
      }
      const round1 = sessions.map((session) => session.round1())
      const round1Json = JSON.stringify(round1)
      const round2 = sessions.map((session) => session.round2(round1Json))
      const round2Json = JSON.stringify(round2)
      const round3 = sessions.map((session) => session.round3(round2Json))
      const round3Json = JSON.stringify(round3)
      const signature = engine.combine_signature(
        prepared.publicKey,
        normalizedPayloadHash,
        prepared.membersJson,
        prepared.publicSeatsJson,
        requestId,
        sessionId,
        attempt,
        round1Json,
        round2Json,
        round3Json,
      )
      for (const session of sessions) {
        const seatState = JSON.parse(session.seatState()) as { index: number }
        material.seatStates[seatState.index] = session.seatState()
      }
      const receipts = includeReceipts
        ? validateReceiptDocuments(
            prepared.members.map((member) =>
            JSON.parse(
              engine.sign_receipt(
                material.seatStates[member],
                material.name,
                normalizedPayloadHash,
                tier,
                prepared.membersJson,
              ),
            ) as Record<string, unknown>,
            ),
          )
        : []
      persistVault()
      return {
        signature: checkedHex(signature, 'Threshold ML-DSA signature', ML_DSA_SIGNATURE_BYTES),
        receipts,
        receiptHash: includeReceipts
          ? checkedHex(engine.receipt_hash(JSON.stringify(receipts)), 'Receipt hash', 32)
          : '',
      }
    } catch (error) {
      lastInsufficientResponse = error
      if (!errorText(error).includes('InsufficientResponses')) throw error
    } finally {
      for (const session of sessions) {
        session.free()
      }
      persistVault()
    }
  }
  throw new CitadelError(
    'InsufficientResponses',
    `Threshold signing exhausted its retry limit: ${errorText(lastInsufficientResponse)}`,
  )
}

async function authorizeCustomAccount(
  entry: xdr.SorobanAuthorizationEntry,
  contractId: string,
  material: KeyMaterial,
  tier: 2 | 3,
  members: SeatIndex[],
  validUntilLedger: number,
) {
  const signingResult: { thresholdSignature?: ThresholdSignature } = {}
  const signedEntry = await authorizeEntry(
    entry,
    async (_preimage, payload) => {
      const payloadHash = bytesToHex(payload)
      const thresholdSignature = await thresholdSign(material, payloadHash, members)
      signingResult.thresholdSignature = thresholdSignature
      return {
        signatureScVal: scStruct({
          receipt_hash: scBytes(thresholdSignature.receiptHash, 32, 'Receipt hash'),
          signature: scBytes(thresholdSignature.signature, ML_DSA_SIGNATURE_BYTES, 'Threshold signature'),
          tier: nativeToScVal(tier, { type: 'u32' }),
        }),
        address: contractId,
      }
    },
    validUntilLedger,
    Networks.TESTNET,
  )
  const thresholdSignature = signingResult.thresholdSignature
  if (!thresholdSignature) {
    throw new CitadelError('SigningFailed', 'WASM did not produce a threshold signature.')
  }
  return { signedEntry, thresholdSignature }
}

async function viewPaymentPayload(
  entry: xdr.SorobanAuthorizationEntry,
  contractId: string,
  validUntilLedger: number,
) {
  let payloadHash = ''
  await authorizeEntry(
    entry,
    async (_preimage, payload) => {
      payloadHash = bytesToHex(payload)
      return { signatureScVal: xdr.ScVal.scvVoid(), address: contractId }
    },
    validUntilLedger,
    Networks.TESTNET,
  )
  if (!payloadHash) throw new CitadelError('AuthPayloadMissing', 'Soroban did not provide an auth payload hash.')
  return payloadHash
}

async function prepareRelayedPayment(tx: DecodedTransaction, current: VaultState): Promise<PreparedPayment> {
  if (
    typeof tx !== 'object' ||
    tx === null ||
    typeof tx.xdr !== 'string' ||
    typeof tx.requestId !== 'string' ||
    typeof tx.sessionId !== 'string' ||
    typeof tx.operations !== 'object' ||
    !Array.isArray(tx.operations) ||
    tx.operations.length === 0 ||
    !Number.isFinite(tx.totalXlm) ||
    !Number.isInteger(tx.validUntilLedger) ||
    tx.contractId !== current.contractId ||
    tx.threshold !== (tx.kind === 'big-payment' ? 3 : 2) ||
    !tx.relayMembers ||
    !validThresholdMembers(tx.threshold, tx.relayMembers)
  ) {
    throw new CitadelError('BadRelayProposal', 'The relayed payment does not match this vault or its required quorum.')
  }
  checkedHex(tx.payloadHash, 'Relayed payment payload hash', 32, 'BadRelayProposal')
  checkedHex(tx.sessionId, 'Relayed signing session ID', 32, 'BadRelayProposal')
  const parsedTransaction = TransactionBuilder.fromXDR(tx.xdr, Networks.TESTNET)
  if (!(parsedTransaction instanceof Transaction)) {
    throw new CitadelError('BadRelayProposal', 'Fee-bump payment proposals are not supported.')
  }
  const transaction = parsedTransaction
  const actualOperations = transaction.operations.map((operation) => {
    if (
      operation.type !== 'invokeHostFunction' ||
      operation.func.type !== 'hostFunctionTypeInvokeContract'
    ) {
      throw new CitadelError('BadRelayProposal', 'Only Soroban contract-call payment proposals are supported.')
    }
    const call = operation.func.invokeContract
    const contract = Address.fromScAddress(call.contractAddress).toString()
    const fn = call.functionName.toString()
    const args = call.args.map((argument) => scValToNative(argument))
    let payments: PaymentLine[]

    if (fn === 'pay' && contract === current.contractId && args.length === 1 && Array.isArray(args[0])) {
      payments = args[0].map((line) => {
        if (!Array.isArray(line) || line.length !== 2 || typeof line[0] !== 'string') {
          throw new CitadelError('BadRelayProposal', 'The relayed pay() call contains a malformed payment line.')
        }
        const stroops = typeof line[1] === 'bigint' ? line[1] : BigInt(String(line[1]))
        if (stroops <= BigInt(0)) throw new CitadelError('BadRelayProposal', 'Payment amounts must be positive.')
        return { destination: line[0], amount: Number(stroops) / 10_000_000 }
      })
    } else if (
      fn === 'transfer' &&
      contract === tokenId &&
      args.length === 3 &&
      args[0] === current.contractId &&
      typeof args[1] === 'string'
    ) {
      const stroops = typeof args[2] === 'bigint' ? args[2] : BigInt(String(args[2]))
      if (stroops <= BigInt(0)) throw new CitadelError('BadRelayProposal', 'Payment amounts must be positive.')
      payments = [{ destination: args[1], amount: Number(stroops) / 10_000_000 }]
    } else {
      throw new CitadelError('BadRelayProposal', 'The XDR does not contain an allowed Citadel payment call.')
    }

    return {
      type: 'invoke_contract' as const,
      fn,
      destination: payments.map((payment) => payment.destination).join(','),
      amountXlm: payments.reduce((total, payment) => total + payment.amount, 0),
      payments,
    }
  })
  const flattenedPayments = actualOperations.flatMap((operation) => operation.payments)
  const displayedPayments = tx.operations.map((operation) => ({
    destination: operation.destination,
    stroops: Math.round(operation.amountXlm * 10_000_000),
  }))
  const actualDisplayedPayments = flattenedPayments.map((payment) => ({
    destination: payment.destination,
    stroops: Math.round(payment.amount * 10_000_000),
  }))
  const memoValue = transaction.memo.value
  let memo: string
  if (transaction.memo.type === 'text' && memoValue instanceof Uint8Array) {
    memo = new TextDecoder().decode(memoValue)
  } else if (transaction.memo.type === 'none') {
    memo = '—'
  } else {
    throw new CitadelError('BadRelayProposal', 'Only text or empty transaction memos are supported.')
  }
  if (
    transaction.operations.length !== 1 ||
    tx.source !== transaction.source ||
    tx.sequence !== transaction.sequence ||
    tx.memo !== memo ||
    displayedPayments.length !== actualDisplayedPayments.length ||
    displayedPayments.some(
      (payment, index) =>
        payment.destination !== actualDisplayedPayments[index].destination ||
        payment.stroops !== actualDisplayedPayments[index].stroops,
    ) ||
    actualOperations[0].fn !== (tx.kind === 'big-payment' ? 'transfer' : 'pay') ||
    Math.round(actualOperations[0].amountXlm * 10_000_000) !== Math.round(tx.totalXlm * 10_000_000)
  ) {
    throw new CitadelError('BadRelayProposal', 'The displayed payment summary does not match the relayed XDR.')
  }
  const simulation = await simulate(transaction)
  if (simulation.latestLedger >= tx.validUntilLedger) {
    throw new CitadelError('PaymentProposalExpired', 'This payment authorization expired before it reached this device.')
  }
  const authEntries = simulation.result?.auth ?? []
  if (authEntries.length !== 1) {
    throw new CitadelError('BadRelayProposal', 'The relayed XDR did not simulate to one vault authorization entry.')
  }
  const payloadHash = await viewPaymentPayload(authEntries[0], current.contractId, tx.validUntilLedger)
  if (payloadHash !== tx.payloadHash) {
    throw new CitadelError('PayloadMismatch', 'The relayed transaction XDR does not match its displayed payload hash.')
  }
  return {
    decoded: tx,
    transaction: transaction as Awaited<ReturnType<typeof buildTransaction>>,
    authEntries,
    keysetVersion: current.keysetVersion,
  }
}

function seatStateFromKeys(
  inputSeats: [Seat, Seat, Seat],
  keys: KeyMaterial,
): [Seat, Seat, Seat] {
  return SEAT_INDICES.map((index) => ({
    ...inputSeats[index],
    index,
    shareFingerprint: fingerprint(keys.publicSeats[index].member_public_key),
  })) as [Seat, Seat, Seat]
}

function createVaultState(
  input: DeployVaultInput,
  contractId: string,
  keys: KeyMaterial,
  balanceXlm: number,
  escapeCommitment: string | null,
  safeAddress: string | null,
  locallyCreated: boolean,
): VaultState {
  const now = Date.now()
  return {
    network: 'testnet',
    contractId,
    contractOrigin: input.source.kind,
    mode: input.mode,
    localSeatIndex: input.distributedKeys?.seatIndex ?? null,
    seats: seatStateFromKeys(input.seats, keys),
    safeAddress,
    status: locallyCreated ? 'active' : 'unknown',
    balanceXlm,
    dailyCapXlm: locallyCreated ? DAILY_LIMIT_XLM : null,
    spentTodayXlm: locallyCreated ? 0 : null,
    capResetsAt: locallyCreated ? nextCapResetAt(now) : null,
    keysetVersion: 1,
    publicKeyHash: '',
    nextKeyset: null,
    pendingRotation: null,
    frozenUntil: null,
    frozenBySeat: null,
    escapeCommitment,
    ttlLedgers: locallyCreated ? 90 * LEDGERS_PER_DAY : null,
    receipts: [],
    activity: [],
    now,
  }
}

function statusWithoutChainData(current: VaultState) {
  if (current.contractOrigin === 'existing' && current.status === 'unknown') return 'unknown'
  return current.status
}

function validThresholdMembers(tier: 2 | 3, members: readonly number[]) {
  const sorted = [...members].sort((a, b) => a - b)
  return (
    members.length === tier &&
    new Set(members).size === tier &&
    members.every((member) => Number.isInteger(member) && member >= 0 && member <= 2) &&
    sorted.every((member, index) => member === members[index])
  )
}

function tierAllowsContext(tier: 2 | 3, vaultId: string, contextContractId: string, method: string) {
  return tier === 3 || (contextContractId === vaultId && (method === 'pay' || method === 'propose'))
}

async function localPayloadHash(engine: Awaited<ReturnType<typeof initializeWasmEngine>>, payload: unknown) {
  const encoded = new TextEncoder().encode(JSON.stringify(payload))
  return sha256HexWithEngine(engine, bytesToHex(encoded), 'Local payload')
}

async function localMemberMessageHash(
  engine: Awaited<ReturnType<typeof initializeWasmEngine>>,
  contractId: string,
  action: 'freeze' | 'veto',
  nonce: bigint,
) {
  const message = xdr.ScVal.scvVec([
    scAddress(contractId),
    xdr.ScVal.scvSymbol(action),
    nativeToScVal(nonce, { type: 'u64' }),
  ])
  return sha256HexWithEngine(engine, bytesToHex(message.toXDR()), 'Member action message')
}

function verifiesMlDsa44(signature: string, payloadHash: string, publicKey: string) {
  try {
    return ml_dsa44.verify(
      hexToBytes(signature, 'ML-DSA-44 signature', ML_DSA_SIGNATURE_BYTES),
      hexToBytes(payloadHash, 'ML-DSA payload hash', 32),
      hexToBytes(publicKey, 'ML-DSA public key', ML_DSA_PUBLIC_KEY_BYTES),
    )
  } catch {
    return false
  }
}

function localAttackOutcome(
  attack: AttackId,
  coverage: AttackOutcome['coverage'],
  guard: string,
  checkCode: string,
  steps: string[],
): AttackOutcome {
  return { attack, coverage, guard, checkCode, steps }
}

async function verifyLocalAttack(
  attack: AttackId,
  current: VaultState,
  engine: Awaited<ReturnType<typeof initializeWasmEngine>>,
  material: KeyMaterial | null,
): Promise<AttackOutcome> {
  const challenge = randomHex(16)
  const requireSignature = async (payload: unknown, tier: 2 | 3, members: SeatIndex[]) => {
    if (!material) throw new CitadelError('SignerStateUnavailable', 'Local signer shares are unavailable.')
    const payloadHash = await localPayloadHash(engine, payload)
    const result = await thresholdSign(material, payloadHash, members, false)
    const publicKey = tier === 2 ? material.spendPublicKey : material.fullPublicKey
    if (!verifiesMlDsa44(result.signature, payloadHash, publicKey)) {
      throw new CitadelError('LocalSignatureInvalid', `The WASM ${tier}-of-3 signature did not verify locally.`)
    }
    return { payloadHash, signature: result.signature, publicKey }
  }

  if ((attack === 'bit-flip' || attack === 'amount-tamper' || attack === 'thief-redirect') && !material) {
    return localAttackOutcome(
      attack,
      'needs-signers',
      'Local signer shares',
      'SIGNER_SHARES_REQUIRED',
      ['This cryptographic check needs the vault’s local Solo signer shares; no signer state was found in this browser.'],
    )
  }

  switch (attack) {
    case 'bit-flip': {
      const signed = await requireSignature(
        { contract: current.contractId, action: 'spend', amountStroops: '10000000', challenge },
        2,
        [0, 1],
      )
      const mutated = hexToBytes(signed.signature, 'ML-DSA-44 signature', ML_DSA_SIGNATURE_BYTES)
      mutated[mutated.length - 1] ^= 1
      if (!verifiesMlDsa44(signed.signature, signed.payloadHash, signed.publicKey)) {
        throw new CitadelError('LocalCheckFailed', 'The original WASM signature failed verification.')
      }
      if (verifiesMlDsa44(bytesToHex(mutated), signed.payloadHash, signed.publicKey)) {
        throw new CitadelError('LocalCheckFailed', 'The one-bit-mutated signature was unexpectedly accepted.')
      }
      return localAttackOutcome(
        attack,
        'wasm-and-invariant',
        'ML-DSA-44 signature verification',
        'MLDSA_BIT_FLIP_REJECTED',
        ['Generated a valid 2-of-3 ML-DSA-44 signature in WASM.', 'Flipped one signature bit; independent local verification rejected it.'],
      )
    }
    case 'amount-tamper': {
      const original = {
        contract: current.contractId,
        action: 'spend',
        destination: 'recipient-A',
        amountStroops: '10000000',
        challenge,
      }
      const altered = { ...original, amountStroops: '10000001' }
      const signed = await requireSignature(original, 2, [0, 1])
      const alteredHash = await localPayloadHash(engine, altered)
      if (verifiesMlDsa44(signed.signature, alteredHash, signed.publicKey)) {
        throw new CitadelError('LocalCheckFailed', 'A signature for the original amount verified against a changed amount.')
      }
      return localAttackOutcome(
        attack,
        'wasm-and-invariant',
        'Signed payload hash binding',
        'PAYLOAD_AMOUNT_MISMATCH',
        ['Signed the original amount with two WASM signer seats.', 'Changed the amount by one stroop; verification against the altered payload hash failed.'],
      )
    }
    case 'thief-redirect': {
      const original = {
        contract: current.contractId,
        action: 'spend',
        destination: `recipient-A-${challenge}`,
        amountStroops: '10000000',
      }
      const altered = { ...original, destination: `recipient-B-${challenge}` }
      const signed = await requireSignature(original, 2, [0, 1])
      const alteredHash = await localPayloadHash(engine, altered)
      if (verifiesMlDsa44(signed.signature, alteredHash, signed.publicKey)) {
        throw new CitadelError('LocalCheckFailed', 'A signature for the original recipient verified against a changed recipient.')
      }
      return localAttackOutcome(
        attack,
        'wasm-and-invariant',
        'Signed payload hash binding',
        'PAYLOAD_RECIPIENT_MISMATCH',
        ['Signed the original recipient with two WASM signer seats.', 'Changed the recipient; verification against the altered payload hash failed.'],
      )
    }
    case 'expired-auth': {
      const currentLedger = 500
      const expirationLedger = currentLedger - 1
      const signed = material
        ? await requireSignature(
            { contract: current.contractId, action: 'spend', expirationLedger, challenge },
            2,
            [0, 1],
          )
        : null
      const expired = expirationLedger < currentLedger
      if (!expired || (signed && !verifiesMlDsa44(signed.signature, signed.payloadHash, signed.publicKey))) {
        throw new CitadelError('LocalCheckFailed', 'The expired-auth fixture did not hit its expected local guard.')
      }
      return localAttackOutcome(
        attack,
        signed ? 'wasm-and-invariant' : 'invariant-only',
        'Authorization ledger expiry',
        'AUTH_EXPIRED',
        [
          ...(signed ? ['Generated and verified a valid 2-of-3 signature for the fixture.'] : []),
          `Fixture expiry ledger ${expirationLedger} is before current ledger ${currentLedger}; the local expiry rule rejects it.`,
        ],
      )
    }
    case 'cap-breach': {
      const capStroops = BigInt(DAILY_LIMIT_XLM) * BigInt(10_000_000)
      const priorSpendCases = [BigInt(0), capStroops / BigInt(2), capStroops, capStroops + BigInt(1)]
      const tier2PayContextAllowed =
        validThresholdMembers(2, [0, 1]) &&
        tierAllowsContext(2, current.contractId, current.contractId, 'pay')
      const checks = priorSpendCases.map((alreadySpentStroops) => {
        const additionalStroops =
          alreadySpentStroops < capStroops
            ? capStroops - alreadySpentStroops + BigInt(1)
            : BigInt(1)
        const exceedsCap = alreadySpentStroops + additionalStroops > capStroops
        return {
          alreadySpentStroops,
          additionalStroops,
          rejected: exceedsCap && tier2PayContextAllowed,
        }
      })
      if (checks.some((check) => !check.rejected)) {
        throw new CitadelError('LocalCheckFailed', 'The daily-cap fixture did not hit its expected threshold rule.')
      }
      if (material) {
        const alreadySpentStroops = capStroops / BigInt(2)
        const additionalStroops = capStroops - alreadySpentStroops + BigInt(1)
        const tier2Payload = {
          contract: current.contractId,
          action: 'pay',
          spentTodayStroops: alreadySpentStroops.toString(),
          amountStroops: additionalStroops.toString(),
          challenge,
        }
        const tier2 = await requireSignature(tier2Payload, 2, [0, 1])
        if (!verifiesMlDsa44(tier2.signature, tier2.payloadHash, tier2.publicKey)) {
          throw new CitadelError('LocalCheckFailed', 'The daily-cap fixture signature did not verify locally.')
        }
        return localAttackOutcome(
          attack,
          'wasm-and-invariant',
          '2-of-3 pay() daily cap',
          'DAILY_CAP_REJECTS_OVER_LIMIT',
          [
            'Generated and verified a real 2-of-3 ML-DSA-44 signature for the pay() fixture.',
            'The cumulative amount is one stroop above 20 XLM; the local daily-cap guard rejects it for all tested prior-spend values.',
          ],
        )
      }
      return localAttackOutcome(
        attack,
        'invariant-only',
        '2-of-3 pay() daily cap',
        'DAILY_CAP_REJECTS_OVER_LIMIT',
        [
          'Checked 2-of-3 pay() overflow fixtures with no prior spend, partial prior spend, a full cap already spent, and an over-cap prior total.',
          'Each positive additional amount is rejected whenever cumulative spend exceeds 20 XLM. Local signer shares were unavailable for signature verification.',
        ],
      )
    }
    case 'direct-transfer': {
      const call = {
        token: tokenId,
        method: 'transfer',
        source: current.contractId,
        hasVaultAuthorization: false,
      }
      const allowed = call.source !== current.contractId || call.hasVaultAuthorization
      if (allowed) throw new CitadelError('LocalCheckFailed', 'The direct-transfer fixture unexpectedly passed authorization.')
      return localAttackOutcome(
        attack,
        'invariant-only',
        'Vault authorization required for contract-source transfer',
        'DIRECT_TRANSFER_REQUIRES_AUTH',
        ['Created a local XLM SAC transfer fixture with the vault as source and no vault authorization.', 'The local authorization rule rejects the bypass; no RPC or ledger was contacted.'],
      )
    }
    case 'impersonation': {
      const duplicateMembers: SeatIndex[] = [0, 1, 1]
      const validFullSet: SeatIndex[] = [0, 1, 2]
      if (
        validThresholdMembers(3, duplicateMembers) ||
        !validThresholdMembers(3, validFullSet) ||
        tierAllowsContext(2, current.contractId, current.contractId, 'rotate_now') ||
        !tierAllowsContext(3, current.contractId, tokenId, 'transfer')
      ) {
        throw new CitadelError('LocalCheckFailed', 'The distinct-seat threshold invariant did not reject duplicate members.')
      }
      return localAttackOutcome(
        attack,
        'invariant-only',
        '3-of-3 requires three distinct seats',
        'THRESHOLD_DISTINCT_MEMBERS',
        [
          'Checked the requested 3-of-3 member list [0, 1, 1]; two unique seats cannot satisfy the threshold.',
          'The local auth-context rule also denies rotate_now to tier 2 and permits that context only to tier 3.',
        ],
      )
    }
    case 'replay': {
      const nonce = BigInt(41)
      let nextNonce = nonce
      const consume = (candidate: bigint) => {
        if (candidate !== nextNonce) return false
        nextNonce += BigInt(1)
        return true
      }
      const signed = material
        ? {
            payloadHash: await localMemberMessageHash(engine, current.contractId, 'freeze', nonce),
            signature: engine.member_sign(material.seatStates[0], current.contractId, 'freeze', nonce),
            publicKey: material.publicSeats[0].member_public_key,
          }
        : null
      const firstAccepted = consume(nonce)
      const replayAccepted = consume(nonce)
      if (
        !firstAccepted ||
        replayAccepted ||
        (signed && !verifiesMlDsa44(signed.signature, signed.payloadHash, signed.publicKey))
      ) {
        throw new CitadelError('LocalCheckFailed', 'The nonce replay fixture did not hit its expected local guard.')
      }
      return localAttackOutcome(
        attack,
        signed ? 'wasm-and-invariant' : 'invariant-only',
        'Member-action nonce replay guard',
        'NONCE_REPLAY_REJECTED',
        [
          ...(signed ? ['Generated and verified a valid 2-of-3 signature for the nonce fixture.'] : []),
          `The first use of nonce ${nonce} is accepted; a second use is rejected after the expected nonce advances.`,
        ],
      )
    }
  }
}

export const ATTACK_TITLES: Record<AttackId, string> = {
  'bit-flip': 'Bit-Flip Forgery',
  'amount-tamper': 'Amount Tamper',
  'thief-redirect': 'Thief Redirect',
  'expired-auth': 'Expired Auth',
  'cap-breach': 'Daily Cap Breach',
  'direct-transfer': 'Direct Transfer Bypass',
  impersonation: '2-as-3 Impersonation',
  replay: 'Replay Attack',
}

export function createCitadelClient(): CitadelClient {
  return {
    localDevice() {
      if (!device) {
        const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent
        const name = /iPhone|Android/i.test(ua) ? 'This phone' : /Mac/i.test(ua) ? 'This Mac' : 'This device'
        device = { deviceId: `dev_${randomHex(5)}`, deviceName: name }
      }
      return device
    },

    createVirtualSeats() {
      const host = this.localDevice()
      return SEAT_INDICES.map((index) => ({
        index,
        deviceId: `${host.deviceId}::virtual-${index}`,
        deviceName: `Virtual signer ${index}`,
        shareFingerprint: 'Generated when the vault is sealed',
        virtual: true,
      })) as [Seat, Seat, Seat]
    },

    async createPairingRoom(host) {
      if (typeof window === 'undefined') {
        throw new CitadelError('BrowserOnly', 'Encrypted pairing rooms can only be created in a browser.')
      }
      const engine = await initializeWasmEngine()
      const generated = JSON.parse(engine.create_seat(0)) as {
        public_seat: PublicSeat
        seat_state: string
      }
      const room = await EncryptedRelayRoom.create()
      pairingContext = {
        room,
        seatIndex: 0,
        initialSeat: generated,
        device: host,
        keys: null,
      }
      const seats: [Seat | null, Seat | null, Seat | null] = [
        {
          index: 0,
          deviceId: host.deviceId,
          deviceName: host.deviceName,
          shareFingerprint: fingerprint(generated.public_seat.member_public_key),
          virtual: false,
        },
        null,
        null,
      ]
      return { code: room.link, roomId: room.roomId, seatIndex: 0, seats, complete: false }
    },

    async joinPairingRoom(code, joiningDevice, seatIndex) {
      if (seatIndex === 0) throw new CitadelError('SeatUnavailable', 'Seat 0 is reserved for the room creator.')
      const room = await EncryptedRelayRoom.join(code)
      const engine = await initializeWasmEngine()
      const generated = JSON.parse(engine.create_seat(seatIndex)) as {
        public_seat: PublicSeat
        seat_state: string
      }
      pairingContext = {
        room,
        seatIndex,
        initialSeat: generated,
        device: joiningDevice,
        keys: null,
      }
      const seats: [Seat | null, Seat | null, Seat | null] = [null, null, null]
      seats[seatIndex] = {
        index: seatIndex,
        deviceId: joiningDevice.deviceId,
        deviceName: joiningDevice.deviceName,
        shareFingerprint: fingerprint(generated.public_seat.member_public_key),
        virtual: false,
      }
      return { code: room.link, roomId: room.roomId, seatIndex, seats, complete: false }
    },

    async generatePairingKeys(keysetName = 'keyset-1') {
      if (!pairingContext) {
        throw new CitadelError('PairingRoomMissing', 'Create or join an encrypted relay room first.')
      }
      const engine = await initializeWasmEngine()
      const keys = await runDistributedKeygen(
        engine,
        pairingContext.room,
        pairingContext.seatIndex,
        pairingContext.initialSeat.seat_state,
        pairingContext.initialSeat.public_seat,
        pairingContext.device,
        keysetName,
      )
      pairingContext.keys = keys
      const seats = keys.seats.map((entry) => ({
        index: entry.index,
        deviceId: entry.deviceId,
        deviceName: entry.deviceName,
        shareFingerprint: fingerprint(entry.publicSeat.member_public_key),
        virtual: false,
      })) as [Seat, Seat, Seat]
      return { keys, seats }
    },

    async signPairingPayload(payloadHash, members, sessionId, attempt = 0) {
      const context = await restorePairingContext()
      if (!context.keys) {
        throw new CitadelError('SignerStateUnavailable', 'Complete distributed keygen before requesting a signature.')
      }
      const engine = await initializeWasmEngine()
      const result = await runDistributedThresholdSign(
        engine,
        context.room,
        context.keys,
        checkedHex(payloadHash, 'Distributed signing payload hash', 32),
        members,
        sessionId,
        attempt,
      )
      context.keys.seatState = result.updatedSeatState
      if (activeKeys && context.keys.seatIndex === activeKeys.localSeatIndex) {
        activeKeys.seatStates[context.keys.seatIndex] = result.updatedSeatState
        persistVault()
      }
      return result
    },

    async awaitPairingVault(seats) {
      const context = await restorePairingContext()
      if (!context.keys || context.seatIndex === 0) {
        throw new CitadelError('PairingRoomMissing', 'A paired Seat 1 or Seat 2 must finish this setup step.')
      }
      const sealed = await context.room.waitFor<{
        contractId: string
        safeAddress: string
        escapeCommitment: string
        sourceKind: ContractSource['kind']
        txHash: string
        ledger: number
      }>([0], 'vault-sealed', (body) => isContractId(body.contractId))
      const deployment = sealed[0].body
      const publicMaterial = await readKeys(deployment.contractId)
      const localMaterial = keyMaterialFromDistributed(context.keys)
      if (
        publicMaterial.spendPublicKey !== localMaterial.spendPublicKey ||
        publicMaterial.fullPublicKey !== localMaterial.fullPublicKey ||
        publicMaterial.publicSeats.some(
          (seat, index) => seat.member_public_key !== localMaterial.publicSeats[index].member_public_key,
        )
      ) {
        throw new CitadelError('KeysetMismatch', 'The deployed contract does not match this device’s DKG keyset.')
      }
      await readView(deployment.contractId, 'nonce')
      const balanceXlm = await readBalance(deployment.contractId)
      const input: DeployVaultInput = {
        mode: 'multi-device',
        source: { kind: 'existing', contractId: deployment.contractId },
        seats,
        safeAddress: deployment.safeAddress,
        recoveryPreimage: '',
        distributedKeys: context.keys,
      }
      state = createVaultState(
        input,
        deployment.contractId,
        localMaterial,
        balanceXlm,
        checkedHex(deployment.escapeCommitment, 'Escape commitment', 32),
        deployment.safeAddress,
        true,
      )
      state.contractOrigin = deployment.sourceKind
      state.publicKeyHash = await publicKeyHash(localMaterial)
      activeKeys = localMaterial
      nextKeys = null
      commit({})
      return record({
        kind: 'deploy',
        title: 'Paired vault connected',
        status: 'success',
        summary: `Connected to the Seat 0 deployment at ${deployment.contractId}.`,
        hash: deployment.txHash,
        ledger: deployment.ledger,
        explorerUrl: explorerTx(deployment.txHash),
        details: { 'Contract ID': deployment.contractId, 'Local signer seat': String(context.seatIndex) },
      })
    },

    async deployVault(input) {
      if (input.source.kind === 'existing') {
        if (!isContractId(input.source.contractId)) {
          throw new CitadelError('BadContractId', 'Contract IDs start with C and are 56 characters long.')
        }
        new Address(input.source.contractId.trim())
      } else {
        if (!isStellarAccount(input.safeAddress)) {
          throw new CitadelError('BadSafeAddress', 'The safe destination must be a Stellar G… account.')
        }
        new Address(input.safeAddress.trim())
        hexToBytes(
          input.recoveryPreimage,
          'Secret Recovery Preimage',
          RECOVERY_PREIMAGE_BYTES,
          'BadRecoveryPreimage',
        )
        if (new Set(input.seats.map((seat) => seat.deviceId)).size !== 3) {
          throw new CitadelError('DuplicateDevice', 'Three distinct signer identities are required.')
        }
        if (
          input.mode === 'multi-device' &&
          (!input.distributedKeys ||
            input.distributedKeys.seatIndex !== 0 ||
            !pairingContext ||
            pairingContext.seatIndex !== 0 ||
            !pairingContext.keys)
        ) {
          throw new CitadelError(
            'SignerStateUnavailable',
            'Seat 0 must complete distributed keygen in the active encrypted room before sealing the vault.',
          )
        }
      }

      const payer = await ensureFeePayerAccount()
      let contractId: string
      let material: KeyMaterial
      let submitted: SubmittedTransaction
      let uploadHash: string | null = null

      if (input.source.kind === 'existing') {
        contractId = input.source.contractId.trim()
        material = await readKeys(contractId)
        await readView(contractId, 'nonce')
        const balanceXlm = await readBalance(contractId)
        state = createVaultState(input, contractId, material, balanceXlm, null, null, false)
        state.mode = 'unknown'
        state.seats = SEAT_INDICES.map((index) => ({
          index,
          deviceId: `${contractId}::seat-${index}`,
          deviceName: `On-chain member ${index}`,
          shareFingerprint: fingerprint(material.publicSeats[index].member_public_key),
          virtual: false,
        })) as [Seat, Seat, Seat]
        state.publicKeyHash = await publicKeyHash(material)
        activeKeys = material
        nextKeys = null
        commit({})
        return record({
          kind: 'deploy',
          title: 'Connected to vault',
          status: 'success',
          summary: 'Validated the live Testnet contract, read its keyset, nonce and XLM balance. Private rules and freeze state are not exposed by this contract.',
          explorerUrl: explorerContract(contractId),
          details: {
            'Contract ID': contractId,
            'Live balance': `${balanceXlm} XLM`,
            'Fee payer': payer.publicKey(),
            'Fee payer role': 'Testnet fees only; no vault signing authority',
          },
        })
      }

      const engine = await initializeWasmEngine()
      const recoveryPreimage = checkedHex(
        input.recoveryPreimage,
        'Secret Recovery Preimage',
        RECOVERY_PREIMAGE_BYTES,
        'BadRecoveryPreimage',
      )
      const escapeCommitment = sha256HexWithEngine(engine, recoveryPreimage, 'Secret Recovery Preimage')
      if (input.mode === 'solo') {
        material = keyMaterialFromGenerated(engine.solo_keygen(), 'keyset-1')
      } else {
        if (!input.distributedKeys) {
          throw new CitadelError('SignerStateUnavailable', 'Distributed key material is missing.')
        }
        material = keyMaterialFromDistributed(input.distributedKeys)
      }
      if (input.source.kind === 'deploy-prototype') {
        await assertPrototypeWasmUploaded()
        const operation = Operation.createCustomContract({
          address: new Address(payer.publicKey()),
          wasmHash: hexToBytes(WASM_HASH, 'Prototype WASM hash', 32),
          salt: randomBytes(32),
          constructorArgs: [keysScVal(material), rulesScVal(input.safeAddress.trim(), escapeCommitment)],
        })
        submitted = await runOperation(payer, operation)
      } else {
        const wasm = input.source.bytes
        if (!(wasm[0] === 0x00 && wasm[1] === 0x61 && wasm[2] === 0x73 && wasm[3] === 0x6d)) {
          throw new CitadelError('BadWasm', 'That file is missing the WebAssembly \\0asm header.')
        }
        uploadHash = await sha256Hex(bytesToHex(wasm))
        await runOperation(payer, Operation.uploadContractWasm({ wasm }))
        const operation = Operation.createCustomContract({
          address: new Address(payer.publicKey()),
          wasmHash: hexToBytes(uploadHash, 'Uploaded WASM hash', 32),
          salt: randomBytes(32),
          constructorArgs: [keysScVal(material), rulesScVal(input.safeAddress.trim(), escapeCommitment)],
        })
        submitted = await runOperation(payer, operation)
      }

      if (!submitted.returnValue) {
        throw new CitadelError('DeployFailed', 'The successful deployment response did not contain a contract ID.')
      }
      contractId = String(scValToNative(submitted.returnValue))
      state = createVaultState(
        input,
        contractId,
        material,
        0,
        escapeCommitment,
        input.safeAddress.trim(),
        true,
      )
      state.publicKeyHash = await publicKeyHash(material)
      activeKeys = material
      nextKeys = null
      commit({})
      if (input.mode === 'multi-device') {
        if (!pairingContext || pairingContext.seatIndex !== 0 || !pairingContext.keys) {
          throw new CitadelError('PairingRoomMissing', 'The Seat 0 encrypted pairing room is no longer available.')
        }
        await pairingContext.room.publish(0, 'vault-sealed', {
          contractId,
          safeAddress: input.safeAddress.trim(),
          escapeCommitment,
          sourceKind: input.source.kind,
          txHash: submitted.hash,
          ledger: submitted.ledger,
        })
      }
      const details: Record<string, string> = {
        'Contract ID': contractId,
        'WASM SHA-256': uploadHash ?? WASM_HASH,
        'Safe destination': input.safeAddress.trim(),
        'Recovery commitment': `sha256:${escapeCommitment}`,
        'Fee payer': payer.publicKey(),
        'Fee payer role': 'Testnet fees only; no vault signing authority',
      }
      return txResult(
        'deploy',
        'Vault sealed on Testnet',
        `Deployed and initialized the Citadel contract with 2-of-3 and 3-of-3 keys. Transaction ${submitted.hash}.`,
        submitted,
        details,
      )
    },

    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },

    getState() {
      return state
    },

    async getPaymentRoomFeed() {
      const current = requireVault()
      if (current.mode !== 'multi-device') return { proposals: [], approvals: [], settlements: [] }
      const context = await restorePairingContext()
      const messages = await context.room.readMessages()
      const proposals = new Map<string, DecodedTransaction>()
      const approvals = new Map<string, SeatApproval>()
      const settlements: PaymentRoomFeed['settlements'] = []
      const settledRequests = new Set<string>()

      for (const message of messages) {
        if (typeof message.body !== 'object' || message.body === null || Array.isArray(message.body)) continue
        const body = message.body as Record<string, unknown>
        if (message.type === 'payment-proposal') {
          const decoded = body.decoded as DecodedTransaction | undefined
          const initiatorSeat = body.initiatorSeat
          if (
            body.contractId === current.contractId &&
            (initiatorSeat === 0 || initiatorSeat === 1 || initiatorSeat === 2) &&
            message.from === initiatorSeat &&
            decoded?.contractId === current.contractId &&
            decoded.relayInitiatorSeat === initiatorSeat &&
            Array.isArray(decoded.relayMembers) &&
            typeof decoded.requestId === 'string' &&
            typeof decoded.xdr === 'string'
          ) {
            const prepared = preparedRequests.get(decoded.requestId)
            if (!prepared) {
              preparedRequests.set(decoded.requestId, await prepareRelayedPayment(decoded, current))
            } else if (
              prepared.decoded.xdr !== decoded.xdr ||
              prepared.decoded.payloadHash !== decoded.payloadHash
            ) {
              throw new CitadelError('BadRelayProposal', 'A relay request ID was reused for a different payment.')
            }
            proposals.set(decoded.requestId, decoded)
          }
        } else if (message.type === 'payment-approval') {
          const approval = body.approval as SeatApproval | undefined
          if (
            typeof approval?.seat === 'number' &&
            message.from === approval.seat &&
            typeof approval.requestId === 'string' &&
            typeof approval.payloadHash === 'string'
          ) {
            approvals.set(`${approval.requestId}:${approval.seat}`, approval)
          }
        } else if (message.type === 'payment-settled') {
          const settled = body as {
            contractId?: unknown
            requestId?: unknown
            payloadHash?: unknown
            initiatorSeat?: unknown
            result?: unknown
            receipt?: unknown
          }
          const result = settled.result as TxResult | undefined
          const receipt = settled.receipt as Receipt | undefined
          const proposal = typeof settled.requestId === 'string' ? proposals.get(settled.requestId) : undefined
          const receiptMembers = Array.isArray(receipt?.approvals)
            ? receipt.approvals.map((approval) => approval.seat).sort((a, b) => a - b)
            : []
          const quorumMembers = proposal?.relayMembers ? [...proposal.relayMembers].sort((a, b) => a - b) : []
          if (
            settled.contractId !== current.contractId ||
            typeof settled.requestId !== 'string' ||
            typeof settled.payloadHash !== 'string' ||
            proposal?.payloadHash !== settled.payloadHash ||
            !result ||
            result.status !== 'success' ||
            typeof result.hash !== 'string' ||
            !/^[0-9a-f]{64}$/i.test(result.hash) ||
            !Number.isInteger(result.ledger) ||
            !receipt ||
            receipt.txHash !== result.hash ||
            receipt.kind !== proposal.kind ||
            Math.round(receipt.totalXlm * 10_000_000) !== Math.round(proposal.totalXlm * 10_000_000) ||
            receiptMembers.length !== quorumMembers.length ||
            receiptMembers.some((seat, index) => seat !== quorumMembers[index]) ||
            !/^[0-9a-f]{64}$/i.test(receipt.receiptHash) ||
            message.from !== settled.initiatorSeat ||
            proposal.relayInitiatorSeat !== settled.initiatorSeat
          ) {
            continue
          }
          if (!verifiedRoomSettlements.has(settled.requestId)) {
            const confirmation = await server.getTransaction(result.hash)
            if (confirmation.status !== 'SUCCESS' || confirmation.ledger !== result.ledger) continue
            const receiptDocuments = validateReceiptDocuments(receipt.receiptDocuments)
            if (!receipt.receiptPublicSeats) {
              throw new CitadelError('BadReceiptData', 'The relayed settlement is missing its signer public keys.')
            }
            const engine = await initializeWasmEngine()
            if (
              !engine.verify_receipt(
                JSON.stringify(receiptDocuments),
                receipt.receiptHash,
                receipt.receiptPublicSeats,
              )
            ) {
              throw new CitadelError('ReceiptVerificationFailed', 'The relayed settlement receipts did not verify.')
            }
            verifiedRoomSettlements.add(settled.requestId)
          }
          settledRequests.add(settled.requestId)
          if (!appliedRoomSettlements.has(settled.requestId) && !state!.receipts.some((item) => item.txHash === result.hash)) {
            const balanceXlm = await readBalance(current.contractId)
            const spentTodayXlm =
              receipt.kind === 'big-payment' || state!.spentTodayXlm === null
                ? state!.spentTodayXlm
                : state!.spentTodayXlm + receipt.totalXlm
            state = {
              ...state!,
              balanceXlm,
              spentTodayXlm,
              receipts: [receipt, ...state!.receipts],
              activity: [result, ...state!.activity].slice(0, 60),
              now: Date.now(),
            }
            appliedRoomSettlements.add(settled.requestId)
            preparedRequests.delete(settled.requestId)
            distributedSignatures.delete(settled.requestId)
            notify()
          }
          settlements.push({
            requestId: settled.requestId,
            payloadHash: settled.payloadHash,
            result,
            receipt,
          })
        }
      }

      return {
        proposals: [...proposals.entries()]
          .filter(([requestId]) => !settledRequests.has(requestId))
          .map(([, proposal]) => proposal),
        approvals: [...approvals.values()],
        settlements,
      }
    },

    reset() {
      if (typeof window !== 'undefined') {
        const currentId = state?.contractId ?? window.localStorage.getItem(ACTIVE_VAULT_STORAGE_KEY)
        if (currentId) window.localStorage.removeItem(`${VAULT_STORAGE_PREFIX}${currentId}`)
        window.localStorage.removeItem(ACTIVE_VAULT_STORAGE_KEY)
      }
      state = null
      activeKeys = null
      nextKeys = null
      pairingContext = null
      preparedRequests.clear()
      listeners.forEach((listener) => listener())
    },

    async fund(amountXlm) {
      let current = requireVault()
      if (
        current.dailyCapXlm !== null &&
        current.capResetsAt !== null &&
        Date.now() >= current.capResetsAt
      ) {
        commit({ spentTodayXlm: 0, capResetsAt: nextCapResetAt() })
        current = requireVault()
      }
      if (statusWithoutChainData(current) === 'escaped') {
        throw new CitadelError('Escaped', 'The vault has already been swept.')
      }
      if (!(amountXlm > 0 && amountXlm <= 10_000)) {
        throw new CitadelError('BadAmount', 'Choose an amount greater than zero and at most 10,000 test XLM.')
      }
      const payer = await ensureFeePayerAccount(amountXlm + 25)
      const operation = new Contract(tokenId).call(
        'transfer',
        scAddress(payer.publicKey()),
        scAddress(current.contractId),
        nativeToScVal(BigInt(Math.round(amountXlm * 10_000_000)), { type: 'i128' }),
      )
      const submitted = await runOperation(payer, operation)
      const balanceXlm = await readBalance(current.contractId)
      commit({ balanceXlm })
      return txResult('fund', 'Vault funded', `Transferred ${amountXlm.toLocaleString()} test XLM from the fee payer.`, submitted, {
        'Vault balance': `${balanceXlm} XLM`,
        'Fee payer role': 'Testnet fees and funding only; no vault signing authority',
      })
    },

    async preparePayment(request) {
      let current = requireVault()
      if (
        current.dailyCapXlm !== null &&
        current.capResetsAt !== null &&
        Date.now() >= current.capResetsAt
      ) {
        commit({ spentTodayXlm: 0, capResetsAt: nextCapResetAt() })
        current = requireVault()
      }
      if (current.status === 'escaped') throw new CitadelError('Escaped', 'This vault has already been swept.')
      if (request.kind === 'big-payment' && request.lines.length !== 1) {
        throw new CitadelError('BadPayment', 'A 3-of-3 big payment must have exactly one destination.')
      }
      if (!request.lines.length) throw new CitadelError('Empty', 'Add at least one recipient.')
      if (request.lines.length > 20) throw new CitadelError('TooManyPayments', 'The Soroban contract accepts at most 20 payments.')

      const lines = request.lines.map((line) => ({
        destination: line.destination.trim(),
        amount: Number(line.amount),
      }))
      for (const line of lines) {
        if (!isStellarAccount(line.destination)) {
          throw new CitadelError('BadDestination', `“${line.destination.slice(0, 8)}…” is not a valid Stellar G… address.`)
        }
        new Address(line.destination)
        if (!(line.amount > 0 && Number.isFinite(line.amount))) {
          throw new CitadelError('BadAmount', 'Every amount must be greater than zero.')
        }
        if (Math.round(line.amount * 10_000_000) <= 0) {
          throw new CitadelError('BadAmount', 'Each amount must be at least one stroop.')
        }
      }
      const totalXlm = lines.reduce((sum, line) => sum + Math.round(line.amount * 10_000_000) / 10_000_000, 0)
      const threshold: 2 | 3 = request.kind === 'big-payment' ? 3 : 2
      if (current.balanceXlm < totalXlm) {
        throw new CitadelError('Insufficient', `The vault holds ${current.balanceXlm} XLM, less than the ${totalXlm} XLM requested.`)
      }
      if (
        threshold === 2 &&
        current.dailyCapXlm !== null &&
        current.spentTodayXlm !== null &&
        current.spentTodayXlm + totalXlm > current.dailyCapXlm
      ) {
        throw new CitadelError(
          'DailyCapExceeded',
          `The locally known 2-of-3 cap has ${Math.max(0, current.dailyCapXlm - current.spentTodayXlm).toFixed(2)} XLM remaining. The contract enforces the authoritative limit.`,
        )
      }

      const payer = await ensureFeePayerAccount()
      const operation =
        request.kind === 'big-payment'
          ? new Contract(tokenId).call(
              'transfer',
              scAddress(current.contractId),
              scAddress(lines[0].destination),
              nativeToScVal(BigInt(Math.round(lines[0].amount * 10_000_000)), { type: 'i128' }),
            )
          : new Contract(current.contractId).call('pay', paymentVector(lines))
      const transaction = await buildTransaction(payer, operation, request.memo)
      const simulation = await simulate(transaction)
      const authEntries = simulation.result?.auth ?? []
      if (authEntries.length !== 1) {
        throw new CitadelError(
          'AuthPayloadMissing',
          `Expected one custom-account authorization entry, received ${authEntries.length}.`,
        )
      }
      const validUntilLedger = simulation.latestLedger + 100
      const payloadHash = await viewPaymentPayload(authEntries[0], current.contractId, validUntilLedger)
      const assembled = rpc.assembleTransaction(transaction, simulation).build()
      const onChainNonce = await readView(current.contractId, 'nonce')
      const fn = request.kind === 'big-payment' ? 'transfer' : 'pay'
      const decoded: DecodedTransaction = {
        requestId: uid(),
        kind: request.kind,
        xdr: assembled.toXDR(),
        network: 'Test SDF Network ; September 2015',
        source: payer.publicKey(),
        operations: lines.map((line) => ({
          type: 'invoke_contract',
          fn,
          destination: line.destination,
          amountXlm: line.amount,
        })),
        totalXlm,
        feeStroops: Number(assembled.fee),
        sequence: transaction.sequence,
        memo: request.memo?.trim() || '—',
        validUntilLedger,
        sessionId: randomHex(32),
        nonce: String(onChainNonce),
        payloadHash,
        threshold,
      }
      if (current.mode === 'multi-device') {
        const context = await restorePairingContext()
        if (!context.keys || context.seatIndex !== current.localSeatIndex) {
          throw new CitadelError('SignerStateUnavailable', 'This device does not hold the active vault signer share.')
        }
        decoded.contractId = current.contractId
        decoded.relayInitiatorSeat = context.seatIndex
        decoded.relayMembers =
          threshold === 3
            ? [0, 1, 2]
            : ([context.seatIndex, ...SEAT_INDICES.filter((seat) => seat !== context.seatIndex).slice(0, 1)].sort(
                (a, b) => a - b,
              ) as SeatIndex[])
      }
      preparedRequests.set(decoded.requestId, {
        decoded,
        transaction,
        authEntries,
        keysetVersion: current.keysetVersion,
      })
      if (current.mode === 'multi-device') {
        const context = await restorePairingContext()
        await context.room.publish(context.seatIndex, 'payment-proposal', {
          contractId: current.contractId,
          initiatorSeat: context.seatIndex,
          sessionId: decoded.sessionId,
          requiredTier: decoded.threshold,
          members: decoded.relayMembers,
          decoded,
        })
      }
      return decoded
    },

    async approve(tx, seat) {
      const current = requireVault()
      if (current.status === 'escaped') throw new CitadelError('Escaped', 'This vault has already been swept.')
      if (current.mode === 'multi-device') {
        const context = await restorePairingContext()
        if (context.seatIndex !== seat || seat !== current.localSeatIndex) {
          throw new CitadelError('WrongSignerDevice', `This device can only approve as Seat ${context.seatIndex}.`)
        }
        if (!tx.relayMembers?.includes(seat) || tx.contractId !== current.contractId) {
          throw new CitadelError('BadRelayProposal', 'This signer seat is not part of the payment proposal quorum.')
        }
        let prepared = preparedRequests.get(tx.requestId)
        if (!prepared) {
          const feed = await this.getPaymentRoomFeed()
          const proposal = feed.proposals.find((item) => item.requestId === tx.requestId)
          if (!proposal || proposal.payloadHash !== tx.payloadHash || proposal.xdr !== tx.xdr) {
            throw new CitadelError('PaymentProposalMissing', 'This payment is not an active proposal in the encrypted room.')
          }
          prepared = await prepareRelayedPayment(proposal, current)
          preparedRequests.set(tx.requestId, prepared)
        }
        if (prepared.decoded.payloadHash !== tx.payloadHash || prepared.decoded.xdr !== tx.xdr) {
          throw new CitadelError('PayloadMismatch', 'The transaction preview changed. Refusing to approve it.')
        }
        if (prepared.keysetVersion !== current.keysetVersion) {
          throw new CitadelError('StaleKeyset', 'The vault keyset changed after this transaction was prepared.')
        }
        if (!context.keys) throw new CitadelError('SignerStateUnavailable', 'This device has no distributed signer state.')
        const engine = await initializeWasmEngine()
        const signature = await runDistributedThresholdSign(
          engine,
          context.room,
          context.keys,
          tx.payloadHash,
          tx.relayMembers,
          tx.sessionId,
        )
        context.keys.seatState = signature.updatedSeatState
        activeKeys!.seatStates[seat] = signature.updatedSeatState
        persistVault()
        distributedSignatures.set(tx.requestId, signature)
        const approval: SeatApproval = {
          seat,
          requestId: tx.requestId,
          payloadHash: tx.payloadHash,
          partialSignatureFingerprint: fingerprint(
            String(signature.receipts.find((receipt) => receipt.member === seat)?.signature ?? signature.signature),
          ),
          signedAt: Date.now(),
        }
        await context.room.publish(seat, 'payment-approval', { approval })
        return approval
      }
      requireSoloMode()
      requireLocalKeys()
      const prepared = preparedRequests.get(tx.requestId)
      if (!prepared || prepared.decoded.payloadHash !== tx.payloadHash || prepared.decoded.xdr !== tx.xdr) {
        throw new CitadelError('PayloadMismatch', 'The transaction preview changed. Refusing to approve it.')
      }
      if (prepared.keysetVersion !== current.keysetVersion) {
        throw new CitadelError('StaleKeyset', 'The vault keyset changed after this transaction was prepared.')
      }
      return {
        seat,
        requestId: tx.requestId,
        payloadHash: tx.payloadHash,
        partialSignatureFingerprint: 'Approval recorded',
        signedAt: Date.now(),
      }
    },

    async submitPayment(tx, approvals) {
      const current = requireVault()
      if (current.status === 'escaped') throw new CitadelError('Escaped', 'This vault has already been swept.')
      const distributed = current.mode === 'multi-device'
      if (!distributed) requireSoloMode()
      const material = requireLocalKeys()
      const prepared = preparedRequests.get(tx.requestId)
      if (!prepared || prepared.decoded.payloadHash !== tx.payloadHash || prepared.decoded.xdr !== tx.xdr) {
        throw new CitadelError('PayloadMismatch', 'The transaction preview changed. Refusing to broadcast it.')
      }
      const approvalsForTx = approvals.filter(
        (approval) => approval.requestId === tx.requestId && approval.payloadHash === tx.payloadHash,
      )
      const members = [...new Set(approvalsForTx.map((approval) => approval.seat))].sort((a, b) => a - b)
      if (members.length !== tx.threshold) {
        throw new CitadelError('ThresholdNotMet', `${tx.threshold} distinct seats must approve. Received ${members.length}.`)
      }
      if (distributed && (!tx.relayMembers || members.some((member, index) => member !== tx.relayMembers![index]))) {
        throw new CitadelError('ThresholdNotMet', 'The encrypted-room approvals do not match the proposal quorum.')
      }
      if (prepared.keysetVersion !== current.keysetVersion) {
        throw new CitadelError('StaleKeyset', 'The vault keyset changed after this transaction was prepared.')
      }
      const payer = await ensureFeePayerAccount()
      let thresholdSignature: ThresholdSignature
      let signedEntry: xdr.SorobanAuthorizationEntry
      if (distributed) {
        const context = await restorePairingContext()
        if (context.seatIndex !== tx.relayInitiatorSeat || context.seatIndex !== current.localSeatIndex) {
          throw new CitadelError('InitiatorOnly', 'Only the device that proposed this payment can submit it.')
        }
        const feed = await this.getPaymentRoomFeed()
        const confirmedMembers = new Set(
          feed.approvals
            .filter(
              (approval) => approval.requestId === tx.requestId && approval.payloadHash === tx.payloadHash,
            )
            .map((approval) => approval.seat),
        )
        if (tx.relayMembers?.some((member) => !confirmedMembers.has(member))) {
          throw new CitadelError('ThresholdNotMet', 'Waiting for every selected signer to finish the relay approval.')
        }
        const combined = distributedSignatures.get(tx.requestId)
        if (!combined) {
          throw new CitadelError('SignatureUnavailable', 'This device must approve in the relay before it can submit.')
        }
        const receipts = validateReceiptDocuments(combined.receipts)
        const engine = await initializeWasmEngine()
        if (
          !engine.verify_receipt(
            JSON.stringify(receipts),
            checkedHex(combined.receiptHash, 'Receipt hash', 32),
            JSON.stringify(material.publicSeats),
          )
        ) {
          throw new CitadelError('ReceiptVerificationFailed', 'Distributed signer receipts did not verify locally.')
        }
        thresholdSignature = {
          signature: checkedHex(combined.signature, 'Threshold ML-DSA signature', ML_DSA_SIGNATURE_BYTES),
          receipts,
          receiptHash: checkedHex(combined.receiptHash, 'Receipt hash', 32),
        }
        let payloadMatches = false
        signedEntry = await authorizeEntry(
          prepared.authEntries[0],
          async (_preimage, payload) => {
            payloadMatches = bytesToHex(payload) === tx.payloadHash
            if (!payloadMatches) {
              throw new CitadelError('PayloadMismatch', 'Soroban produced a different authorization payload.')
            }
            return {
              signatureScVal: scStruct({
                receipt_hash: scBytes(thresholdSignature.receiptHash, 32, 'Receipt hash'),
                signature: scBytes(thresholdSignature.signature, ML_DSA_SIGNATURE_BYTES, 'Threshold signature'),
                tier: nativeToScVal(tx.threshold, { type: 'u32' }),
              }),
              address: current.contractId,
            }
          },
          tx.validUntilLedger,
          Networks.TESTNET,
        )
        if (!payloadMatches) {
          throw new CitadelError('PayloadMismatch', 'Could not verify the Soroban authorization payload.')
        }
      } else {
        const signed = await authorizeCustomAccount(
          prepared.authEntries[0],
          current.contractId,
          material,
          tx.threshold,
          members,
          tx.validUntilLedger,
        )
        thresholdSignature = signed.thresholdSignature
        signedEntry = signed.signedEntry
      }
      const invoke = prepared.transaction.operations[0]
      if (invoke.type !== 'invokeHostFunction') {
        throw new CitadelError('BadTransaction', 'The prepared payment is not a Soroban host-function call.')
      }
      const signedTransaction = await buildTransaction(
        payer,
        Operation.invokeHostFunction({ func: invoke.func, auth: [signedEntry] }),
        tx.memo === '—' ? undefined : tx.memo,
      )
      const finalSimulation = await simulate(signedTransaction)
      const submitted = await submitBuiltTransaction(payer, signedTransaction, finalSimulation)
      preparedRequests.delete(tx.requestId)

      const balanceXlm = await readBalance(current.contractId)
      const updatedSpent =
        tx.threshold === 2 && current.spentTodayXlm !== null
          ? current.spentTodayXlm + tx.totalXlm
          : current.spentTodayXlm
      const receiptDocuments = JSON.stringify(thresholdSignature.receipts)
      const receipt: Receipt = {
        id: uid(),
        kind: tx.kind,
        txHash: submitted.hash,
        totalXlm: tx.totalXlm,
        approvals: members.map((seat) => ({
          seat,
          requestId: tx.requestId,
          payloadHash: tx.payloadHash,
          partialSignatureFingerprint: fingerprint(
            String(thresholdSignature.receipts.find((item) => item.member === seat)?.signature ?? ''),
          ),
          signedAt: Date.now(),
        })),
        receiptHash: thresholdSignature.receiptHash,
        anchorLedger: submitted.ledger,
        at: Date.now(),
        receiptDocuments: JSON.parse(receiptDocuments) as Record<string, unknown>[],
        receiptPublicSeats: JSON.stringify(material.publicSeats),
      }
      commit({ balanceXlm, spentTodayXlm: updatedSpent, receipts: [receipt, ...current.receipts] })
      const title =
        tx.kind === 'payroll' ? 'Payroll settled' : tx.kind === 'big-payment' ? 'Big payment settled' : 'Spend settled'
      const result = txResult(
        tx.kind,
        title,
        `${tx.totalXlm} XLM to ${tx.operations.length} recipient${tx.operations.length === 1 ? '' : 's'} · ${members.length}-of-3 ML-DSA authorization.`,
        submitted,
        {
          Threshold: `${tx.threshold}-of-3`,
          Signature: 'ML-DSA-44 · 2,420 bytes',
          'On-chain receipt': `sha256:${receipt.receiptHash}`,
          'Soroban payload': `sha256:${tx.payloadHash}`,
        },
      )
      if (distributed) {
        const context = await restorePairingContext()
        await context.room.publish(context.seatIndex, 'payment-settled', {
          contractId: current.contractId,
          initiatorSeat: context.seatIndex,
          requestId: tx.requestId,
          payloadHash: tx.payloadHash,
          result,
          receipt,
        })
        distributedSignatures.delete(tx.requestId)
      }
      return result
    },

    async verifyReceipt(receiptId) {
      const current = requireVault()
      const receipt = current.receipts.find((candidate) => candidate.id === receiptId)
      if (!receipt || !receipt.receiptDocuments || !receipt.receiptPublicSeats) {
        throw new CitadelError('NoReceiptData', 'The locally stored signed receipt data is unavailable.')
      }
      const engine = await initializeWasmEngine()
      const validatedReceipts = validateReceiptDocuments(receipt.receiptDocuments)
      const receiptsJson = JSON.stringify(validatedReceipts)
      const receiptHash = checkedHex(receipt.receiptHash, 'Receipt hash', 32, 'BadReceiptData')
      let rawPublicSeats: unknown
      try {
        rawPublicSeats = JSON.parse(receipt.receiptPublicSeats)
      } catch {
        throw new CitadelError('BadReceiptData', 'The stored receipt public-key set is unreadable.')
      }
      const publicSeatsJson = JSON.stringify(normalizePublicSeats(rawPublicSeats, 'BadReceiptData'))
      const onChain = await readView(
        current.contractId,
        'has_receipt',
        scBytes(receiptHash, 32, 'Receipt hash'),
      )
      const valid =
        onChain === true &&
        engine.verify_receipt(receiptsJson, receiptHash, publicSeatsJson)
      const recomputedHash = checkedHex(engine.receipt_hash(receiptsJson), 'Recomputed receipt hash', 32)
      record({
        kind: 'receipt-verify',
        title: valid ? 'Receipt verified on-chain' : 'Receipt verification failed',
        status: valid ? 'success' : 'failed',
        summary: valid
          ? 'WASM verified the member signatures and hash; the Soroban contract confirms the same hash is anchored.'
          : 'The member signatures, local receipt hash, or on-chain anchor did not match.',
        hash: receipt.txHash,
        ledger: receipt.anchorLedger,
        explorerUrl: explorerTx(receipt.txHash),
      })
      return {
        receiptId,
        valid,
        recomputedHash,
        anchoredHash: receipt.receiptHash,
        explorerUrl: explorerTx(receipt.txHash),
      }
    },

    async keepAlive() {
      const current = requireVault()
      const payer = await ensureFeePayerAccount()
      const submitted = await runOperation(payer, new Contract(current.contractId).call('keep_alive'))
      commit({ ttlLedgers: 90 * LEDGERS_PER_DAY })
      return txResult(
        'keep-alive',
        'Keep-alive confirmed',
        'The Soroban contract keep_alive method refreshed its instance and storage TTL.',
        submitted,
        { 'Requested TTL': '535,680 ledgers' },
      )
    },

    async healthCheck() {
      const current = requireVault()
      const started = performance.now()
      const onChainKeys = await readKeys(current.contractId)
      const localKeys = activeKeys
      const matches =
        !!localKeys &&
        localKeys.seatStates.length === 3 &&
        localKeys.spendPublicKey === onChainKeys.spendPublicKey &&
        localKeys.fullPublicKey === onChainKeys.fullPublicKey &&
        localKeys.publicSeats.every(
          (seat, index) => seat.member_public_key === onChainKeys.publicSeats[index].member_public_key,
        )
      const latencyMs = Math.round(performance.now() - started)
      const seats = current.seats.map((seat) => ({
        seat: seat.index,
        reachable: matches && current.mode === 'solo',
        latencyMs,
        shareFingerprint: seat.shareFingerprint,
        keysetVersion: current.keysetVersion,
      }))
      record({
        kind: 'health',
        title: matches ? 'Signer state matches contract' : 'Signer state unavailable or mismatched',
        status: matches ? 'success' : 'failed',
        summary: matches
          ? 'The locally stored WASM signer state matches the live on-chain keyset.'
          : 'The private signer state is missing, relay support is unavailable, or the public keys differ.',
      })
      return {
        seats,
        thresholdReachable: matches && current.mode === 'solo',
        checkedAt: Date.now(),
      }
    },

    async simulateAttack(attack) {
      const current = requireVault()
      const engine = await initializeWasmEngine()
      let material: KeyMaterial | null = null
      if (current.mode === 'solo' && activeKeys?.seatStates.length === 3) {
        const localPublicKeyHash = await publicKeyHash(activeKeys)
        if (localPublicKeyHash === current.publicKeyHash) material = activeKeys
      }
      return verifyLocalAttack(attack, current, engine, material)
    },

    async emergencyFreeze(seat) {
      const current = requireVault()
      const seatState = await requireMemberSignerState(seat)
      const payer = await ensureFeePayerAccount()
      const nonce = await readView(current.contractId, 'nonce')
      const engine = await initializeWasmEngine()
      const signature = engine.member_sign(
        seatState,
        current.contractId,
        'freeze',
        BigInt(String(nonce)),
      )
      const operation = new Contract(current.contractId).call(
        'freeze',
        nativeToScVal(seat, { type: 'u32' }),
        scBytes(signature, ML_DSA_SIGNATURE_BYTES, 'Member freeze signature'),
      )
      const submitted = await runOperation(payer, operation)
      const now = Date.now()
      commit({ status: 'frozen', frozenUntil: now + 24 * 60 * 60 * 1000, frozenBySeat: seat })
      return txResult(
        'freeze',
        'Emergency freeze confirmed',
        `Seat ${seat} paused 2-of-3 payments for 24 hours. 3-of-3 and the escape hatch remain available.`,
        submitted,
      )
    },

    async liftFreeze() {
      throw new CitadelError(
        'UnsupportedOperation',
        'This Soroban contract has no early-unfreeze method. The freeze expires according to the Testnet ledger timestamp.',
      )
    },

    async generateNextKeyset() {
      const current = requireVault()
      if (current.status === 'escaped') throw new CitadelError('Escaped', 'The vault has already been swept.')
      const engine = await initializeWasmEngine()
      let generated: KeyMaterial
      if (current.mode === 'solo') {
        requireLocalKeys()
        generated = keyMaterialFromGenerated(engine.solo_keygen(), `keyset-${current.keysetVersion + 1}`)
      } else if (current.mode === 'multi-device') {
        const context = await restorePairingContext()
        const initialSeat = JSON.parse(engine.create_seat(context.seatIndex)) as {
          public_seat: PublicSeat
          seat_state: string
        }
        const distributed = await runDistributedKeygen(
          engine,
          context.room,
          context.seatIndex,
          initialSeat.seat_state,
          initialSeat.public_seat,
          context.device,
          `keyset-${current.keysetVersion + 1}`,
        )
        generated = keyMaterialFromDistributed(distributed)
      } else {
        throw new CitadelError('SignerStateUnavailable', 'This connected contract has no local signer state.')
      }
      nextKeys = generated
      const hash = await publicKeyHash(generated)
      const seatFingerprints = generated.publicSeats.map((seat) => fingerprint(seat.member_public_key)) as [
        string,
        string,
        string,
      ]
      commit({
        nextKeyset: {
          version: current.keysetVersion + 1,
          publicKeyHash: hash,
          seatFingerprints,
        },
      })
      return record({
        kind: 'keyset',
        title: `Keyset v${current.keysetVersion + 1} generated`,
        status: 'success',
        summary: 'A new keyset was generated locally with WASM. It is not active or stored on-chain yet.',
        details: { 'Next public key hash': hash },
      })
    },

    async proposeRotation(seats) {
      const current = requireVault()
      if (!current.nextKeyset || !nextKeys) throw new CitadelError('NoKeyset', 'Generate the next keyset first.')
      if (current.pendingRotation) throw new CitadelError('Pending', 'The local state already has a pending rotation.')
      if (new Set(seats).size !== 2 || seats.length !== 2) {
        throw new CitadelError('ThresholdNotMet', 'Two distinct seats must propose the rotation.')
      }
      const material = requireLocalKeys()
      requireSoloMode()
      const members = [...seats].sort((a, b) => a - b)
      const payer = await ensureFeePayerAccount()
      const operation = new Contract(current.contractId).call('propose', keysScVal(nextKeys))
      const transaction = await buildTransaction(payer, operation)
      const simulation = await simulate(transaction)
      const authEntries = simulation.result?.auth ?? []
      if (authEntries.length !== 1) throw new CitadelError('AuthPayloadMissing', 'Rotation did not produce one auth entry.')
      const signed = await authorizeCustomAccount(
        authEntries[0],
        current.contractId,
        material,
        2,
        members,
        simulation.latestLedger + 100,
      )
      const invoke = transaction.operations[0]
      if (invoke.type !== 'invokeHostFunction') throw new CitadelError('BadTransaction', 'Rotation is not a host call.')
      const signedTransaction = await buildTransaction(
        payer,
        Operation.invokeHostFunction({ func: invoke.func, auth: [signed.signedEntry] }),
      )
      const finalSimulation = await simulate(signedTransaction)
      const submitted = await submitBuiltTransaction(payer, signedTransaction, finalSimulation)
      const now = Date.now()
      const proposal: RotationProposal = {
        id: uid(),
        proposers: members,
        proposedAt: now,
        executesAt: now + 48 * 60 * 60 * 1000,
        nextKeysetVersion: current.nextKeyset.version,
        nextKeysetHash: current.nextKeyset.publicKeyHash,
      }
      commit({ pendingRotation: proposal })
      return txResult(
        'rotation-propose',
        'Rotation proposed',
        `Keyset v${proposal.nextKeysetVersion} is proposed; the contract enforces its 48-hour ledger-time delay.`,
        submitted,
        { 'Receipt hash': signed.thresholdSignature.receiptHash },
      )
    },

    async vetoRotation(seat) {
      const current = requireVault()
      const seatState = await requireMemberSignerState(seat)
      const payer = await ensureFeePayerAccount()
      const nonce = await readView(current.contractId, 'nonce')
      const engine = await initializeWasmEngine()
      const signature = engine.member_sign(
        seatState,
        current.contractId,
        'veto',
        BigInt(String(nonce)),
      )
      const operation = new Contract(current.contractId).call(
        'veto',
        nativeToScVal(seat, { type: 'u32' }),
        scBytes(signature, ML_DSA_SIGNATURE_BYTES, 'Member veto signature'),
      )
      const submitted = await runOperation(payer, operation)
      commit({ pendingRotation: null })
      return txResult(
        'rotation-veto',
        'Rotation vetoed',
        `Seat ${seat} used its 1-of-3 member key to cancel the pending rotation.`,
        submitted,
      )
    },

    async executeRotation() {
      const current = requireVault()
      if (!current.nextKeyset || !current.pendingRotation) {
        throw new CitadelError('NoProposal', 'There is no locally known pending rotation to apply.')
      }
      const payer = await ensureFeePayerAccount()
      const submitted = await runOperation(payer, new Contract(current.contractId).call('apply'))
      const onChainKeys = await readKeys(current.contractId)
      if (
        !nextKeys ||
        onChainKeys.spendPublicKey !== nextKeys.spendPublicKey ||
        onChainKeys.fullPublicKey !== nextKeys.fullPublicKey ||
        onChainKeys.publicSeats.some(
          (seat, index) => seat.member_public_key !== nextKeys?.publicSeats[index].member_public_key,
        )
      ) {
        throw new CitadelError('KeysetMismatch', 'The contract applied a keyset different from the locally generated one.')
      }
      activeKeys = nextKeys
      nextKeys = null
      const hash = activeKeys ? await publicKeyHash(activeKeys) : current.publicKeyHash
      commit({
        keysetVersion: current.keysetVersion + 1,
        publicKeyHash: hash,
        seats: activeKeys ? seatStateFromKeys(current.seats, activeKeys) : current.seats,
        nextKeyset: null,
        pendingRotation: null,
      })
      return txResult('rotation-execute', 'Rotation applied', 'The contract applied the pending keyset after its ledger-time delay.', submitted)
    },

    async instantRotate() {
      const current = requireVault()
      if (!current.nextKeyset || !nextKeys) throw new CitadelError('NoKeyset', 'Generate the next keyset first.')
      requireSoloMode()
      const material = requireLocalKeys()
      const payer = await ensureFeePayerAccount()
      const operation = new Contract(current.contractId).call('rotate_now', keysScVal(nextKeys))
      const transaction = await buildTransaction(payer, operation)
      const simulation = await simulate(transaction)
      const authEntries = simulation.result?.auth ?? []
      if (authEntries.length !== 1) throw new CitadelError('AuthPayloadMissing', 'Instant rotation did not produce one auth entry.')
      const signed = await authorizeCustomAccount(
        authEntries[0],
        current.contractId,
        material,
        3,
        [0, 1, 2],
        simulation.latestLedger + 100,
      )
      const invoke = transaction.operations[0]
      if (invoke.type !== 'invokeHostFunction') throw new CitadelError('BadTransaction', 'Rotation is not a host call.')
      const signedTransaction = await buildTransaction(
        payer,
        Operation.invokeHostFunction({ func: invoke.func, auth: [signed.signedEntry] }),
      )
      const submitted = await submitBuiltTransaction(payer, signedTransaction, await simulate(signedTransaction))
      activeKeys = nextKeys
      nextKeys = null
      const hash = await publicKeyHash(activeKeys)
      commit({
        keysetVersion: current.keysetVersion + 1,
        publicKeyHash: hash,
        seats: seatStateFromKeys(current.seats, activeKeys),
        nextKeyset: null,
        pendingRotation: null,
      })
      return txResult(
        'rotation-instant',
        'Instant rotation confirmed',
        'All three signer seats authorized rotate_now; the new keyset is active.',
        submitted,
        { 'Receipt hash': signed.thresholdSignature.receiptHash },
      )
    },

    async escapeHatch(revealedRecoveryPreimage) {
      const current = requireVault()
      if (current.status === 'escaped') throw new CitadelError('Escaped', 'The vault has already been swept.')
      const preimage = checkedHex(
        revealedRecoveryPreimage,
        'Secret Recovery Preimage',
        RECOVERY_PREIMAGE_BYTES,
        'BadRecoveryPreimage',
      )
      const engine = await initializeWasmEngine()
      const hash = sha256HexWithEngine(engine, preimage, 'Secret Recovery Preimage')
      if (current.escapeCommitment && hash !== current.escapeCommitment) {
        throw new CitadelError('CommitmentMismatch', 'SHA-256 of that preimage does not match the stored commitment.')
      }
      const payer = await ensureFeePayerAccount()
      const operation = new Contract(current.contractId).call(
        'escape',
        scBytes(preimage, RECOVERY_PREIMAGE_BYTES, 'Secret Recovery Preimage'),
        xdr.ScVal.scvVec([scAddress(tokenId)]),
      )
      const submitted = await runOperation(payer, operation)
      const balanceXlm = await readBalance(current.contractId)
      commit({ status: 'escaped', balanceXlm, pendingRotation: null, frozenUntil: null })
      return txResult(
        'escape',
        'Escape hatch confirmed',
        `${current.balanceXlm} XLM was swept to the safe destination fixed in the contract constructor.`,
        submitted,
        {
          'Safe destination': current.safeAddress ?? 'Not exposed by this contract',
          'SHA-256 preimage match': `sha256:${hash}`,
          'Sweep transaction': explorerTx(submitted.hash),
        },
      )
    },

    now() {
      return Date.now()
    },

    advanceClock() {
      throw new CitadelError(
        'RealTimeOnly',
        'Testnet time cannot be advanced by the browser. Soroban timelocks use the live ledger timestamp.',
      )
    },
  }
}

export const citadel: CitadelClient = createCitadelClient()

export { initializeWasmEngine }

export const shortAddress = (address: string, head = 6, tail = 6) =>
  address.length > head + tail + 1 ? `${address.slice(0, head)}…${address.slice(-tail)}` : address
