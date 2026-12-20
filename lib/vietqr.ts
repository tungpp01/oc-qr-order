/**
 * EMVCo / NAPAS 247 VietQR payload generator (server-side, zero external dependencies).
 * Follows NAPAS 247 IBFT to Account (QRIBFTTA) with CRC-16/CCITT-FALSE.
 */

export interface VietQrBankConfig {
  bank_bin: string;
  bank_name?: string;
  bank_account_number: string;
  bank_account_name: string;
  transfer_prefix?: string;
}

export interface VietQrPayloadResult {
  payload: string;
  bank_bin: string;
  bank_name: string;
  bank_account_number: string;
  bank_account_name: string;
  amount: number;
  transfer_content: string;
}

export const VIETQR_BANKS = [
  { bin: '970436', shortName: 'Vietcombank', name: 'Ngân hàng TMCP Ngoại thương Việt Nam (VCB)' },
  { bin: '970415', shortName: 'VietinBank', name: 'Ngân hàng TMCP Công thương Việt Nam (CTG)' },
  { bin: '970418', shortName: 'BIDV', name: 'Ngân hàng TMCP Đầu tư và Phát triển Việt Nam' },
  { bin: '970405', shortName: 'Agribank', name: 'Ngân hàng Nông nghiệp và PTNT Việt Nam' },
  { bin: '970422', shortName: 'MB Bank', name: 'Ngân hàng TMCP Quân đội (MB)' },
  { bin: '970407', shortName: 'Techcombank', name: 'Ngân hàng TMCP Kỹ thương Việt Nam (TCB)' },
  { bin: '970416', shortName: 'ACB', name: 'Ngân hàng TMCP Á Châu (ACB)' },
  { bin: '970432', shortName: 'VPBank', name: 'Ngân hàng TMCP Việt Nam Thịnh Vượng' },
  { bin: '970423', shortName: 'TPBank', name: 'Ngân hàng TMCP Tiên Phong (TPBank)' },
  { bin: '970403', shortName: 'Sacombank', name: 'Ngân hàng TMCP Sài Gòn Thương Tín' },
  { bin: '970437', shortName: 'HDBank', name: 'Ngân hàng TMCP Phát triển TP.HCM' },
  { bin: '970441', shortName: 'VIB', name: 'Ngân hàng TMCP Quốc tế Việt Nam' },
  { bin: '970443', shortName: 'SHB', name: 'Ngân hàng TMCP Sài Gòn - Hà Nội' },
  { bin: '970448', shortName: 'OCB', name: 'Ngân hàng TMCP Phương Đông' },
  { bin: '970426', shortName: 'MSB', name: 'Ngân hàng TMCP Hàng Hải Việt Nam' },
] as const;

export function lookupBankName(bin: string, fallback = ''): string {
  const clean = bin.trim();
  const found = VIETQR_BANKS.find((b) => b.bin === clean);
  return fallback.trim() || found?.shortName || clean;
}

/**
 * Strip Vietnamese diacritics and non-ASCII characters, uppercase, collapse spaces, max 25 chars.
 */
export function sanitizeTransferContent(raw: string, maxLength = 25): string {
  const stripped = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
  return stripped.slice(0, maxLength).trim();
}

export function buildTransferContent(prefix: string, tableNumber: number, billCode: string): string {
  const cleanPrefix = sanitizeTransferContent(prefix || 'SANGOC', 12) || 'SANGOC';
  const tableTag = `B${String(tableNumber).padStart(2, '0')}`;
  const cleanCode = sanitizeTransferContent(billCode, 8);
  return sanitizeTransferContent(`${cleanPrefix} ${tableTag} ${cleanCode}`, 25);
}

/**
 * CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF, no reflection, no final XOR).
 * Standard check value: crc16CcittFalse("123456789") === "29B1".
 */
export function crc16CcittFalse(input: string): string {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i += 1) {
    crc ^= (input.charCodeAt(i) & 0xff) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function tlv(tag: string, value: string): string {
  const len = String(value.length).padStart(2, '0');
  return `${tag}${len}${value}`;
}

/**
 * Builds an EMVCo / NAPAS 247 VietQR string.
 * Returns null if bank_bin or bank_account_number is not configured.
 */
export function buildVietQrPayload(params: {
  bank: VietQrBankConfig;
  amount: number;
  tableNumber: number;
  billCode: string;
}): VietQrPayloadResult | null {
  const bankBin = (params.bank.bank_bin || '').replace(/\D/g, '');
  const accountNumber = (params.bank.bank_account_number || '').replace(/\s+/g, '');
  const accountName = (params.bank.bank_account_name || '').trim();

  if (!bankBin || !accountNumber) {
    return null;
  }

  const amount = Math.max(0, Math.round(params.amount));
  const transferContent = buildTransferContent(
    params.bank.transfer_prefix || 'SANGOC',
    params.tableNumber,
    params.billCode
  );

  // Tag 38: NAPAS 247 Merchant Account Information
  const beneficiary = tlv('00', bankBin) + tlv('01', accountNumber);
  const napasInfo = tlv('00', 'A000000727') + tlv('01', beneficiary) + tlv('02', 'QRIBFTTA');

  // Tag 62: Additional Data Field Template (Tag 08 = Purpose of Transaction)
  const additionalData = transferContent ? tlv('62', tlv('08', transferContent)) : '';

  const body =
    tlv('00', '01') +
    tlv('01', amount > 0 ? '12' : '11') +
    tlv('38', napasInfo) +
    tlv('53', '704') +
    (amount > 0 ? tlv('54', String(amount)) : '') +
    tlv('58', 'VN') +
    additionalData +
    '6304';

  const crc = crc16CcittFalse(body);

  return {
    payload: `${body}${crc}`,
    bank_bin: bankBin,
    bank_name: lookupBankName(bankBin, params.bank.bank_name || ''),
    bank_account_number: accountNumber,
    bank_account_name: accountName,
    amount,
    transfer_content: transferContent,
  };
}
