import express from 'express';
const router = express.Router();

router.get('/', (_req, res) => {
  res.send('Movie Reviews API');
});

export = router;
