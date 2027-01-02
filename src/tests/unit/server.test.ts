const port = process.env.PORT;

afterEach(() => {
  process.env.PORT = port;
  jest.dontMock('../../app');
  jest.dontMock('../../tracing');
  jest.dontMock('../../services/analysis_queue');
  jest.restoreAllMocks();
});

async function startServer() {
  const listen = jest.fn((_port: unknown, onListening: () => void) => onListening());
  const log = jest.spyOn(console, 'log').mockImplementation(() => undefined);
  const appPromise = Promise.resolve({ listen });
  jest.doMock('../../app', () => appPromise);
  const startTracing = jest.fn();
  jest.doMock('../../tracing', () => ({ startTracing }));
  const start = jest.fn();
  jest.doMock('../../services/analysis_queue', () => ({ start }));
  await jest.isolateModulesAsync(async () => {
    await import('../../server');
  });
  await appPromise;
  return { listen, log, startTracing, start };
}

describe('server', () => {
  test('listens on PORT once the app is ready, and prints the address', async () => {
    process.env.PORT = '4567';
    const { listen, log } = await startServer();
    expect(listen).toHaveBeenCalledWith('4567', expect.any(Function));
    expect(log).toHaveBeenCalledWith('Movie Reviews server listening at http://localhost:4567');
  });

  test('starts the tracing of the server, once the app has loaded the settings', async () => {
    const { startTracing } = await startServer();
    expect(startTracing.mock.calls).toEqual([['server']]);
  });

  test('starts the analysis worker with the configured version, after the tracing', async () => {
    const { start, startTracing } = await startServer();
    expect(start).toHaveBeenCalledTimes(1);
    expect(start.mock.calls[0]![0].name).toBe('rules');
    expect(startTracing.mock.invocationCallOrder[0]).toBeLessThan(
      start.mock.invocationCallOrder[0]!,
    );
  });

  test('listens on 3000 when PORT is not set', async () => {
    delete process.env.PORT;
    const { listen } = await startServer();
    expect(listen).toHaveBeenCalledWith(3000, expect.any(Function));
  });
});
