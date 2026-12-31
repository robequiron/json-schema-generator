import { PRIME_ICON_NAMES } from './prime-icons';

describe('PRIME_ICON_NAMES', () => {
  it('son los iconos del primeicons.css instalado', async () => {
    const response = await fetch('/primeicons.css');
    const css = await response.text();
    const installedNames = [...css.matchAll(/\.pi-([\w-]+):before/g)].map((match) => match[1]);
    expect(installedNames.length).toBeGreaterThan(200);
    expect([...PRIME_ICON_NAMES].sort()).toEqual([...new Set(installedNames)].sort());
  });
});
