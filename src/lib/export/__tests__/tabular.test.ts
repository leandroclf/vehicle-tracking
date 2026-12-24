import { neutralizeFormula, toCsv } from '../tabular';

describe('tabular', () => {
  it.each(['=1+1', '+1', '-1', '@SUM(A1)', '\t=1'])('neutraliza o texto %p', (value) => {
    expect(neutralizeFormula(value)).toBe(`'${value}`);
  });

  it('preserva número negativo', () => {
    expect(neutralizeFormula(-23.5)).toBe(-23.5);
  });

  it('escapa aspas, vírgula e quebra de linha', () => {
    expect(toCsv(['a', 'b'], [{ a: 'x, "y"', b: null }]).slice(1)).toBe('a,b\r\n"x, ""y""",\r\n');
  });
});
