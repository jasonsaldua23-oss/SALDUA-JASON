// Small rules for the personal details graduates give at sign-up. No database or Node imports: the sign-up form uses
// them in the browser too, to show the age and check the number before sending.
import type { EMPLOYMENT_STATUSES } from "@/lib/constants";

export const MIN_AGE = 18;
export const MAX_AGE = 100;

// today's date in the Philippines, as YYYY-MM-DD
export const manilaToday = (now = new Date()) => now.toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });

// a real calendar date written as YYYY-MM-DD (so "2001-02-30" is not)
export const isCalendarDate = (value: string) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!match) return false;
    const [year, month, day] = match.slice(1).map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

// whole years between a birth date and today; the age is never stored, so it is always current
export const ageOn = (birthDate: string, today = manilaToday()) => {
    const [birthYear, birthMonth, birthDay] = birthDate.split("-").map(Number);
    const [year, month, day] = today.split("-").map(Number);
    const birthdayNotYet = month < birthMonth || (month === birthMonth && day < birthDay);
    return year - birthYear - (birthdayNotYet ? 1 : 0);
}

// Philippine mobile numbers in any common spelling ("0917 123 4567", "+63 917-123-4567", "639171234567") become
// +639171234567; graduates abroad can give another country's number starting with +. Anything else: null.
export const normalizeMobile = (raw: string) => {
    const compact = raw.trim().replace(/[\s().-]/g, "");
    if (/^09\d{9}$/.test(compact)) return `+63${compact.slice(1)}`;
    if (/^639\d{9}$/.test(compact)) return `+${compact}`;
    if (/^\+639\d{9}$/.test(compact)) return compact;
    if (/^\+(?!63)[1-9]\d{7,14}$/.test(compact)) return compact;
    return null;
}

// +639171234567 -> 0917 123 4567; other countries' numbers are shown as stored
export const formatMobile = (stored: string) => {
    const match = /^\+63(9\d{2})(\d{3})(\d{4})$/.exec(stored);
    return match ? `0${match[1]} ${match[2]} ${match[3]}` : stored;
}

type EmploymentStatus = (typeof EMPLOYMENT_STATUSES)[number];

// employed and self-employed graduates also give their present job
export const hasJob = (status: string): status is Exclude<EmploymentStatus, "Seeking employment"> =>
    status === "Employed, relevant field" || status === "Employed, other field" || status === "Self-employed";
