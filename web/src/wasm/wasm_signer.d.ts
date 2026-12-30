/* tslint:disable */
/* eslint-disable */

export class DkgSession {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    finalize(messages_json: string): string;
    round0(): string;
    round1(messages_json: string): string;
    round2(messages_json: string): string;
    round3(messages_json: string): string;
    round4(messages_json: string): string;
}

export class SignSession {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    round1(): string;
    round2(messages_json: string): string;
    round3(messages_json: string): string;
    seatState(): string;
}

export function combine_signature(public_key_hex: string, payload_hash_hex: string, members_json: string, public_seats_json: string, request_id: string, session_id_hex: string, attempt: number, round1_json: string, round2_json: string, round3_json: string): string;

export function create_escape_preimage(): string;

export function create_seat(index: number): string;

export function member_sign(seat_state_json: string, vault: string, action: string, nonce: bigint): string;

export function receipt_hash(receipts_json: string): string;

export function sha256_hex(preimage_hex: string): string;

export function sign_receipt(seat_state_json: string, set: string, payload_hash_hex: string, tier: number, members_json: string): string;

export function solo_keygen(): string;

export function start_dkg(seat_state_json: string, public_seats_json: string, request_id: string, key_name: string, threshold: number): DkgSession;

export function start_sign(seat_state_json: string, public_seats_json: string, request_id: string, tier: number, payload_hash_hex: string, members_json: string, session_id_hex: string, attempt: number): SignSession;

export function verify_receipt(receipts_json: string, expected_hash_hex: string, public_seats_json: string): boolean;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_dkgsession_free: (a: number, b: number) => void;
    readonly __wbg_signsession_free: (a: number, b: number) => void;
    readonly combine_signature: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number, q: number, r: number, s: number) => [number, number, number, number];
    readonly create_escape_preimage: () => [number, number];
    readonly create_seat: (a: number) => [number, number, number, number];
    readonly dkgsession_finalize: (a: number, b: number, c: number) => [number, number, number, number];
    readonly dkgsession_round0: (a: number) => [number, number, number, number];
    readonly dkgsession_round1: (a: number, b: number, c: number) => [number, number, number, number];
    readonly dkgsession_round2: (a: number, b: number, c: number) => [number, number, number, number];
    readonly dkgsession_round3: (a: number, b: number, c: number) => [number, number, number, number];
    readonly dkgsession_round4: (a: number, b: number, c: number) => [number, number, number, number];
    readonly member_sign: (a: number, b: number, c: number, d: number, e: number, f: number, g: bigint) => [number, number, number, number];
    readonly receipt_hash: (a: number, b: number) => [number, number, number, number];
    readonly sha256_hex: (a: number, b: number) => [number, number, number, number];
    readonly sign_receipt: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => [number, number, number, number];
    readonly signsession_round1: (a: number) => [number, number, number, number];
    readonly signsession_round2: (a: number, b: number, c: number) => [number, number, number, number];
    readonly signsession_round3: (a: number, b: number, c: number) => [number, number, number, number];
    readonly signsession_seatState: (a: number) => [number, number, number, number];
    readonly solo_keygen: () => [number, number, number, number];
    readonly start_dkg: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => [number, number, number];
    readonly start_sign: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number) => [number, number, number];
    readonly verify_receipt: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number, number];
    readonly __wbindgen_exn_store: (a: number) => void;
    readonly __externref_table_alloc: () => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
