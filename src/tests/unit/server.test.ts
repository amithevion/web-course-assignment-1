// server.ts starts listening when it is imported, so each test imports it afresh with a stand-in app.

const port = process.env.PORT;

afterEach(() => {
  process.env.PORT = port;
  jest.dontMock('../../app');
  jest.restoreAllMocks();
});

async function startServer() {
  const listen = jest.fn((_port: unknown, onListening: () => void) => onListening());
  const log = jest.spyOn(console, 'log').mockImplementation(() => undefined);
  const appPromise = Promise.resolve({ listen });
  jest.doMock('../../app', () => appPromise);
  await jest.isolateModulesAsync(async () => {
    await import('../../server');
  });
  await appPromise;
  return { listen, log };
}

describe('server', () => {
  test('listens on PORT once the app is ready, and prints the address', async () => {
    process.env.PORT = '4567';
    const { listen, log } = await startServer();
    expect(listen).toHaveBeenCalledWith('4567', expect.any(Function));
    expect(log).toHaveBeenCalledWith('Movie Reviews server listening at http://localhost:4567');
  });

  test('listens on 3000 when PORT is not set', async () => {
    delete process.env.PORT;
    const { listen } = await startServer();
    expect(listen).toHaveBeenCalledWith(3000, expect.any(Function));
  });
});
