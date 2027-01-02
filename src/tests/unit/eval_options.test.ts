import { parseOptions } from '../../../eval/options';
import { ANALYZERS } from '../../contracts/analysis';

const parse = (...args: string[]) => parseOptions(args, {});

describe('the options of npm run eval (E05-REQ-19)', () => {
  test('are the dev set, all versions and no limit by default', () => {
    expect(parse()).toEqual({ dataset: 'dev', versions: [...ANALYZERS], limit: null });
  });

  test('take a dataset, a list of versions and a limit', () => {
    expect(parse('--dataset', 'test', '--versions', 'llm-improved, rules', '--limit', '3')).toEqual(
      { dataset: 'test', versions: ['llm-improved', 'rules'], limit: 3 },
    );
    expect(parse('--versions=rules,rules')).toMatchObject({ versions: ['rules'] });
  });

  test.each([
    [['--datset', 'test'], "Unknown option '--datset'"],
    [['test'], "Unexpected argument 'test'"],
    [['--dataset', 'train'], '--dataset must be dev or test, not "train"'],
    [['--versions', 'rules,llm'], 'not "llm"'],
    [['--versions', ''], '--versions must name'],
    [['--limit', '0'], '--limit must be a whole number from 1'],
    [['--limit', '2.5'], '--limit must be a whole number from 1'],
    [['--limit'], "'--limit <value>' argument missing"],
  ])('stops on %j and shows the usage', (args, message) => {
    expect(() => parse(...args)).toThrow(message);
    expect(() => parse(...args)).toThrow('npm run eval -- [--dataset dev|test]');
  });

  // PowerShell may drop the `--`: npm then keeps the options for itself.
  // Not `--versions`: npm then prints version numbers and never starts the command.
  test.each(['npm_config_dataset', 'npm_config_limit'])(
    'stops when npm took an option for itself (%s), and does not run the defaults',
    (name) => {
      expect(() => parseOptions([], { [name]: 'test' })).toThrow('npm run eval "--" --dataset');
    },
  );
});
