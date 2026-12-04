export type BankTxType = 'debit' | 'credit';

export interface ParsedBankSms {
  txType: BankTxType;
  amount: number;
  merchant: string;
  txDate: string; // yyyy-MM-dd
  txTime: string;
  accountLast4: string;
  sender: string;
  rawMessage: string;
}

const MONTH_MAP: Record<string, string> = {
  jan: '01',
  feb: '02',
  mar: '03',
  apr: '04',
  may: '05',
  jun: '06',
  jul: '07',
  aug: '08',
  sep: '09',
  oct: '10',
  nov: '11',
  dec: '12',
};

function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function normalizeYear(yy: string): string {
  return yy.length === 2 ? `20${yy}` : yy;
}

function extractDateFromSms(text: string): string {
  // DD-MM-YY or DD/MM/YY or DD-MM-YYYY or DD/MM/YYYY
  const numericMatch = text.match(/\b(\d{2})[-/](\d{2})[-/](\d{2,4})\b/);
  if (numericMatch) {
    const [, dd, mm, yy] = numericMatch;
    const monthNum = Number(mm);
    const dayNum = Number(dd);
    if (monthNum >= 1 && monthNum <= 12 && dayNum >= 1 && dayNum <= 31) {
      return `${normalizeYear(yy)}-${mm}-${dd}`;
    }
  }

  // DD-MMM-YY or DD MMM YYYY
  const namedMatch = text.match(/\b(\d{1,2})[-\s]([A-Za-z]{3})[-\s](\d{2,4})\b/);
  if (namedMatch) {
    const [, ddRaw, mmm, yy] = namedMatch;
    const mm = MONTH_MAP[mmm.toLowerCase()];
    if (mm) {
      return `${normalizeYear(yy)}-${mm}-${ddRaw.padStart(2, '0')}`;
    }
  }

  return todayIsoDate();
}

function extractTimeFromSms(text: string): string {
  const timeMatch = text.match(/\b(\d{2}:\d{2}(?::\d{2})?(?:\s*(?:AM|PM))?)\b/i);
  return timeMatch ? timeMatch[1].trim() : '';
}

function extractAccountLast4(text: string): string {
  const accMatch = text.match(/(?:A\/c|Account|Ac)\s*(?:no\.?|number)?\s*[:\s]*([X*]*\d{3,4})/i);
  return accMatch ? accMatch[1].toUpperCase() : '';
}

function cleanMerchantText(raw: string): string {
  return raw
    .replace(/\b(HDFC|ICICI|SBI|AXIS|KOTAK|IDFC|YES|PNB|BOB|UPI|IST|Not you\?.*|SMS BLOCK.*)$/gi, '')
    .replace(/[.\s-]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractMerchant(text: string, sender: string): string {
  // UPI/P2A/953204379766/RAJENDRAN . or UPI/P2M/541066060077/Tamilnadu State Tra
  const upiMatch = text.match(/UPI\/[A-Z0-9]+\/\d+\/([^\r\n]+)/i);
  if (upiMatch?.[1]) {
    const firstPart = upiMatch[1].split('/')[0];
    const cleaned = cleanMerchantText(firstPart);
    if (cleaned) return cleaned;
  }

  // MBB-RD/...
  const rdMatch = text.match(/\b(MBB-[A-Z0-9]+|RD no\.?\s*[A-Z0-9]+)/i);
  if (rdMatch?.[1]) {
    return rdMatch[1].trim();
  }

  // "at <Merchant>" / "to <Merchant>" / "from <Merchant>" / "Info: <Merchant>"
  const keywordMatch = text.match(/(?:Info|at|to|from|by)\s*[:\s]+([A-Za-z0-9 &._-]{2,35})/i);
  if (keywordMatch?.[1]) {
    const candidate = cleanMerchantText(keywordMatch[1]);
    if (candidate && !/^(INR|Rs|A\/c|Axis|Bank|UPI|not you)/i.test(candidate)) {
      return candidate;
    }
  }

  const bankMatch = text.match(/\b([A-Za-z]+\s+Bank)\b/i);
  if (bankMatch?.[1]) return bankMatch[1];

  return sender ? sender.replace(/^[A-Z]{2}-|-[A-Z]$/g, '') : 'Bank Transaction';
}

/**
 * Parses Indian bank SMS messages (Axis AD-AXISBK-S, HDFC, ICICI, SBI, etc.)
 * into a structured Debit or Credit transaction. Returns null if not a valid transaction SMS.
 */
export function parseBankTransactionSms(rawMessage: string, sender = ''): ParsedBankSms | null {
  const message = (rawMessage || '').trim();
  if (!message) return null;

  let txType: BankTxType | null = null;
  let amountStr = '';

  // Pattern 1: "INR 60.00 debited" / "INR 14000.00 credited" / "Rs. 500 debit" / "₹250.50 credited"
  const amountFirstMatch = message.match(
    /(?:INR|Rs\.?|₹)\s*([\d,]+(?:\.\d{1,2})?)\s*(?:has been\s+|is\s+)?(debited|debit|credited|credit|spent|paid|received|deposited)/i
  );

  // Pattern 2: "Debit INR 2000.00" / "Debited by INR 500" / "Credited with Rs 1200"
  const actionFirstMatch = message.match(
    /(debited|debit|credited|credit|spent|paid|received)\s*(?:by|with|for)?\s*(?:INR|Rs\.?|₹)\s*([\d,]+(?:\.\d{1,2})?)/i
  );

  if (amountFirstMatch) {
    amountStr = amountFirstMatch[1];
    const word = amountFirstMatch[2].toLowerCase();
    txType = word.startsWith('cred') || word === 'received' || word === 'deposited' ? 'credit' : 'debit';
  } else if (actionFirstMatch) {
    const word = actionFirstMatch[1].toLowerCase();
    txType = word.startsWith('cred') || word === 'received' ? 'credit' : 'debit';
    amountStr = actionFirstMatch[2];
  } else {
    return null;
  }

  const parsedAmount = Number(amountStr.replace(/,/g, ''));
  if (!parsedAmount || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
    return null;
  }

  return {
    txType,
    amount: Math.round(parsedAmount * 100) / 100,
    merchant: extractMerchant(message, sender),
    txDate: extractDateFromSms(message),
    txTime: extractTimeFromSms(message),
    accountLast4: extractAccountLast4(message),
    sender: (sender || '').trim(),
    rawMessage: message,
  };
}
