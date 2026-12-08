import { toCsv } from './csv';

describe('toCsv (R18)', () => {
  it('writes a header row and one line per record, in order', () => {
    expect(
      toCsv(
        ['A', 'B'],
        [
          ['x', 1],
          ['y', 2],
        ],
      ),
    ).toBe('A,B\r\nx,1\r\ny,2\r\n');
  });

  it('writes only the header when there are no records', () => {
    expect(toCsv(['A', 'B'], [])).toBe('A,B\r\n');
  });

  it('quotes fields containing commas, quotes or line breaks and doubles inner quotes', () => {
    expect(toCsv(['A'], [['a,b'], ['say "hi"'], ['l1\nl2']])).toBe(
      'A\r\n"a,b"\r\n"say ""hi"""\r\n"l1\nl2"\r\n',
    );
  });

  it('neutralises spreadsheet formulas', () => {
    expect(toCsv(['A'], [['=1+1'], ['+x'], ['-x'], ['@x']])).toBe(
      "A\r\n'=1+1\r\n'+x\r\n'-x\r\n'@x\r\n",
    );
  });
});
