import { logError } from '../../common/log_error';

describe('logError', () => {
  const nodeEnv = process.env.NODE_ENV;
  let print: jest.SpyInstance;

  beforeEach(() => {
    print = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => {
    process.env.NODE_ENV = nodeEnv;
    print.mockRestore();
  });

  test('prints the error when the server runs', () => {
    process.env.NODE_ENV = 'development';
    const error = new Error('database down');
    logError(error);
    expect(print).toHaveBeenCalledWith(error);
  });

  test('is silent under Jest', () => {
    logError(new Error('database down'));
    expect(print).not.toHaveBeenCalled();
  });
});
