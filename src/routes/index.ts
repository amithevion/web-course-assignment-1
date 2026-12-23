import express from 'express';
const router = express.Router();
import httpStatus from 'http-status';
import { registerDoc } from '../common/register_doc';

router.get('/', (_req, res) => {
  res.send('Movie Reviews API');
});
registerDoc({
  method: 'get',
  path: '/',
  summary: 'Check that the API answers (anyone)',
  description: 'A short text, as the lectures show for `GET /`.',
  tags: ['System'],
  auth: 'public',
  responses: {
    [httpStatus.OK]: {
      description: 'The API is up.',
      text: 'Movie Reviews API',
      textType: 'text/html',
    },
  },
});

export = router;
