/**
 * "Sign my replies and quotes": a reply, comment or verdict note starts with 👤name; an added quote is `> **name:** …`.
 * Set in Settings; kept per browser.
 */
const SIGN_KEY = 'mdhouse.qa.sign';

export const loadSign = (): boolean => {
  try {
    return localStorage.getItem(SIGN_KEY) === '1';
  } catch {
    return false;
  }
};

export const saveSign = (on: boolean): void => {
  try {
    localStorage.setItem(SIGN_KEY, on ? '1' : '0');
  } catch {
    /* storage unavailable: kept for this page only */
  }
};
