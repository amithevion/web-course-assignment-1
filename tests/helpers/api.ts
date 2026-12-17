import request from 'supertest';
import { createApp } from '../../src/app.js';

/** supertest bound to a fresh `createApp()`. */
export function api() {
  return request(createApp());
}
